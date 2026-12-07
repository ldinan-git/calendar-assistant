// The tool's OWN AI interface: turn a sentence into a structured rule. Ollama if it's running, hardcoded fixtures if not.
// The result says which one answered, so the demo never pretends.
import { factSchema, EVENT_TYPES } from "../../connector/schemas.js";
import { interpretWithFixtures } from "./ruleFixtures.js";

const SYSTEM = `You turn one sentence a user says about how they want their calendar run into ONE structured rule. Return ONLY a JSON object:
{"fact": {...}, "confirmation": "one short friendly sentence"}

The fact has: "type" (one of "person","preference","focus_block","buffer_rule","other"), "summary" (plain English, under 14 words), "source_text" (the user's exact words).
By type:
- person: "name", "attributes" (object like {"role":"partner"}), "priority" ("high"|"medium"|"low"), "flexibility" ("high"|"medium"|"low": how easily their meetings can be moved)
- buffer_rule: "trigger" {"event_type": one of ${EVENT_TYPES.join(", ")}}, "buffer_before_min" (number), "buffer_after_min" (number), "severity" ("warning"|"hard")
- preference: "rule" (string), "strength" ("soft"|"strong")
Only record what the user said. Do not invent details.

Examples:
User: Jake is a partner, anything with him is high priority
{"fact":{"type":"person","name":"Jake","summary":"Jake is a partner, his meetings are high priority","attributes":{"role":"partner"},"priority":"high","flexibility":"low","source_text":"Jake is a partner, anything with him is high priority"},"confirmation":"Got it: Jake is a partner, so anything with him is high priority."}
User: Josh is a friend and his meetings can be rescheduled
{"fact":{"type":"person","name":"Josh","summary":"Josh is a friend, his meetings can move","attributes":{"relationship":"friend"},"priority":"low","flexibility":"high","source_text":"Josh is a friend and his meetings can be rescheduled"},"confirmation":"Got it: Josh's meetings are fine to reschedule."}
User: When you see a flight, add an hour buffer warning period
{"fact":{"type":"buffer_rule","summary":"Flights get a 1-hour buffer warning on both sides","trigger":{"event_type":"flight"},"buffer_before_min":60,"buffer_after_min":60,"severity":"warning","source_text":"When you see a flight, add an hour buffer warning period"},"confirmation":"Got it: I'll warn you about anything within an hour of a flight."}`;

/** Models are sloppy: drop empty fields, coerce numbers, lowercase enums, and always keep the user's own words. */
function clean(fact, text) {
  const out = {};
  for (const [k, v] of Object.entries(fact || {})) if (v !== null && v !== undefined && v !== "") out[k] = v;
  for (const k of ["buffer_before_min", "buffer_after_min"]) if (k in out) out[k] = Number(out[k]);
  for (const k of ["priority", "flexibility", "severity", "strength", "type"]) if (typeof out[k] === "string") out[k] = out[k].toLowerCase().trim();
  if (out.trigger && typeof out.trigger.event_type === "string") out.trigger = { event_type: out.trigger.event_type.toLowerCase().trim().replace(/[\s-]+/g, "_") };
  if (typeof out.summary === "string") out.summary = out.summary.slice(0, 140);
  out.source_text = text;
  return out;
}

export function createToolAI({ ollama }) {
  async function interpretRule(text) {
    const det = await ollama.detect();
    let note;
    if (det.available) {
      try {
        const { json, model } = await ollama.chatJSON({ system: SYSTEM, user: text });
        const parsed = factSchema.safeParse(clean(json.fact || json, text));
        if (!parsed.success) throw new Error("its answer didn't fit the rule format (" + parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ").slice(0, 160) + ")");
        return { fact: parsed.data, confirmation: json.confirmation ? String(json.confirmation).slice(0, 200) : `Saved: ${parsed.data.summary}`, interpreter: { kind: "ollama", model } };
      } catch (e) {
        note = `Ollama (${det.model}) couldn't do it: ${e.message}. Used the built-in fixtures instead.`;
      }
    } else note = `Ollama isn't available (${det.reason}). Used the built-in fixtures.`;
    const fx = interpretWithFixtures(text);
    if (!fx) return { error: "not_understood", note };
    return { fact: fx.fact, confirmation: fx.confirmation, interpreter: { kind: "fixtures", note } };
  }
  return { interpretRule };
}
