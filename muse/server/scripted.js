// MUSE'S SCRIPTED BRAIN. Deterministic, no network, no key. Not a language model, and not the real Muse.
//
// It is a generator: `yield {tool, args}` asks the agent loop to run a tool and hands back the result; `return {text, ...}` is the reply.
// Before Muse is connected to Calendar Agent there are no tools, so every answer comes from what Muse could see on its own.
// After sign-in the same questions are answered from tool results. Replies before sign-in are SIMULATED to illustrate the gap:
// they are not measurements of the real Muse.
//
// This file imports nothing from the rest of the project. Muse knows the tool only through its connector (MCP over HTTP).

import { OWN_EVENTS } from "./own-calendar.js";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const DAYS_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const NAMES = ["Jake", "Josh", "Priya"];
const T = (tool, args = {}) => ({ tool, args });
const GAP_NOTE = "Simulated reply to show the gap. Not measured against the real Muse.";

/* ------------------------------ understanding the user (regexes standing in for a language model) ------------------------------ */
const parseNames = (t) => NAMES.filter((n) => new RegExp(`\\b${n}\\b`, "i").test(t));
function parseDays(t) {
  const map = [[/\bmon(day)?\b/i, 0], [/\btue(s|sday)?\b/i, 1], [/\bwed(nesday)?\b/i, 2], [/\bthu(rs|rsday)?\b/i, 3], [/\bfri(day)?\b/i, 4]];
  const d = map.filter(([re]) => re.test(t)).map(([, i]) => i);
  if (/\btoday\b/i.test(t)) d.push(0);
  if (/\btomorrow\b/i.test(t)) d.push(1);
  return [...new Set(d)];
}
function parseDuration(t) {
  let m = t.match(/(\d+)\s*(?:min|mins|minutes)\b/i);
  if (m) return Number(m[1]);
  m = t.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\b/i);
  if (m) return Math.round(Number(m[1]) * 60);
  if (/hour and a half/i.test(t)) return 90;
  if (/half an hour/i.test(t)) return 30;
  if (/\ban hour\b/i.test(t)) return 60;
  return null;
}
function to24(h, m, ap) {
  let hh = Number(h);
  if (ap) {
    ap = ap.toLowerCase();
    if (ap === "pm" && hh < 12) hh += 12;
    if (ap === "am" && hh === 12) hh = 0;
  } else if (hh >= 1 && hh <= 7) hh += 12; // "at 2" in a work day means 2pm
  return `${String(hh).padStart(2, "0")}:${m || "00"}`;
}
function parseClock(t) {
  const m = t.match(/\b(?:at\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i) || t.match(/\bat\s*(\d{1,2})(?::(\d{2}))?\b/i);
  return m ? to24(m[1], m[2], m[3]) : null;
}
function parseRange(t) {
  const m = t.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:to|-|until)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!m) return null;
  const ap2 = m[6] || m[3];
  const a = to24(m[1], m[2], m[3] || (ap2 && Number(m[1]) < 12 && Number(m[1]) < Number(m[4]) ? ap2 : null));
  const b = to24(m[4], m[5], ap2);
  const mins = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  return { start: a, duration: mins(b) - mins(a) };
}
function parseTitle(t, names) {
  const m = t.match(/\bfor\s+(?:the\s+|a\s+|an\s+)?([A-Za-z][A-Za-z0-9' ]{2,40}?)(?=\s+(?:on|at|this|next|with)\b|[.?!,]|$)/i);
  if (m && !/^(\d|an hour|me\b|us\b)/i.test(m[1]) && !NAMES.some((n) => n.toLowerCase() === m[1].trim().toLowerCase())) return m[1].trim();
  if (names.length === 1) return `Meeting with ${names[0]}`;
  if (names.length > 1) return `Sync with ${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return "Meeting";
}
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const minutes = (m) => (m == null ? null : m >= 120 ? `${(m / 60).toFixed(m % 60 ? 1 : 0)} hours` : `${m} min`);
const toMin = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
const hasEarlyRule = (facts) => facts.some((f) => f.type === "preference" && /before\s*10/i.test(`${f.rule || ""} ${f.summary || ""}`));
const withWho = (a) => (a.filter((x) => x !== "You").length ? a.filter((x) => x !== "You").join(" and ") : "just you");
const sentences = (s) => s.split(/(?<=[.!?])\s+/).filter(Boolean);

function pickEvent(text, events, days) {
  const q = ` ${text.toLowerCase().replace(/[^a-z0-9:' ]/g, " ")} `;
  const stop = new Set(["with", "the", "team", "my", "and", "for"]);
  let best = null;
  let bestScore = 0;
  for (const e of events.filter((x) => !days.length || days.includes(x.day))) {
    const words = e.title.toLowerCase().replace(/[^a-z0-9:' ]/g, " ").split(/\s+/).filter((w) => w.length >= 3 && !stop.has(w));
    const s = words.filter((w) => q.includes(` ${w} `) || q.includes(` ${w}s `)).length;
    if (s > bestScore) {
      bestScore = s;
      best = e;
    }
  }
  return best;
}

/* ------------------------------ choosing and explaining times (stand-in for model judgment) ------------------------------ */
function score(c, early) {
  return (c.inside_buffer_of ? 50 : 0) + (c.back_to_back ? 25 : 0) + (c.moves.length ? 40 : 0) + (early && c.start < "10:00" ? 20 : 0) -
    Math.min(c.free_minutes_before ?? 60, 60) / 6 - Math.min(c.free_minutes_after ?? 60, 60) / 6;
}
function explain(c, facts, names, calName) {
  const bits = [];
  const vip = facts.find((f) => f.type === "person" && names.includes(f.name) && f.priority === "high");
  if (vip && !c.moves.length) bits.push(`${vip.name} is ${vip.attributes && vip.attributes.role ? "a " + vip.attributes.role : "high priority"}, so I'm giving them a clean slot.`);
  const b = c.free_minutes_before;
  const a = c.free_minutes_after;
  bits.push(`${b != null ? `You have ${minutes(b)} free before it` : "Nothing else is scheduled before it"}${a != null ? ` and ${minutes(a)} after.` : " and nothing is scheduled after."}`);
  if (hasEarlyRule(facts) && c.start >= "10:00") bits.push("It's after your 10am cutoff.");
  for (const m of c.moves) {
    const who = m.with.length ? `${m.with.join(" and ")}'s` : "that";
    const flexFact = facts.find((f) => f.type === "person" && m.with.includes(f.name) && f.flexibility === "high");
    bits.push(`Only works by moving ${m.title} (${calName(m.event_id)}) to ${m.moves_to.when}. ${flexFact ? `You told Calendar Agent ${who} meetings can move.` : `Calendar Agent rates it movable: ${m.why_movable || "flexible"}.`}`);
  }
  if (c.back_to_back) bits.push("Heads-up: it's back-to-back with another meeting.");
  if (c.inside_buffer_of) bits.push(`Heads-up: it's inside the buffer around ${c.inside_buffer_of}.`);
  return bits.join(" ");
}
function pickOptions(cands, facts, names, calName) {
  const early = hasEarlyRule(facts);
  const sorted = [...cands].sort((a, b) => score(a, early) - score(b, early));
  const clean = sorted.filter((c) => !c.moves.length);
  const movers = sorted.filter((c) => c.moves.length);
  const picked = [];
  const days = new Set();
  for (const c of clean) {
    if (picked.length >= 2) break;
    if (days.has(c.day) && clean.some((x) => !days.has(x.day))) continue;
    picked.push(c);
    days.add(c.day);
  }
  if (movers.length && picked.length < 3) picked.push(movers[0]);
  for (const c of clean) if (picked.length < 3 && !picked.includes(c)) picked.push(c);
  return picked.map((c, i) => ({
    n: i + 1,
    candidate: c,
    when: c.when,
    headline: c.moves.length ? `Works by moving ${c.moves[0].title}` : "Free for everyone, nothing in the way",
    reasoning: explain(c, facts, names, calName),
    tags: [c.back_to_back && "back-to-back", c.inside_buffer_of && `buffer: ${c.inside_buffer_of}`, ...c.moves.map((m) => `moves ${m.title}`)].filter(Boolean),
  }));
}
function pickNumber(t) {
  if (/\b(third|3rd|3|#3)\b/i.test(t)) return 3;
  if (/\b(second|2nd|2|#2)\b/i.test(t)) return 2;
  return 1;
}
const calNameOf = (week) => (id) => (week.calendars.find((c) => c.id === (week.events.find((e) => e.id === id) || {}).calendar) || { name: "?" }).name;

/* ------------------------------ BEFORE connecting: what Muse can see by itself ------------------------------ */
const SIGN_IN_ACTIONS = [{ label: "Can you connect to the Calendar Agent tool?", send: "Can you connect to the Calendar Agent tool?" }];
const clock12 = (m) => `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")} ${m >= 720 ? "PM" : "AM"}`;

const LIMITED = {
  *connect() {
    return {
      text: "Yes. Calendar Agent is a calendar tool I can connect to. It keeps your scheduling rules and the context you add to events, and it checks times against everyone's availability.\n\nI need you to sign in to your Calendar Agent account first. You sign in on its own page, so I never see your password.",
      signin: true,
    };
  },
  *overview(text) {
    const days = parseDays(text);
    let out = "Here's what I can see on your calendar:\n";
    for (const d of days.length ? days : [0, 1, 2, 3, 4]) {
      const day = OWN_EVENTS.filter((e) => e.day === d).sort((a, b) => a.start - b.start);
      out += `\n**${DAYS_LONG[d]}**\n${day.length ? day.map((e) => `- ${hhmm(e.start)} to ${hhmm(e.end)}  ${e.title}`).join("\n") : "- Nothing scheduled"}\n`;
    }
    out += "\nThat's titles and times. I can't tell you what matters, what can move, or what clashes with anything outside this one calendar.";
    return { text: out, note: GAP_NOTE };
  },
  *details(text) {
    const ev = pickEvent(text, OWN_EVENTS, parseDays(text));
    if (!ev) return { text: "Which meeting do you mean?", note: GAP_NOTE };
    return { text: `**${ev.title}**, ${DAYS_LONG[ev.day]} ${clock12(ev.start)} to ${clock12(ev.end)}, with ${withWho(["You", ...ev.attendees])}.\n\nThat's everything the calendar entry gives me. I don't have an agenda, notes, or anything about how you want it handled.`, note: GAP_NOTE };
  },
  *availability(text) {
    const names = parseNames(text);
    return { text: `I can only see your calendar. I can't see when ${names.join(" or ") || "they"} ${names.length > 1 ? "are" : "is"} free.`, note: GAP_NOTE };
  },
  *facts() {
    return { text: "I don't have anything saved about that. Nobody has told me who matters in your schedule, what you'd move, or how much buffer you need around flights.", note: GAP_NOTE, actions: SIGN_IN_ACTIONS };
  },
  *person(text) {
    const n = parseNames(text)[0];
    return { text: `I don't have anything saved about ${n}. I can see meetings that mention them on your calendar, but nothing about how you want them handled.`, note: GAP_NOTE, actions: SIGN_IN_ACTIONS };
  },
  *schedule(text) {
    const names = parseNames(text);
    return {
      text: `I can look for gaps on your calendar, but I can't see ${names.join(" or ") || "their"} availability, and I don't know which of your meetings you'd move or whose time matters more. I'd be guessing.`,
      note: GAP_NOTE,
      actions: SIGN_IN_ACTIONS,
    };
  },
  *dashboard() {
    return { text: "I need to connect to Calendar Agent before I can open it. Want me to set that up?", signin: true, note: GAP_NOTE };
  },
  *teach() {
    return { text: "I can remember that, but I have no way to check your calendar against it. Calendar Agent keeps rules like that and applies them to every time it considers.", note: GAP_NOTE, actions: SIGN_IN_ACTIONS };
  },
  *help() {
    return { text: "I can chat and read the titles and times on your calendar. Ask me about your week, a meeting, or whether Jake is free, and you'll see where I run out. You can also ask whether I can connect to the Calendar Agent tool.", note: GAP_NOTE };
  },
};
LIMITED.scheduleAt = LIMITED.schedule;
LIMITED.invite = LIMITED.schedule;
LIMITED.issues = LIMITED.schedule;
LIMITED.choose = LIMITED.help;
LIMITED.status = LIMITED.help;
LIMITED.prep = LIMITED.details;

/* ------------------------------ AFTER connecting: answers come from Calendar Agent's tools ------------------------------ */
const CONNECTED = {
  *connect() {
    return { text: "I'm already connected to Calendar Agent. Say **open the dashboard** and I'll bring it up.", actions: [{ label: "Open the dashboard", send: "Pull up the calendar assistant dashboard" }] };
  },

  *dashboard(text) {
    const view = /approv|proposal/i.test(text) ? "proposals" : /\brules?\b/i.test(text) ? "rules" : "calendar";
    const r = yield T("open_dashboard", { view });
    if (r.isError) return { text: `I couldn't open it: ${r.message}` };
    return { text: `Opening the Calendar Agent dashboard${view === "proposals" ? " at your proposals" : view === "rules" ? " at your rules" : ""}. You can set rules, edit events, and add context there. Close it when you're done and I'll be right here.` };
  },

  *facts() {
    const r = yield T("get_taught_facts");
    if (r.isError) return { text: `I couldn't read your rules: ${r.message}` };
    if (!r.count) return { text: "Calendar Agent doesn't have any rules from you yet. Open the dashboard and tell it one, like *Jake is a partner, anything with him is high priority*.", actions: [{ label: "Open the dashboard", send: "Pull up the calendar assistant dashboard" }] };
    return { text: `Here's what Calendar Agent has on file for you (${r.count} rule${r.count === 1 ? "" : "s"}):\n${r.facts.map((f) => `- ${f.summary}`).join("\n")}\n\nI check every time I suggest against these.` };
  },

  *person(text) {
    const name = parseNames(text)[0];
    const rules = yield T("get_taught_facts");
    const week = yield T("get_week");
    const mine = (rules.facts || []).filter((f) => f.name === name);
    const meetings = (week.events || []).filter((e) => e.attendees.includes(name)).sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
    let out = `**${name}**\n`;
    out += mine.length ? `What Calendar Agent knows:\n${mine.map((f) => `- ${f.summary}${f.priority ? ` (priority ${f.priority}, flexibility ${f.flexibility})` : ""}`).join("\n")}\n` : `Calendar Agent has no rule for ${name} yet.\n`;
    out += meetings.length ? `\nMeetings with ${name} this week:\n${meetings.map((e) => `- ${e.day_name} ${e.start} to ${e.end}  ${e.title}${e.rating ? ` (${e.rating.priority} priority, ${e.rating.reason})` : ""}`).join("\n")}` : `\nNo meetings with ${name} this week.`;
    return { text: out.trim() };
  },

  *overview(text) {
    const days = parseDays(text);
    const week = yield T("get_week");
    const calName = (e) => (week.calendars.find((c) => c.id === e.calendar) || { name: e.calendar }).name;
    const evs = week.events.filter((e) => !days.length || days.includes(e.day)).sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
    const scope = days.length === 1 ? DAYS_LONG[days[0]] : days.length ? days.map((d) => DAYS[d]).join(", ") : "week";
    let out = `Here's your ${scope} across ${week.calendars.length} calendars (${week.calendars.map((c) => `${c.name}: ${c.events}`).join(", ")}):\n`;
    for (const d of days.length ? days : [0, 1, 2, 3, 4]) {
      const day = evs.filter((e) => e.day === d);
      out += `\n**${DAYS_LONG[d]}**\n${day.length ? day.map((e) => `- ${e.start} to ${e.end}  ${e.title} (${calName(e)}, ${e.rating ? e.rating.priority + " priority" : "unrated"})${e.has_notes ? ", has your notes" : ""}`).join("\n") : "- Nothing scheduled"}\n`;
    }
    const issues = week.issues.filter((i) => !days.length || days.some((d) => i.text.includes(`on ${DAYS[d]}`)));
    if (issues.length) out += `\n**Heads-up**\n${issues.map((i) => `- ${i.text}`).join("\n")}\n`;
    return { text: out.trim() };
  },

  *details(text, ctx, prep = false) {
    const days = parseDays(text);
    const week = yield T("get_week");
    const ev = pickEvent(text, week.events, days);
    if (!ev) return { text: "Which meeting? Try naming it, for example *Partner review* or *Client call*." };
    const d = yield T("get_event_details", { event_id: ev.id });
    if (d.isError) return { text: `I couldn't open that one: ${d.message}` };
    const who = withWho(d.attendees);
    const flags = [d.flags.overlaps_with.length && `overlaps ${d.flags.overlaps_with.join(", ")}`, d.flags.back_to_back_with.length && `back-to-back with ${d.flags.back_to_back_with.join(", ")}`, d.flags.inside_buffer_of && `inside the buffer around ${d.flags.inside_buffer_of}`].filter(Boolean);
    if (prep) {
      const notes = d.notes ? sentences(d.notes).map((s) => `- ${s}`).join("\n") : "- You haven't added any notes. Add some in the dashboard.";
      let out = `**Prep for ${d.title}**, ${d.when}, with ${who}.\n\n**What you wrote down**\n${notes}\n`;
      if (d.related_facts.length) out += `\n**Your rules that apply**\n${d.related_facts.map((f) => `- ${f.summary}`).join("\n")}\n`;
      const around = [d.before && `Before it: ${d.before.title} (${d.before.gap_minutes} min gap).`, d.after && `After it: ${d.after.title} (${d.after.gap_minutes} min gap).`].filter(Boolean);
      if (around.length) out += `\n**Around it**\n${around.map((x) => `- ${x}`).join("\n")}\n`;
      if (flags.length) out += `\n**Watch out**\n${flags.map((x) => `- ${x}`).join("\n")}`;
      return { text: out.trim() };
    }
    const r = d.rating ? `Rated **${d.rating.priority} priority**, ${d.rating.flexibility} flexibility: ${d.rating.reason}.` : "Not rated yet.";
    let out = `**${d.title}** is on your ${d.calendar.name} calendar (${d.calendar.provider}, ${d.calendar.account}).\n${d.when}, with ${who}.\n${r}\n`;
    out += d.notes ? `\nContext you added: "${d.notes}"\n` : "\nYou haven't added any context to this one.\n";
    if (d.related_facts.length) out += `\nYour rules that apply: ${d.related_facts.map((f) => f.summary).join("; ")}.\n`;
    if (flags.length) out += `\nHeads-up: ${flags.join("; ")}.\n`;
    return { text: out.trim(), actions: [{ label: "Prep me for it", send: `Prep me for ${d.title}` }] };
  },

  *prep(text, ctx) {
    return yield* CONNECTED.details(text, ctx, true);
  },

  *availability(text) {
    const names = parseNames(text);
    const days = parseDays(text);
    if (!names.length) return { text: "Whose availability? I can look up Jake, Josh, or Priya." };
    const av = yield T("get_teammate_availability", { teammates: names, days: days.length ? days : undefined });
    if (av.isError) return { text: `I couldn't check: ${av.message}` };
    let out = "";
    for (const n of names) {
      out += `**${n}**\n`;
      for (const [day, v] of Object.entries(av.availability[n])) out += `- ${day}: free ${v.free.length ? v.free.map((f) => `${f.start} to ${f.end}`).join(", ") : "none"}${v.busy.length ? ` (busy ${v.busy.map((b) => `${b.start} to ${b.end}`).join(", ")})` : ""}\n`;
    }
    return { text: out.trim() + "\n\nThat's all Calendar Agent shares: busy and free blocks, never what they're doing." };
  },

  *schedule(text, ctx) {
    const names = parseNames(text);
    if (!names.length) return { text: "Who should be in it? I can include Jake, Josh, or Priya." };
    const dur = parseDuration(text) || 30;
    const days = parseDays(text);
    const title = parseTitle(text, names);
    const facts = (yield T("get_taught_facts")).facts || [];
    const found = yield T("find_meeting_slots", { attendees: names, duration_min: dur, days: days.length ? days : undefined });
    if (found.isError || !found.candidates.length) return { text: "Nothing works for everyone in that range. Try more days or a shorter meeting." };
    const week = yield T("get_week");
    const opts = pickOptions(found.candidates, facts, names, calNameOf(week));
    ctx.state.options = opts;
    ctx.state.meeting = { title, attendees: names, duration_min: dur };
    return {
      text: `Here are ${opts.length} options for **${title}** (${dur} min with ${names.join(" and ")}). Calendar Agent verified each is free for you and them across all ${week.calendars.length} of your calendars${facts.length ? `, and I weighed your ${facts.length} rule${facts.length === 1 ? "" : "s"}` : ""}:`,
      options: opts.map(({ n, when, headline, reasoning, tags }) => ({ n, when, headline, reasoning, tags })),
    };
  },

  *choose(text, ctx) {
    const n = pickNumber(text);
    const opt = ctx.state.options && ctx.state.options[n - 1];
    if (!opt) return { text: "Pick one of the options above: first, second, or third." };
    const m = ctx.state.meeting;
    const c = opt.candidate;
    const chk = yield T("check_proposed_time", { day: c.day, start_time: c.start, duration_min: m.duration_min, attendees: m.attendees });
    const args = { title: m.title, attendees: m.attendees, day: c.day, start_time: c.start, duration_min: m.duration_min, rationale: opt.reasoning.slice(0, 300) || "Best verified slot." };
    if (c.moves.length) args.move_event_id = c.moves[0].event_id;
    const prop = yield T("propose_meeting", args);
    if (prop.isError) return { text: `I couldn't propose that: ${prop.message} ${prop.hint || ""}` };
    return {
      text: `${prop.say_to_user}\n\nThe check said **${chk.verdict.replace(/_/g, " ")}**. I can bring up the dashboard so you can review and approve it.`,
      actions: [{ label: "Open the dashboard to approve", send: "Pull up the calendar assistant dashboard so I can approve it" }],
    };
  },

  *scheduleAt(text) {
    const names = parseNames(text);
    const day = parseDays(text)[0];
    const start = parseClock(text);
    const dur = parseDuration(text) || 30;
    const title = parseTitle(text, names);
    if (day == null || !start) return { text: "Which day and time? For example: *add 45 minutes with Jake on Tuesday at 11:30*." };
    const chk = yield T("check_proposed_time", { day, start_time: start, duration_min: dur, attendees: names });
    if (chk.isError) return { text: `I couldn't check that time: ${chk.message}` };
    const issueText = chk.issues.map((i) => `- ${i.detail}`).join("\n");
    if (chk.verdict === "blocked" || (chk.verdict === "needs_bump" && !chk.bump_option)) {
      return { text: `I wouldn't book **${DAYS_LONG[day]} ${start}**. Calendar Agent checked all your calendars and:\n${issueText}\n\nWant me to find a time that works?`, actions: [{ label: "Find another time", send: `Find ${dur} minutes with ${names.join(" and ") || "me"} for ${title}` }] };
    }
    const args = { title, attendees: names, day, start_time: start, duration_min: dur, rationale: chk.issues.length ? `Checked: ${chk.issues.map((i) => i.detail).join("; ")}`.slice(0, 300) : "Checked all calendars: free for everyone." };
    if (chk.bump_option) args.move_event_id = chk.bump_option.event_id;
    const prop = yield T("propose_meeting", args);
    if (prop.isError) return { text: `I couldn't propose that: ${prop.message} ${prop.hint || ""}` };
    return { text: `${chk.issues.length ? `Heads-up before you approve:\n${issueText}\n\n` : "All your calendars are clear at that time.\n\n"}${prop.say_to_user}`, actions: [{ label: "Open the dashboard to approve", send: "Pull up the calendar assistant dashboard so I can approve it" }] };
  },

  *invite(text) {
    const names = parseNames(text);
    const day = parseDays(text)[0];
    const range = parseRange(text);
    const start = range ? range.start : parseClock(text);
    const dur = (range && range.duration > 0 ? range.duration : null) || parseDuration(text) || 60;
    const tm = text.match(/invited me to (?:a |an |the )?(.+?)(?: on | at | for |[.,?]|$)/i);
    const title = tm ? tm[1].trim() : "that meeting";
    if (day == null || !start) return { text: "What day and time is it? For example: *Priya invited me to a Roadmap sync on Wednesday 2:00 to 3:00pm*." };
    const chk = yield T("check_proposed_time", { day, start_time: start, duration_min: dur, attendees: names });
    if (chk.isError) return { text: `I couldn't check that time: ${chk.message}` };
    const lines = chk.issues.map((i) => `- ${i.detail}`).join("\n");
    const bad = chk.issues.some((i) => i.severity === "blocking" || i.kind === "buffer_zone");
    const verdict = bad ? "I'd ask for another time." : chk.issues.length ? "Fine to accept, but expect it to be tight." : "Looks clear. I'd accept.";
    return {
      text: `Calendar Agent checked **${title}** (${DAYS_LONG[day]} ${start}, ${dur} min) against all your calendars and your rules:\n${lines || "- No problems found."}\n\n${verdict}`,
      actions: bad ? [{ label: "Find another time", send: `Find ${dur} minutes with ${names.join(" and ") || "me"} for ${title}` }] : [],
    };
  },

  *issues() {
    const week = yield T("get_week");
    return { text: week.issues.length ? `Here's what Calendar Agent found across your ${week.calendars.length} calendars:\n${week.issues.map((i) => `- ${i.text}`).join("\n")}` : "No overlaps, back-to-backs, or buffer problems right now." };
  },

  *status(text, ctx) {
    const p = ctx.state.lastProposal;
    if (!p) return { text: "I don't have a pending proposal. Ask me to set up a meeting first." };
    const st = yield T("get_proposal_status", { proposal_id: p.id });
    const t = { approved: `Approved. **${p.title}** is on your calendar, ${p.when}.${p.move ? ` ${p.move.title} moved to ${p.move.to.when}.` : ""}`, pending_approval: "Still waiting for you to approve it in the dashboard. Nothing is booked yet.", rejected: "You rejected that one, so nothing changed.", expired: "That proposal expired. Ask me again and I'll re-check the calendar." }[st.status];
    return { text: t || `Status: ${st.status}` };
  },

  *teach() {
    return { text: "Rules like that live in Calendar Agent, so they're applied every time. Want me to open it so you can add it?", actions: [{ label: "Open the dashboard", send: "Pull up the calendar assistant dashboard so I can set rules" }] };
  },

  *help() {
    return { text: "I'm connected to Calendar Agent, so I can:\n- tell you about your week or a meeting, using the context you added\n- tell you what rules you've set, and what I know about a person\n- check when Jake, Josh, or Priya are free\n- find meeting times verified free for everyone, including moving a flexible meeting\n- check an invite against your rules\n- open the dashboard\n\nI can't change your calendar myself. I propose, you approve in the dashboard." };
  },
};

/* ------------------------------ routing ------------------------------ */
export function classify(text) {
  const t = text.trim();
  if (/\b(can|could|will)\b.*\bconnect\b|\bconnect\b.*\b(calendar[- ]?agent|calendar assistant|calendar tool|the tool)\b|\b(sign|log) ?in\b/i.test(t)) return "connect";
  if (/\bdashboard\b|\b(open|launch|pull up|bring up)\b.*\b(calendar[- ]?agent|calendar assistant|the tool)\b/i.test(t)) return "dashboard";
  if (/\b(go with|pick|choose|take|option|number)\b.*\b(1|2|3|first|second|third|1st|2nd|3rd)\b|^\s*#?[123]\s*$/i.test(t)) return "choose";
  if (/\b(approved|status|booked yet|did it go through|is it booked|did that go)\b/i.test(t)) return "status";
  if (/\binvited me\b|\bshould i accept\b|\binvite from\b/i.test(t)) return "invite";
  if (/\b(is a|is my) (partner|boss|manager|client|friend)\b|can be (re)?scheduled|can be moved|when you see (a )?flight|add (an? )?(hour|\d+ ?min\w*) buffer|avoid meetings before|remember that/i.test(t)) return "teach";
  if (/\b(add|book|schedule|put|set up|create)\b/i.test(t) && parseDays(t).length && parseClock(t) && /\b(meeting|call|sync|minutes?|hour|with)\b/i.test(t)) return "scheduleAt";
  if (/\b(set up|schedule|find|book|arrange|get)\b/i.test(t) && /(\d+\s*min|hour|meeting|time|slot|call|sync)/i.test(t) && (parseNames(t).length || /meeting/i.test(t))) return "schedule";
  if (/\b(free|available|availability|busy)\b/i.test(t) && parseNames(t).length) return "availability";
  if (/\b(what|which)\b.*\b(rules?|preferences|taught)\b|\bmy rules\b|\bimportant people\b|\bwho (matters|is important)\b|what do you know about (my )?(rules|scheduling|preferences)/i.test(t)) return "facts";
  if (/\b(what do you know about|tell me about|who is|what.s the deal with)\s+(jake|josh|priya)\b/i.test(t)) return "person";
  if (/\b(conflicts?|clash(es)?|overlaps?|back.to.backs?|issues?|heads.?up|problems?)\b/i.test(t)) return "issues";
  if (/\bprep\b|prepare me|brief me/i.test(t)) return "prep";
  if (/tell me about|details|context|notes|what.s the deal|what do i need|about my|agenda/i.test(t)) return "details";
  if (/(what.s|show|list|summar|how.s|anything).*(calendar|schedule|week|day|today|tomorrow|monday|tuesday|wednesday|thursday|friday)|my (schedule|calendar|week)|what.s on/i.test(t)) return "overview";
  return "help";
}

export function* plan(text, ctx) {
  const table = ctx.connected ? CONNECTED : LIMITED;
  const intent = classify(text);
  const fn = table[intent] || table.help;
  return yield* fn(text, ctx);
}

/** After you approve or reject in the dashboard, Muse checks back. (Scripted. Whether a real Muse does this is unverified.) */
export function* followUp(ctx, proposalId) {
  const p = ctx.state.lastProposal;
  if (!p || p.id !== proposalId) return null;
  const st = yield T("get_proposal_status", { proposal_id: proposalId });
  if (st.status === "approved") return { text: `You approved it. **${p.title}** is now on your calendar, ${p.when}.${p.move ? ` ${p.move.title} moved to ${p.move.to.when}.` : ""}` };
  if (st.status === "rejected") return { text: `Understood, I won't book **${p.title}**.` };
  return { text: `That proposal is now ${st.status}.` };
}
