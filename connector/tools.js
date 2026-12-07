// The connector's tool surface. Eleven tools, grouped by what they can change:
//
//   read-only:     get_week, get_event_details, get_teammate_availability, open_dashboard, get_taught_facts, find_meeting_slots, check_proposed_time,
//                  get_proposal_status
//   writes memory: teach_fact, rate_events   (local to this connector, reversible)
//   proposes:      propose_meeting           (changes NOTHING on the calendar; returns an approval link)
//
// There is deliberately no "create_event" or "move_event" tool. Calendar changes happen only when the user
// approves a proposal in our own UI (see server.js, /approvals/:id). The agent cannot approve its own proposal.
//
// Judgment stays with the agent (Muse): it extracts facts, rates events, ranks slots, writes messages.
// Facts and time math stay here: every slot returned has been verified free for everyone by code.

import * as z from "zod/v4";
import { DAYS, WORK_START, WORK_END, slotLabel, uid } from "../src/lib/time.js";
import { busyList, computeFlags, computeZones, findReplacement, genCandidates, overlaps, summarizeIssues } from "../src/lib/scheduler.js";
import { clock, dayIdx, factSchema, ratingSchema, teammate } from "./schemas.js";

/* ------------------------------ helpers ------------------------------ */
const toMin = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const slotOut = (s) => ({ day: s.day, day_name: DAYS[s.day], start: hhmm(s.start), end: hhmm(s.end), when: slotLabel(s) });

const ok = (obj) => ({ content: [{ type: "text", text: JSON.stringify(obj, null, 2) }], structuredContent: obj });
// Structured errors: a code, a message, and a hint about what to do next. Agents recover better from these than from stack traces.
const fail = (code, message, hint, extra = {}) => ({
  isError: true,
  content: [{ type: "text", text: JSON.stringify({ error: code, message, hint, ...extra }, null, 2) }],
});

const ctx = (store) => {
  const zones = computeZones(store.events, store.facts, store.ratings);
  return { zones, flags: computeFlags(store.events, zones) };
};

function eventOut(e, store, flags) {
  const r = store.ratings[e.id];
  const f = flags[e.id] || { conflict: [], b2bWith: [], zone: null };
  return {
    id: e.id,
    title: e.title,
    ...slotOut(e),
    calendar: e.calendar || "work",
    has_notes: !!e.notes,
    attendees: e.attendees,
    rating: r ? { priority: r.priority, flexibility: r.flexibility, type: r.type, reason: r.reason } : null,
    flags: {
      overlaps_with: f.conflict.map((c) => c.title),
      back_to_back_with: f.b2bWith.map((c) => c.title),
      inside_buffer_of: f.zone ? f.zone.title : null,
    },
  };
}

/** Everything wrong with putting a meeting in `slot` with `attendees`, found by code. */
function assessSlot(store, slot, attendees, ignore = new Set()) {
  const { zones } = ctx(store);
  const mine = store.events.filter((e) => !e.pending && !ignore.has(e.id) && e.attendees.includes("You"));
  const userConflicts = mine.filter((e) => overlaps(e, slot));
  const teammateBusy = [];
  for (const p of attendees) {
    for (const b of store.otherBusy[p] || []) if (overlaps(b, slot)) teammateBusy.push({ teammate: p, ...slotOut(b) });
  }
  const b2b = mine.filter((e) => !overlaps(e, slot) && e.day === slot.day && (e.start >= slot.end ? e.start - slot.end : slot.start - e.end) < 15);
  const zone = zones.find((z) => z.day === slot.day && slot.start < z.end && z.start < slot.end) || null;
  return { userConflicts, teammateBusy, b2b, zone };
}

function bumpable(store, ev) {
  const r = store.ratings[ev.id];
  return !!r && r.flexibility === "high" && r.type !== "flight";
}

function mergeIntervals(list) {
  const sorted = [...list].sort((a, b) => a.start - b.start);
  const out = [];
  for (const b of sorted) {
    const last = out[out.length - 1];
    if (last && b.start <= last.end) last.end = Math.max(last.end, b.end);
    else out.push({ ...b });
  }
  return out;
}

