// Extra calendars for the demo profile: three simulated sources merged into one view.
// "Work" is the original 14-event calendar. "School" is a SECOND Google account. "Personal" is an Outlook account.
// Two Google accounts and one Microsoft account: a realistic mix of the calendars a person actually has.
import { t } from "../src/lib/time.js";

export const CALENDARS = [
  { id: "work", name: "Work", provider: "google", account: "you@company.com", color: "#0F172A" },
  { id: "school", name: "School", provider: "google", account: "you@university.edu", color: "#C026D3" },
  { id: "personal", name: "Personal", provider: "outlook", account: "you@outlook.com", color: "#EA580C" },
];

export const EXTRA_EVENTS = [
  { id: "s1", calendar: "school", title: "Algorithms lecture", attendees: ["You"], day: 1, start: t(11), end: t(12, 15) },
  { id: "s2", calendar: "school", title: "Algorithms lecture", attendees: ["You"], day: 3, start: t(11), end: t(12, 15) },
  { id: "s3", calendar: "school", title: "Study group", attendees: ["You"], day: 0, start: t(16), end: t(17) },
  { id: "s4", calendar: "school", title: "Project advisor meeting", attendees: ["You"], day: 4, start: t(10), end: t(11) },
  { id: "p1", calendar: "personal", title: "Dentist appointment", attendees: ["You"], day: 2, start: t(8, 30), end: t(9, 30) },
  { id: "p2", calendar: "personal", title: "Gym", attendees: ["You"], day: 0, start: t(17), end: t(18) },
  { id: "p3", calendar: "personal", title: "Call with landlord", attendees: ["You"], day: 1, start: t(13), end: t(13, 30) },
  { id: "p4", calendar: "personal", title: "Dinner reservation", attendees: ["You"], day: 3, start: t(17), end: t(18) },
];

// Context the user added in the dashboard. A calendar provider doesn't hold this, so an agent without this connector can't see it.
export const SEED_NOTES = {
  e2: "Goal: finish sections 2 and 3 of the Northwind proposal. Priya owns pricing, I own scope. Bring the v2 budget.",
  e3: "Check in on Josh's onboarding. Ask about the data pipeline spike. Low stakes, easy to move.",
  e5: "Just catching up. Nothing to prepare.",
  e6: "Jake wants a go/no-go on the Northwind scope. Bring the revised budget (v3) and the risk list. Priya presents pricing.",
  e8: "Client contact: Dana Whitfield. Agenda: renewal terms and pricing tiers. Do not promise a discount; escalate to Jake.",
  e9: "UA 482 to SFO, departs 3:00 PM. Leave for the airport by 1:00 PM. Confirmation K7Q2LM.",
  e11: "Protected writing time. No meetings if possible.",
  e12: "Review mockups v4. Decision needed on the onboarding flow.",
  e14: "Raise the hiring plan for Q1. Ask Jake for the SFO trip debrief.",
  s1: "Topic: dynamic programming. Problem set 6 due Thursday.",
  s3: "Library room 3B. Flexible, can start late.",
  s4: "Bring a draft of section 3. Ask about an extension on the proposal milestone.",
  p1: "Bring insurance card. Takes about an hour. Overlaps Wednesday standup, tell the team.",
  p3: "About the lease renewal. Can be rescheduled.",
  p4: "Table for four at 5:30 PM. Do not be late.",
};
