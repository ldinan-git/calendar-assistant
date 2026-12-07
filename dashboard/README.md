# calendar-agent tool

The product. It is a calendar tool with its own interface and its own AI, which a personal agent can connect to. It knows nothing about Muse.

```
ui/DashboardApp.jsx, Dashboard.jsx    the dashboard page (works on its own at /dashboard.html)
ui/auth.jsx                           the sign-in and consent page an agent sends you to
server/api.js                         the human's door: events, rules, proposals, connected agents
server/ai.js, ollama.js, ruleFixtures.js   the tool's own AI: Ollama if running, fixtures if not, and always says which
server/ratings.js                     the stand-in that rates events from your rules (the midpoint's analyze step)
server/auth.js                        simulated sign-in: code, token, revoke
```

The agent's door into the same calendar is `connector/` (MCP). The dashboard can edit events and approve proposals; the agent can't.

See `documentation/13-fake-muse-demo.md`.
