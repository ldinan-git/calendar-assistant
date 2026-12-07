// In-memory state for the connector. Resets on restart.
// profile "single": the original 14-event work calendar (used by the standalone connector and its tests).
// profile "demo":   three simulated calendars merged (work, school, personal) plus the user's context notes.
// A real connector would read calendars through Google/Graph and persist per user.

import { readFileSync } from "node:fs";
import { INITIAL_EVENTS, OTHER_BUSY } from "../src/data/mock.js";
import { CALENDARS, EXTRA_EVENTS, SEED_NOTES } from "./demoData.js";

const baseRatings = JSON.parse(readFileSync(new URL("../responses/analyze/base.json", import.meta.url), "utf8"));

export function createStore({ profile = "single" } = {}) {
  const events = structuredClone(INITIAL_EVENTS).map((e) => ({ ...e, calendar: "work" }));
  let calendars = [CALENDARS[0]];
  if (profile === "demo") {
    events.push(...structuredClone(EXTRA_EVENTS));
    events.forEach((e) => {
      if (SEED_NOTES[e.id]) e.notes = SEED_NOTES[e.id];
    });
    calendars = structuredClone(CALENDARS);
  }
  return {
    profile,
    calendars,
    events,
    otherBusy: structuredClone(OTHER_BUSY),
    facts: [],
    // Stand-in for the agent's judgment before it has been taught anything. Events added later start unrated.
    ratings: structuredClone(baseRatings),
    proposals: new Map(),
    audit: [],
  };
}