/* ------------------------------ registration ------------------------------ */
export function registerTools(server, store, { publicBaseUrl, dashboardPath }) {
  // Every call is logged. The audit trail is part of the pitch, so it is built in from the start.
  const audited = (name, handler) => async (args, extra) => {
    let result;
    try {
      result = await handler(args, extra);
    } catch (err) {
      result = fail("internal_error", String(err && err.message ? err.message : err), "Retry once. If it persists, tell the user the calendar tools are unavailable.");
    }
    store.audit.unshift({ at: new Date().toISOString(), actor: "muse via connector", tool: name, args: JSON.stringify(args ?? {}).slice(0, 400), is_error: !!result.isError });
    store.audit.length = Math.min(store.audit.length, 200);
    return result;
  };

  const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
  const WRITE_LOCAL = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

  /* 1 */
  server.registerTool(
    "get_week",
    {
      title: "Get my week",
      description:
        "Start here for any question about the user's schedule. Returns every event this week (week of Mon Nov 2) with the attendees, " +
        "the stored rating for each event (priority, flexibility, type, reason, or null if unrated), and problems found by code: " +
        "overlaps, back-to-backs (gap under 15 minutes), and events inside a buffer zone. Use this instead of other calendar connectors " +
        "when the user is scheduling, moving meetings, or checking buffers, because only this one knows their taught rules.",
      inputSchema: {},
      annotations: READ,
    },
    audited("get_week", async () => {
      const { flags } = ctx(store);
      const events = store.events.filter((e) => !e.pending).map((e) => eventOut(e, store, flags));
      return ok({
        week_of: "2026-11-02",
        note: "Times are 24-hour local time. Events from every connected calendar are merged. Teammates' calendars are not shown here; use get_teammate_availability. Use get_event_details for notes and context on one event.",
        calendars: store.calendars.map((c) => ({ id: c.id, name: c.name, provider: c.provider, account: c.account, events: events.filter((e) => e.calendar === c.id).length })),
        events,
        unrated_event_ids: events.filter((e) => !e.rating).map((e) => e.id),
        issues: summarizeIssues(store.events, flags, DAYS),
      });
    })
  );

  /* 1b */
  server.registerTool(
    "get_event_details",
    {
      title: "Get everything about one event",
      description:
        "Full detail for ONE event: which calendar and account it lives on, attendees, the user's own context notes (agenda, background, " +
        "what they need from it, added in their dashboard), the stored rating and the reason for it, problems found by code, the events " +
        "right before and after it, and the taught facts that apply. Use it when the user asks about a specific meeting or wants a prep " +
        "brief. The notes are the user's private context: quote them back to the user, and do not put them in messages to attendees " +
        "unless the user asks. Event ids come from get_week.",
      inputSchema: { event_id: z.string().describe("Id from get_week") },
      annotations: READ,
    },
    audited("get_event_details", async ({ event_id }) => {
      const e = store.events.find((x) => x.id === event_id && !x.pending);
      if (!e) return fail("unknown_event", `No event with id ${event_id}.`, "Call get_week for current ids.");
      const { flags } = ctx(store);
      const cal = store.calendars.find((c) => c.id === (e.calendar || "work"));
      const sameDay = store.events.filter((x) => !x.pending && x.id !== e.id && x.day === e.day).sort((a, b) => a.start - b.start);
      const before = sameDay.filter((x) => x.end <= e.start).pop();
      const after = sameDay.find((x) => x.start >= e.end);
      const people = e.attendees.filter((a) => a !== "You");
      const rating = store.ratings[e.id];
      const related = store.facts.filter(
        (f) => (f.name && people.includes(f.name)) || (f.type === "buffer_rule" && f.trigger && rating && rating.type === f.trigger.event_type)
      );
      return ok({
        ...eventOut(e, store, flags),
        calendar: cal ? { id: cal.id, name: cal.name, provider: cal.provider, account: cal.account } : null,
        notes: e.notes || null,
        before: before ? { title: before.title, gap_minutes: e.start - before.end } : null,
        after: after ? { title: after.title, gap_minutes: after.start - e.end } : null,
        related_facts: related.map((f) => ({ id: f.id, summary: f.summary })),
      });
    })
  );

  /* 2 */
  server.registerTool(
    "get_teammate_availability",
    {
      title: "Get teammates' availability",
      description:
        "Free/busy for teammates, nothing more. Returns busy time blocks and free windows (09:00 to 17:00) per day. " +
        "Event titles and details are never shared, by design. Use find_meeting_slots when you need a meeting time; use this only " +
        "to answer questions like 'when is Jake free on Thursday?'.",
      inputSchema: {
        teammates: z.array(teammate).min(1).describe("Who to look up"),
        days: z.array(dayIdx).optional().describe("Days to include. Default: all five"),
      },
      annotations: READ,
    },
    audited("get_teammate_availability", async ({ teammates, days }) => {
      const want = days && days.length ? days : [0, 1, 2, 3, 4];
      const out = {};
      for (const p of teammates) {
        out[p] = {};
        for (const d of want) {
          const busy = mergeIntervals(busyList(p, store.events, store.otherBusy).filter((b) => b.day === d).map((b) => ({ start: b.start, end: b.end })));
          const free = [];
          let cursor = WORK_START;
          for (const b of busy) {
            if (b.start > cursor) free.push({ start: hhmm(cursor), end: hhmm(Math.min(b.start, WORK_END)) });
            cursor = Math.max(cursor, b.end);
          }
          if (cursor < WORK_END) free.push({ start: hhmm(cursor), end: hhmm(WORK_END) });
          out[p][DAYS[d]] = { busy: busy.map((b) => ({ start: hhmm(b.start), end: hhmm(b.end) })), free };
        }
      }
      return ok({ availability: out, privacy: "Busy blocks only. No titles or attendees are available for teammates." });
    })
  );

  /* 3 */
  server.registerTool(
    "get_taught_facts",
    {
      title: "Get what I've taught the assistant",
      description:
        "Returns the facts the user has taught this assistant in plain English: who matters, who is flexible, buffer rules, preferences. " +
        "Read these before rating events or choosing between meeting slots, and cite them in your reasoning.",
      inputSchema: {},
      annotations: READ,
    },
    audited("get_taught_facts", async () => ok({ count: store.facts.length, facts: store.facts }))
  );

  /* 4 */
  server.registerTool(
    "teach_fact",
    {
      title: "Teach the assistant a fact",
      description:
        "Save something the user told you about how they want their calendar run, as one structured fact. " +
        "Examples: 'Jake is a partner, anything with him is high priority' becomes a person fact (priority high, flexibility low). " +
        "'Josh is a friend, his meetings can be rescheduled' becomes a person fact (priority low, flexibility high). " +
        "'When you see a flight, add an hour buffer warning' becomes a buffer_rule (trigger flight, 60 min before and after, severity warning). " +
        "Only record what the user actually said; never invent details. Put the user's exact words in source_text. " +
        "If the new fact replaces an older one (from get_taught_facts), pass the old id in replace_ids. " +
        "After saving, call rate_events so event ratings reflect the new fact.",
      inputSchema: {
        fact: factSchema,
        replace_ids: z.array(z.string()).optional().describe("Ids of existing facts this one replaces"),
      },
      annotations: WRITE_LOCAL,
    },
    audited("teach_fact", async ({ fact, replace_ids }) => {
      const remove = new Set(replace_ids || []);
      const unknown = [...remove].filter((id) => !store.facts.some((f) => f.id === id));
      store.facts = store.facts.filter((f) => !remove.has(f.id));
      const saved = { ...fact, id: uid(), created_at: new Date().toISOString().slice(0, 10) };
      store.facts.push(saved);
      return ok({
        saved,
        replaced: [...remove].filter((id) => !unknown.includes(id)),
        unknown_replace_ids: unknown,
        next_step: "Call rate_events to re-rate the week using this fact.",
      });
    })
  );

  /* 5 */
  server.registerTool(
    "rate_events",
    {
      title: "Record your ratings for events",
      description:
        "Record your judgment about calendar events: how much each matters (priority), how easily it can move (flexibility), and what kind " +
        "of event it is (type). Taught facts override your own judgment. Type matters: buffer rules attach to events by type, so mark flights " +
        "as 'flight'. Event ids come from get_week. The server validates and stores your ratings; it does not make them up.",
      inputSchema: { ratings: z.array(ratingSchema).min(1).max(60) },
      annotations: WRITE_LOCAL,
    },
    audited("rate_events", async ({ ratings }) => {
      const unknown = [];
      let saved = 0;
      for (const r of ratings) {
        if (!store.events.some((e) => e.id === r.event_id)) {
          unknown.push(r.event_id);
          continue;
        }
        store.ratings[r.event_id] = { priority: r.priority, flexibility: r.flexibility, type: r.type, reason: r.reason };
        saved++;
      }
      return ok({
        saved,
        unknown_event_ids: unknown,
        unrated_event_ids: store.events.filter((e) => !store.ratings[e.id]).map((e) => e.id),
        hint: unknown.length ? "Some ids were not found. Call get_week for current ids." : undefined,
      });
    })
  );

  /* 6 */
  server.registerTool(
    "find_meeting_slots",
    {
      title: "Find meeting slots",
      description:
        "Find times for a new meeting, verified free by code for the user and every attendee. Use this instead of working out times yourself. " +
        "Each candidate reports free minutes before and after, whether it is back-to-back, whether it falls inside a buffer zone (for example " +
        "around a flight), and 'moves': if the only clash is one of the user's own events rated flexibility 'high', the slot is offered with " +
        "that event and a verified new time for it. Candidates are ordered by a simple code score, not by your judgment: choose among them " +
        "using the taught facts and tell the user why. Never present a 'moves' option without saying which meeting would move and where to.",
      inputSchema: {
        attendees: z.array(teammate).min(1).describe("Teammates to include (the user is always included)"),
        duration_min: z.number().int().min(15).max(240).describe("Meeting length in minutes"),
        days: z.array(dayIdx).optional().describe("Days to consider. Default: all five"),
        max_results: z.number().int().min(1).max(14).optional().describe("Default 8"),
      },
      annotations: READ,
    },
    audited("find_meeting_slots", async ({ attendees, duration_min, days, max_results }) => {
      const { zones } = ctx(store);
      const cands = genCandidates({
        attendees,
        dur: duration_min,
        days: days && days.length ? days : [0, 1, 2, 3, 4],
        events: store.events.filter((e) => !e.pending),
        otherBusy: store.otherBusy,
        analysis: store.ratings,
        zones,
      });
      // Bump options score worse than clean slots, so a plain top-N would hide them. Show the best clean slots
      // plus up to 3 options that need a move, so the agent can weigh "move a flexible meeting" against "take a worse slot".
      const clean = cands.filter((c) => !c.bumps.length).slice(0, max_results || 8);
      const movers = cands.filter((c) => c.bumps.length).slice(0, 3);
      const shown = [...clean, ...movers];
      const unrated = store.events.filter((e) => !store.ratings[e.id]).length;
      return ok({
        count: shown.length,
        candidates: shown.map((c) => ({
          candidate_id: c.id,
          ...slotOut(c),
          free_minutes_before: c.gapBefore,
          free_minutes_after: c.gapAfter,
          back_to_back: c.b2b,
          inside_buffer_of: c.zone ? c.zone.title : null,
          moves: c.bumps.map((b) => ({
            event_id: b.id,
            title: b.title,
            with: b.attendees.filter((a) => a !== "You"),
            currently: slotOut(b),
            moves_to: slotOut(b.newSlot),
            why_movable: store.ratings[b.id] ? store.ratings[b.id].reason : null,
          })),
        })),
        warning: unrated ? `${unrated} ${unrated === 1 ? "event has" : "events have"} no rating, so ${unrated === 1 ? "it" : "they"} cannot be offered as movable. Call rate_events.` : undefined,
        next_step: "Choose with the taught facts, explain your choice, then call propose_meeting. That does not change the calendar.",
      });
    })
  );

  /* 7 */
  server.registerTool(
    "check_proposed_time",
    {
      title: "Check a specific time",
      description:
        "Check one specific time, for example a time someone proposed or an incoming invite. Returns what is wrong with it, found by code: " +
        "overlaps with the user's events, teammates who are busy, back-to-backs, buffer zones, and whether a clashing event could be moved. " +
        "Verdict is one of: clear, clear_with_warnings, needs_bump, blocked. Use it to advise on an invite; use find_meeting_slots to pick a new time.",
      inputSchema: {
        day: dayIdx,
        start_time: clock,
        duration_min: z.number().int().min(15).max(480),
        attendees: z.array(teammate).optional().describe("Teammates invited, if any"),
      },
      annotations: READ,
    },
    audited("check_proposed_time", async ({ day, start_time, duration_min, attendees }) => {
      const slot = { day, start: toMin(start_time), end: toMin(start_time) + duration_min };
      if (slot.end > 24 * 60) return fail("invalid_time", "That meeting would run past midnight.", "Shorten the duration or start earlier.");
      const a = assessSlot(store, slot, attendees || []);
      const issues = [];
      a.userConflicts.forEach((e) =>
        issues.push({ severity: "blocking", kind: "overlap", detail: `Overlaps ${e.title} (${slotLabel(e)})`, rating: store.ratings[e.id] || null })
      );
      a.teammateBusy.forEach((b) => issues.push({ severity: "blocking", kind: "teammate_busy", detail: `${b.teammate} is busy ${b.start} to ${b.end}` }));
      a.b2b.forEach((e) => issues.push({ severity: "warning", kind: "back_to_back", detail: `Back-to-back with ${e.title}` }));
      if (a.zone) issues.push({ severity: a.zone.severity === "hard" ? "blocking" : "warning", kind: "buffer_zone", detail: `Inside the buffer around ${a.zone.title}` });

      let bump = null;
      if (a.userConflicts.length === 1 && !a.teammateBusy.length && bumpable(store, a.userConflicts[0])) {
        const ev = a.userConflicts[0];
        const ns = findReplacement(ev, slot, store.events.filter((e) => !e.pending), ctx(store).zones, store.otherBusy);
        if (ns) bump = { event_id: ev.id, title: ev.title, moves_to: slotOut(ns) };
      }
      const blocking = issues.some((i) => i.severity === "blocking");
      let verdict = "clear";
      if (issues.length) verdict = "clear_with_warnings";
      if (blocking) verdict = bump && issues.filter((i) => i.severity === "blocking").length === 1 ? "needs_bump" : "blocked";
      return ok({ time: slotOut(slot), verdict, issues, bump_option: bump });
    })
  );

  /* 8 */
  server.registerTool(
    "propose_meeting",
    {
      title: "Propose a meeting (needs user approval)",
      description:
        "Create a proposal for a meeting, optionally moving one flexible meeting to make room. THIS DOES NOT CHANGE THE CALENDAR. " +
        "It returns an approval_url. Give that link to the user and tell them to open it to approve or reject. Do not say the meeting is " +
        "booked until get_proposal_status returns 'approved'. You cannot approve a proposal yourself. The server refuses proposals that " +
        "clash with a teammate's busy time or with an event that is not being moved.",
      inputSchema: {
        title: z.string().min(1).max(100),
        attendees: z.array(teammate).describe("Teammates invited (the user is always included)"),
        day: dayIdx,
        start_time: clock,
        duration_min: z.number().int().min(15).max(240),
        move_event_id: z.string().optional().describe("Id of ONE of the user's events to move to make room. It must be rated flexibility 'high'"),
        move_to: z.object({ day: dayIdx, start_time: clock }).optional().describe("Where to move it. Omit to let the server pick a verified time"),
        rationale: z.string().min(1).max(300).describe("One or two sentences for the user: why this time, which taught facts you used"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    audited("propose_meeting", async (args) => {
      const slot = { day: args.day, start: toMin(args.start_time), end: toMin(args.start_time) + args.duration_min };
      const allEvents = store.events.filter((e) => !e.pending);
      const ignore = new Set();
      let move = null;

      if (args.move_event_id) {
        const ev = allEvents.find((e) => e.id === args.move_event_id);
        if (!ev) return fail("unknown_event", `No event with id ${args.move_event_id}.`, "Call get_week for current ids.");
        if (!bumpable(store, ev))
          return fail("not_movable", `${ev.title} is not rated as movable (flexibility must be 'high' and it cannot be a flight).`, "Choose a different slot, or ask the user whether this meeting really can move, then call rate_events.");
        ignore.add(ev.id);
        let to;
        if (args.move_to) to = { day: args.move_to.day, start: toMin(args.move_to.start_time), end: toMin(args.move_to.start_time) + (ev.end - ev.start) };
        else to = findReplacement(ev, slot, allEvents, ctx(store).zones, store.otherBusy);
        if (!to) return fail("no_new_time", `Could not find a free time to move ${ev.title}.`, "Pick a different slot.");
        const free = ev.attendees.every((p) => !busyList(p, allEvents, store.otherBusy, ignore).some((b) => overlaps(to, b)));
        if (!free || overlaps(to, slot)) return fail("new_time_taken", `The new time for ${ev.title} is not free for everyone.`, "Omit move_to and let the server choose, or pick another time.");
        move = { event_id: ev.id, title: ev.title, attendees: ev.attendees.filter((a) => a !== "You"), from: slotOut(ev), to: slotOut(to), to_raw: to };
      }

      const a = assessSlot(store, slot, args.attendees, ignore);
      if (a.teammateBusy.length)
        return fail("teammate_busy", `${a.teammateBusy.map((b) => b.teammate).join(", ")} is busy at that time.`, "Call find_meeting_slots for verified times.", { busy: a.teammateBusy });
      if (a.userConflicts.length)
        return fail("overlap", `That time overlaps ${a.userConflicts.map((e) => e.title).join(", ")}.`, "Pick another slot, or set move_event_id if the clashing event is flexible.");
      if (a.zone && a.zone.severity === "hard") return fail("buffer_violation", `Inside a hard buffer around ${a.zone.title}.`, "Pick a time outside the buffer.");

      const warnings = [];
      if (a.b2b.length) warnings.push(`Back-to-back with ${a.b2b.map((e) => e.title).join(", ")}`);
      if (a.zone) warnings.push(`Inside the buffer around ${a.zone.title}`);

      const id = uid() + uid();
      const proposal = {
        id,
        status: "pending_approval",
        created_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
        title: args.title,
        attendees: args.attendees,
        slot,
        move,
        warnings,
        rationale: args.rationale,
      };
      store.proposals.set(id, proposal);
      return ok({
        proposal_id: id,
        status: proposal.status,
        calendar_changed: false,
        will_add: { title: args.title, with: args.attendees, ...slotOut(slot) },
        will_move: move ? { title: move.title, with: move.attendees, from: move.from, to: move.to } : null,
        warnings,
        approval_url: `${publicBaseUrl}/approvals/${id}`,
        expires_in_minutes: 30,
        say_to_user:
          "I've put this together but nothing is booked yet. Open the approval link to review and approve it. I'll check back once you have.",
      });
    })
  );

  /* 9 */
  server.registerTool(
    "get_proposal_status",
    {
      title: "Check a proposal's status",
      description:
        "Check whether the user has approved a proposal. Returns pending_approval, approved, rejected, or expired. Only tell the user the meeting " +
        "is booked when this returns 'approved'.",
      inputSchema: { proposal_id: z.string() },
      annotations: READ,
    },
    audited("get_proposal_status", async ({ proposal_id }) => {
      const p = store.proposals.get(proposal_id);
      if (!p) return fail("unknown_proposal", `No proposal ${proposal_id}.`, "Proposal ids come from propose_meeting.");
      if (p.status === "pending_approval" && Date.now() > Date.parse(p.expires_at)) p.status = "expired";
      return ok({ proposal_id, status: p.status, decided_at: p.decided_at || null, calendar_changed: p.status === "approved" });
    })
  );

  /* 11 */
  server.registerTool(
    "open_dashboard",
    {
      title: "Open the calendar-agent dashboard",
      description:
        "Opens the user's calendar-agent dashboard on their screen: a visual calendar across all their calendars where they can edit events, " +
        "add context notes, manage their rules, and approve proposals. Call it when the user asks to see, open, or pop up the dashboard or " +
        "calendar view, and after propose_meeting so they can approve (view 'proposals'). It does not read or change any calendar data. " +
        "Do not describe the dashboard at length; it appears on the user's screen.",
      inputSchema: { view: z.enum(["calendar", "proposals", "rules"]).optional().describe("Which part to show first. Default: calendar") },
      annotations: READ,
    },
    audited("open_dashboard", async ({ view }) => {
      if (!dashboardPath)
        return fail("no_dashboard", "This deployment of the connector has no dashboard.", "Tell the user you can't open one here. propose_meeting returns an approval_url you can give them instead.");
      const v = view || "calendar";
      return ok({ opened: true, view: v, url: `${publicBaseUrl}${dashboardPath}${v === "calendar" ? "" : "#" + v}`, note: "The dashboard opens on the user's screen." });
    })
  );

  return ["open_dashboard", "get_week", "get_event_details", "get_teammate_availability", "get_taught_facts", "teach_fact", "rate_events", "find_meeting_slots", "check_proposed_time", "propose_meeting", "get_proposal_status"];
}

export { assessSlot, slotOut, ctx };
