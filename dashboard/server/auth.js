// A SIMULATED sign-in for connecting a personal agent to the tool. It has the shape of OAuth's authorization-code flow
// (the password is typed on OUR page, never into the agent; the agent gets a short-lived code, then a token), but it is not
// real OAuth: one demo account, no PKCE, no real consent store. Tokens are what the connector accepts on /mcp.
import { randomBytes } from "node:crypto";

export const DEMO_ACCOUNT = { email: "you@company.com", password: "demo" };
export const SCOPES = [
  { id: "calendar.read", label: "See your calendars and events, including the context notes you add" },
  { id: "rules.read", label: "See the scheduling rules you set" },
  { id: "availability.read", label: "Check teammates' free/busy (never what they're doing)" },
  { id: "meetings.propose", label: "Propose meetings. You approve each one yourself; the agent can't change your calendar" },
];
const rand = (n) => randomBytes(n).toString("hex");

export function createAuth({ onRevoked } = {}) {
  const codes = new Map();
  const tokens = new Map();

  const agents = () => [...tokens.entries()].map(([token, t]) => ({ id: token.slice(-8), name: t.client, scopes: t.scopes, connected_at: t.at }));

  function register(app) {
    app.post("/oauth/authorize", (req, res) => {
      const { email, password, client } = req.body || {};
      if (email !== DEMO_ACCOUNT.email || password !== DEMO_ACCOUNT.password) return res.status(401).json({ error: "invalid_credentials", message: "That email or password isn't right. (Demo account: use the prefilled values.)" });
      const code = rand(8);
      codes.set(code, { client: String(client || "Muse (simulated)").slice(0, 60), expires: Date.now() + 2 * 60_000 });
      res.json({ code });
    });
    app.post("/oauth/token", (req, res) => {
      const c = codes.get((req.body || {}).code);
      codes.delete((req.body || {}).code); // one use
      if (!c || Date.now() > c.expires) return res.status(400).json({ error: "invalid_grant", message: "That code is invalid or expired." });
      const token = "ca_" + rand(16);
      tokens.set(token, { client: c.client, scopes: SCOPES.map((s) => s.id), at: new Date().toISOString() });
      res.json({ access_token: token, token_type: "Bearer", scope: SCOPES.map((s) => s.id).join(" ") });
    });
    app.get("/api/agents", (_req, res) => res.json({ agents: agents() }));
    app.post("/api/agents/:id/disconnect", (req, res) => {
      const hit = [...tokens.keys()].find((t) => t.slice(-8) === req.params.id);
      if (!hit) return res.status(404).json({ error: "unknown_agent" });
      const t = tokens.get(hit);
      tokens.delete(hit);
      if (onRevoked) onRevoked(t.client);
      res.json({ disconnected: t.client });
    });
  }

  return {
    register,
    agents,
    acceptToken: (t) => tokens.has(t),
    reset() { codes.clear(); tokens.clear(); },
  };
}
