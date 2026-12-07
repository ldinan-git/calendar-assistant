// The midpoint's hardcoded "extract" responses, plus small parsers for simple sentences of the same shape.
// Used when Ollama isn't available (or its answer is rejected). Fake API responses are fine here: they are what an LLM
// would have returned for these sentences. The rule for this file: if it can't read a sentence faithfully, it declines
// (returns null). It must never answer with a rule the user didn't ask for.
import { readFileSync } from "node:fs";

const fx = (f) => JSON.parse(readFileSync(new URL(`../../responses/${f}`, import.meta.url), "utf8"));
const JAKE = fx("extract/jake_partner.json");
const JOSH = fx("extract/josh_flexible.json");
const FLIGHT = fx("extract/flight_buffer.json");
const EARLY = fx("extract/no_early_meetings.json");

// Negations flip a rule's meaning, and a regex can't follow that, so don't guess.
const NEGATION = /\b(not|cannot|except|unless)\b|n't\b/i;

/** Reads "add an hour / 30 minute / 2 hour buffer around flights or client meetings" from the sentence itself. */
function parseBuffer(text) {
  if (!/buffer/i.test(text)) return null;
  const mins = text.match(/(\d+)\s*(?:min|mins|minutes?)\b/i);
  const hrs = text.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\b/i);
  let n = null;
  if (mins) n = Number(mins[1]);
  else if (hrs) n = Math.round(Number(hrs[1]) * 60);
  else if (/half an hour/i.test(text)) n = 30;
  else if (/\b(an|one) hour\b/i.test(text)) n = 60;
  const type = /client/i.test(text) ? "client_meeting" : /flight/i.test(text) ? "flight" : null;
  if (!n || n > 480 || !type) return null;
  return { n, type, severity: /\bhard\b|\bnever\b/i.test(text) ? "hard" : "warning" };
}

export function interpretWithFixtures(text) {
  if (NEGATION.test(text)) return null;

  const buf = parseBuffer(text);
  if (buf) {
    // the canonical sentence keeps its hand-written wording; any other number is read from the sentence
    if (buf.type === "flight" && buf.n === 60 && buf.severity === "warning") return { fact: { ...FLIGHT.facts[0], source_text: text }, confirmation: FLIGHT.confirmation };
    const label = buf.type.replace("_", " ");
    return {
      fact: { type: "buffer_rule", summary: `${label} gets a ${buf.n}-minute buffer${buf.severity === "hard" ? " (hard)" : ""}`, trigger: { event_type: buf.type }, buffer_before_min: buf.n, buffer_after_min: buf.n, severity: buf.severity, source_text: text },
      confirmation: `Got it: a ${buf.n}-minute buffer around ${label}s.`,
    };
  }

  if (/jake.*partner/i.test(text)) return { fact: { ...JAKE.facts[0], source_text: text }, confirmation: JAKE.confirmation };
  if (/josh.*(friend|reschedul)/i.test(text)) return { fact: { ...JOSH.facts[0], source_text: text }, confirmation: JOSH.confirmation };
  if (/before 10\b/i.test(text)) return { fact: { ...EARLY.facts[0], source_text: text }, confirmation: EARLY.confirmation };

  let m = text.match(/^\s*([A-Z][a-z]+)\s+is\s+(?:a|an|my)\s+([a-z ]+?)(?:[,.;]|$)/);
  if (m) {
    const role = m[2].trim();
    const high = /partner|boss|manager|client|director/.test(role) || /high priority/i.test(text);
    const flex = /reschedul|can be moved|flexible/i.test(text) ? "high" : high ? "low" : "medium";
    return {
      fact: { type: "person", name: m[1], summary: `${m[1]} is a ${role}${high ? ", high priority" : ""}`.slice(0, 140), attributes: { role }, priority: high ? "high" : "medium", flexibility: flex, source_text: text },
      confirmation: `Got it: ${m[1]} is a ${role}.`,
    };
  }
  m = text.match(/avoid meetings before (\d{1,2})(?::00)?\s*(am)?\b/i);
  if (m) return { fact: { type: "preference", summary: `Avoid meetings before ${m[1]}am`, rule: `avoid meetings before ${m[1]}:00`, strength: "soft", source_text: text }, confirmation: `Got it: I'll steer away from meetings before ${m[1]}am.` };
  return null;
}
