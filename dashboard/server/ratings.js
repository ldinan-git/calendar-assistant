// The tool's stand-in for the "rate my week" AI call: keyword rules plus the user's taught rules.
// This is the midpoint's `analyze` step, and like it, a script pretending to be a model. Documented, not hidden.
const BASE = {
  flight: ["high", "low", "Fixed flight, cannot move"],
  client_meeting: ["high", "low", "External client call"],
  standup: ["medium", "low", "Recurring team standup"],
  focus_block: ["medium", "medium", "Protected focus time"],
  one_on_one: ["medium", "medium", "Regular 1:1"],
  social: ["low", "high", "Casual, easy to move"],
  internal_meeting: ["medium", "medium", "Internal working meeting"],
  other: ["medium", "medium", "Personal commitment"],
};

export function judge(ev, facts) {
  const title = ev.title;
  const people = ev.attendees.filter((a) => a !== "You");
  let type = "other";
  if (/\bflight\b|\bUA ?\d+\b|\bairport\b/i.test(title)) type = "flight";
  else if (/\bclient\b|northwind/i.test(title)) type = "client_meeting";
  else if (/standup/i.test(title)) type = "standup";
  else if (/focus|draft block/i.test(title)) type = "focus_block";
  else if (/1:1|check-in/i.test(title)) type = "one_on_one";
  else if (/coffee|catch-up|lunch|dinner|gym|study group/i.test(title)) type = "social";
  else if (people.length) type = "internal_meeting";
  let [priority, flexibility, reason] = BASE[type];
  if (/lecture|class|advisor|dentist|appointment|exam/i.test(title)) [priority, flexibility, reason] = ["high", "low", "Fixed commitment"];
  if (/reservation/i.test(title)) [priority, flexibility, reason] = ["medium", "low", "Reservation, hard to move"];
  for (const f of facts) {
    if (f.type !== "person" || !people.includes(f.name)) continue;
    if (f.priority === "high") {
      priority = "high";
      flexibility = f.flexibility || flexibility;
      reason = `${f.name} is ${f.attributes && f.attributes.role ? "a " + f.attributes.role : "high priority"}`;
    } else if (people.length === 1 && (f.flexibility === "high" || f.priority === "low")) {
      priority = f.priority || priority;
      flexibility = f.flexibility || flexibility;
      reason = `${f.name} is flexible, can reschedule`;
    }
  }
  return { priority, flexibility, type, reason: reason.slice(0, 80) };
}

/** Re-rate events from the current rules. Ratings the user set by hand in the dashboard are left alone. */
export function rateAll(store, { onlyUnrated = false } = {}) {
  store.ratingSource = store.ratingSource || {};
  let n = 0;
  for (const e of store.events) {
    if (store.ratingSource[e.id] === "user") continue;
    if (onlyUnrated && store.ratings[e.id]) continue;
    store.ratings[e.id] = judge(e, store.facts);
    n++;
  }
  return n;
}
