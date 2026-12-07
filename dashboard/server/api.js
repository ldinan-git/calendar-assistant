// REST API for the dashboard: the human's door into the shared calendar store.
// The dashboard can edit events and approve proposals directly because a person is clicking. The agent's door is /mcp, which can't.
// This module knows nothing about Muse. The composition layer passes hooks for "a proposal was decided" and "reset".

import * as z from "zod/v4";
import { DAYS, uid } from "../../src/lib/time.js";
import { computeFlags, computeZones, summarizeIssues } from "../../src/lib/scheduler.js";
import { decideProposal } from "../../connector/server.js";
import { createStore } from "../../connector/state.js";
import { EVENT_TYPES, LEVELS, TEAMMATES, factSchema } from "../../connector/schemas.js";
import { rateAll } from "./ratings.js";

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const eventBody = z.object({
  title: z.string().min(1).max(100),
  calendar: z.enum(["work", "school", "personal"]),
  day: z.number().int().min(0).max(4),
  start_time: clock,
  end_time: clock,
  attendees: z.array(z.enum(TEAMMATES)),
  notes: z.string().max(1000),
  rating: z.object({ priority: z.enum(LEVELS), flexibility: z.enum(LEVELS), type: z.enum(EVENT_TYPES), reason: z.string().max(80) }),
});
const toMin = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));

function audit(store, tool, args) {
  store.audit.unshift({ at: new Date().toISOString(), actor: "you (dashboard)", tool, args: JSON.stringify(args).slice(0, 300), is_error: false });
  store.audit.length = Math.min(store.audit.length, 200);
}

