// Thin client for the tool's own server. Same origin, so no CORS and no keys in the browser.
async function j(path, method = "GET", body) {
  const r = await fetch(path, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.message || data.error || r.statusText), { data });
  return data;
}

export const api = {
  state: () => j("/api/state"),
  toolAI: () => j("/api/tool-ai"),
  interpretRule: (text) => j("/api/rules/interpret", "POST", { text }),
  createEvent: (b) => j("/api/events", "POST", b),
  updateEvent: (id, b) => j(`/api/events/${id}`, "PATCH", b),
  deleteEvent: (id) => j(`/api/events/${id}`, "DELETE"),
  addFact: (f) => j("/api/facts", "POST", f),
  deleteFact: (id) => j(`/api/facts/${id}`, "DELETE"),
  approve: (id) => j(`/api/proposals/${id}/approve`, "POST"),
  reject: (id) => j(`/api/proposals/${id}/reject`, "POST"),
  disconnectAgent: (id) => j(`/api/agents/${id}/disconnect`, "POST"),
  authorize: (b) => j("/oauth/authorize", "POST", b),
};

export const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
