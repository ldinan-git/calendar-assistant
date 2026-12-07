// Zod schemas for tool inputs. These double as the documentation Muse reads: it decides when and how
// to call a tool from the descriptions, so every field has one. Closed vocabularies are enums on purpose.
import * as z from "zod/v4";

export const TEAMMATES = ["Jake", "Josh", "Priya"];
export const EVENT_TYPES = ["flight", "client_meeting", "internal_meeting", "one_on_one", "focus_block", "standup", "social", "other"];
export const LEVELS = ["high", "medium", "low"];

export const dayIdx = z.number().int().min(0).max(4).describe("Day of the week: 0=Mon, 1=Tue, 2=Wed, 3=Thu, 4=Fri");
export const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).describe('24-hour time "HH:MM", e.g. "14:30"');
export const teammate = z.enum(TEAMMATES);

export const factSchema = z.object({
  type: z.enum(["person", "preference", "focus_block", "buffer_rule", "project", "other"]).describe("Kind of fact"),
  summary: z.string().min(3).max(140).describe("Plain-English summary, under 14 words, shown to the user"),
  source_text: z.string().min(1).max(500).describe("The user's own words, verbatim. Never paraphrase this field."),
  name: z.string().max(60).optional().describe("person facts: who this is about"),
  attributes: z.record(z.string(), z.string()).optional().describe('person facts: e.g. {"role":"partner"}'),
  priority: z.enum(LEVELS).optional().describe("person facts: how much their meetings matter"),
  flexibility: z.enum(LEVELS).optional().describe("person facts: how easily their meetings can be moved (high = easy)"),
  trigger: z.object({ event_type: z.enum(EVENT_TYPES) }).optional().describe("buffer_rule facts: which kind of event the rule attaches to"),
  buffer_before_min: z.number().int().min(0).max(480).optional().describe("buffer_rule facts: minutes of buffer before the event"),
  buffer_after_min: z.number().int().min(0).max(480).optional().describe("buffer_rule facts: minutes of buffer after the event"),
  severity: z.enum(["warning", "hard"]).optional().describe('buffer_rule facts: "warning" flags, "hard" excludes the slot'),
  rule: z.string().max(200).optional().describe("preference facts: the rule in one sentence"),
  strength: z.enum(["soft", "strong"]).optional().describe("preference facts: how strictly to apply it"),
  day: z.string().max(20).optional().describe("focus_block facts: day name"),
  time: z.string().max(40).optional().describe("focus_block facts: time of day"),
  purpose: z.string().max(100).optional().describe("focus_block facts: what the time is for"),
});

export const ratingSchema = z.object({
  event_id: z.string().describe("Id from get_week"),
  priority: z.enum(LEVELS),
  flexibility: z.enum(LEVELS).describe("high = easy to reschedule"),
  type: z.enum(EVENT_TYPES).describe('Use "flight" for flights so buffer rules attach'),
  reason: z.string().max(80).describe("Max 8 words. Cite the taught fact when one applied."),
});