export function serializeState(store, { agents }) {
  const zones = computeZones(store.events, store.facts, store.ratings);
  const flags = computeFlags(store.events, zones);
  const flagsOut = Object.fromEntries(
    Object.entries(flags).map(([id, f]) => [id, {
      conflict: f.conflict.map((e) => ({ id: e.id, title: e.title })),
      b2bWith: f.b2bWith.map((e) => ({ id: e.id, title: e.title })),
      zone: f.zone ? { title: f.zone.title } : null,
    }])
  );
  const events = store.events.filter((e) => !e.pending);
  return {
    week_of: "2026-11-02",
    calendars: store.calendars.map((c) => ({ ...c, events: events.filter((e) => e.calendar === c.id).length })),
    events,
    analysis: store.ratings,
    flags: flagsOut,
    zones,
    issues: summarizeIssues(store.events, flags, DAYS),
    facts: store.facts,
    proposals: [...store.proposals.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    audit: store.audit.slice(0, 40),
    otherBusy: store.otherBusy,
    agents: agents(),
  };
}

export function registerDashboardApi(app, store, { ai, ollama, auth, hooks = {} }) {
  const bad = (res, err) => res.status(400).json({ error: "invalid", message: err.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ") });

  app.get("/api/state", (_req, res) => res.json(serializeState(store, { agents: auth.agents })));
  app.get("/api/tool-ai", async (_req, res) => {
    const d = await ollama.detect({ force: true });
    res.json({ ollama: d.available ? { available: true, model: d.model, base: d.base } : { available: false, reason: d.reason, base: d.base } });
  });

  /* ---- events ---- */
  app.post("/api/events", (req, res) => {
    const p = eventBody.omit({ rating: true }).safeParse(req.body);
    if (!p.success) return bad(res, p.error);
    const b = p.data;
    const start = toMin(b.start_time);
    const end = toMin(b.end_time);
    if (end <= start) return res.status(400).json({ error: "invalid", message: "End time must be after start time." });
    const ev = { id: "d" + uid(), calendar: b.calendar, title: b.title, attendees: ["You", ...b.attendees], day: b.day, start, end, notes: b.notes || undefined };
    store.events.push(ev);
    rateAll(store, { onlyUnrated: true });
    audit(store, "event:create", { title: ev.title, calendar: ev.calendar });
    res.status(201).json(ev);
  });

  app.patch("/api/events/:id", (req, res) => {
    const ev = store.events.find((e) => e.id === req.params.id);
    if (!ev) return res.status(404).json({ error: "unknown_event" });
    const p = eventBody.partial().safeParse(req.body);
    if (!p.success) return bad(res, p.error);
    const b = p.data;
    const start = b.start_time ? toMin(b.start_time) : ev.start;
    const end = b.end_time ? toMin(b.end_time) : ev.end;
    if (end <= start) return res.status(400).json({ error: "invalid", message: "End time must be after start time." });
    if (b.title !== undefined) ev.title = b.title;
    if (b.calendar !== undefined) ev.calendar = b.calendar;
    if (b.day !== undefined) ev.day = b.day;
    if (b.attendees !== undefined) ev.attendees = ["You", ...b.attendees];
    if (b.notes !== undefined) ev.notes = b.notes || undefined;
    ev.start = start;
    ev.end = end;
    if (b.rating) {
      store.ratings[ev.id] = b.rating;
      store.ratingSource = store.ratingSource || {};
      store.ratingSource[ev.id] = "user"; // a hand-set rating is not overwritten when rules change
    }
    audit(store, "event:update", { id: ev.id, fields: Object.keys(b) });
    res.json(ev);
  });

  app.delete("/api/events/:id", (req, res) => {
    const i = store.events.findIndex((e) => e.id === req.params.id);
    if (i < 0) return res.status(404).json({ error: "unknown_event" });
    const [ev] = store.events.splice(i, 1);
    delete store.ratings[ev.id];
    audit(store, "event:delete", { title: ev.title });
    res.json({ deleted: ev.id });
  });

  /* ---- rules: say it in plain English (the tool's own AI), or use a form ---- */
  app.post("/api/rules/interpret", async (req, res) => {
    const text = typeof (req.body || {}).text === "string" ? req.body.text.trim() : "";
    if (text.length < 3 || text.length > 300) return res.status(400).json({ error: "invalid", message: "Say a rule in a sentence, up to 300 characters." });
    const r = await ai.interpretRule(text);
    if (r.error) return res.status(422).json({ error: "not_understood", message: "I couldn't turn that into a rule. Try something like \"Jake is a partner, anything with him is high priority\".", note: r.note });
    const fact = { ...r.fact, id: uid(), created_at: new Date().toISOString().slice(0, 10), interpreted_by: r.interpreter.kind === "ollama" ? `ollama:${r.interpreter.model}` : "fixtures" };
    store.facts.push(fact);
    const rated = rateAll(store);
    audit(store, "rule:add", { summary: fact.summary, interpreted_by: fact.interpreted_by });
    res.status(201).json({ fact, confirmation: r.confirmation, interpreter: r.interpreter, re_rated: rated });
  });

  app.post("/api/facts", (req, res) => {
    const p = factSchema.safeParse(req.body);
    if (!p.success) return bad(res, p.error);
    const fact = { ...p.data, id: uid(), created_at: new Date().toISOString().slice(0, 10), interpreted_by: "form" };
    store.facts.push(fact);
    rateAll(store);
    audit(store, "rule:add", { summary: fact.summary, interpreted_by: "form" });
    res.status(201).json(fact);
  });
  app.delete("/api/facts/:id", (req, res) => {
    const before = store.facts.length;
    store.facts = store.facts.filter((f) => f.id !== req.params.id);
    if (store.facts.length === before) return res.status(404).json({ error: "unknown_fact" });
    rateAll(store);
    audit(store, "rule:delete", { id: req.params.id });
    res.json({ deleted: req.params.id });
  });

  /* ---- proposals: the human approves here. The agent has no way to call this. ---- */
  const decide = (verdict) => async (req, res) => {
    const r = decideProposal(store, req.params.id, verdict, "you (dashboard)");
    if (r.code === 200 && hooks.onProposalDecided) await hooks.onProposalDecided(req.params.id, r.body.status);
    res.status(r.code).json(r.body);
  };
  app.post("/api/proposals/:id/approve", decide("approve"));
  app.post("/api/proposals/:id/reject", decide("reject"));

  /* ---- reset ---- */
  app.post("/api/reset", (_req, res) => {
    const fresh = createStore({ profile: "demo" });
    for (const k of Object.keys(store)) delete store[k];
    Object.assign(store, fresh);
    rateAll(store);
    auth.reset();
    if (hooks.onReset) hooks.onReset();
    res.json({ ok: true });
  });
}
