// Muse-compatible connector: a remote MCP server over streamable HTTP with bearer-key auth.
//
//   POST /mcp                       MCP endpoint (stateless streamable HTTP). Requires Authorization: Bearer <key>
//   GET  /health                    unauthenticated liveness check
//   GET  /audit                     last tool calls (requires the key)
//   GET  /approvals/:id             human approval page for a proposal (the user opens this, not the agent)
//   POST /approvals/:id/approve|reject
//
// Why these choices (all from the documentation read for this project, see documentation/11-muse-connector.md):
//   - Muse connects from Meta's cloud, so the URL must be public HTTPS. localhost and stdio will not work for real.
//   - A static bearer key is the smoothest auth Muse supports; OAuth is reported to take more back-and-forth.
//   - Stateless transport: no session to lose between Muse's calls. State lives in the store, not the transport.

import { timingSafeEqual } from "node:crypto";
import { pathToFileURL } from "node:url";
import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { uid } from "../src/lib/time.js";
import { createStore } from "./state.js";
import { assessSlot, registerTools, slotOut } from "./tools.js";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function safeEqual(a, b) {
  const A = Buffer.from(a);
  const B = Buffer.from(b);
  return A.length === B.length && timingSafeEqual(A, B);
}

/** Shared by the approval page and the dashboard API: decide a proposal as the human. Returns {code, body}. */
export function decideProposal(store, id, verdict, actor = "you (approval page)") {
  const p = store.proposals.get(id);
  if (!p) return { code: 404, body: { error: "unknown_proposal" } };
  if (p.status === "pending_approval" && Date.now() > Date.parse(p.expires_at)) p.status = "expired";
  if (p.status !== "pending_approval") return { code: 409, body: { error: "already_decided", status: p.status } };
  if (verdict === "approve") {
    const r = applyProposal(store, p);
    if (!r.ok) {
      p.status = "stale";
      p.decided_at = new Date().toISOString();
      return { code: 409, body: { error: "stale", message: r.reason } };
    }
    p.status = "approved";
  } else p.status = "rejected";
  p.decided_at = new Date().toISOString();
  store.audit.unshift({ at: p.decided_at, actor, tool: `approval:${p.status}`, args: p.id, is_error: false });
  return { code: 200, body: { status: p.status } };
}

/** Apply an approved proposal to the calendar. Re-checks first: the calendar may have changed since it was proposed. */
function applyProposal(store, p) {
  const ignore = new Set(p.move ? [p.move.event_id] : []);
  const a = assessSlot(store, p.slot, p.attendees, ignore);
  if (a.teammateBusy.length || a.userConflicts.length) return { ok: false, reason: "The calendar changed since this was proposed and the time is no longer free." };
  if (p.move) {
    const ev = store.events.find((e) => e.id === p.move.event_id);
    if (!ev) return { ok: false, reason: "The meeting to be moved no longer exists." };
    ev.day = p.move.to_raw.day;
    ev.start = p.move.to_raw.start;
    ev.end = p.move.to_raw.end;
    ev.moved = true;
  }
  store.events.push({ id: uid(), calendar: "work", title: p.title, attendees: ["You", ...p.attendees], day: p.slot.day, start: p.slot.start, end: p.slot.end, isNew: true });
  return { ok: true };
}

export async function startServer({
  port = Number(process.env.PORT || 8788),
  host = process.env.HOST || "127.0.0.1",
  apiKey = process.env.CONNECTOR_API_KEY || "demo-key-change-me",
  publicBaseUrl = process.env.PUBLIC_BASE_URL,
  allowedHosts = process.env.ALLOWED_HOSTS ? process.env.ALLOWED_HOSTS.split(",") : undefined,
  profile = "single",
  acceptToken, // optional (token) => boolean: lets a sign-in service issue its own bearer tokens besides the static key
  dashboardPath, // e.g. "/dashboard.html". When set, the open_dashboard tool can point the agent's user at it
  extend, // optional async ({ app, store, getBaseUrl }) hook: add routes (e.g. the demo's REST API and UI) before listening
} = {}) {
  const store = createStore({ profile });
  // If a host allow-list is given, loopback must stay allowed: in-process callers (like the demo Muse) reach this server at 127.0.0.1
  const allowed = allowedHosts ? [...new Set([...allowedHosts, "127.0.0.1", "localhost"])] : undefined;
  const app = createMcpExpressApp({ host, allowedHosts: allowed });
  app.use(express.urlencoded({ extended: false }));

  const requireKey = (req, res, next) => {
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || "");
    if (!m || !(safeEqual(m[1], apiKey) || (acceptToken && acceptToken(m[1])))) {
      res.status(401).set("WWW-Authenticate", 'Bearer realm="calendar-agent"').json({ error: "unauthorized", hint: "Send Authorization: Bearer <connector key>." });
      return;
    }
    next();
  };

  app.get("/health", (_req, res) => res.json({ ok: true, name: "calendar-agent-connector", tools: 11 }));
  app.get("/audit", requireKey, (_req, res) => res.json({ entries: store.audit }));

  /* ---- MCP endpoint ---- */
  const baseUrl = () => publicBaseUrl || `http://${host === "0.0.0.0" ? "localhost" : host}:${actualPort}`;
  app.post("/mcp", requireKey, async (req, res) => {
    const server = new McpServer({ name: "calendar-agent", version: "0.1.0" });
    registerTools(server, store, { publicBaseUrl: baseUrl(), dashboardPath });
    try {
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      res.on("close", () => {
        transport.close();
        server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error("MCP request failed:", err);
      if (!res.headersSent) res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal server error" }, id: null });
    }
  });
  // Stateless: no server-initiated streams and no sessions to delete.
  const notAllowed = (_req, res) => res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed." }, id: null });
  app.get("/mcp", notAllowed);
  app.delete("/mcp", notAllowed);

  /* ---- human approval (out of band: the agent never calls these) ---- */
  app.get("/approvals/:id", (req, res) => {
    const p = store.proposals.get(req.params.id);
    if (!p) return res.status(404).send("<p>No such proposal.</p>");
    if (p.status === "pending_approval" && Date.now() > Date.parse(p.expires_at)) p.status = "expired";
    const warn = p.warnings.length ? `<ul>${p.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : "<p>No warnings.</p>";
    res.type("html").send(`<!doctype html><meta charset="utf-8"><title>Approve meeting</title>
<body style="font-family:system-ui;max-width:520px;margin:40px auto;line-height:1.5">
<h1 style="font-size:20px">Review proposal</h1>
<p><b>${esc(p.title)}</b><br>${esc(slotOut(p.slot).when)}<br>With ${esc(p.attendees.join(", ") || "no one else")}</p>
${p.move ? `<p><b>Also moves:</b> ${esc(p.move.title)}<br>from ${esc(p.move.from.when)}<br>to ${esc(p.move.to.when)}</p>` : ""}
<p><b>Why:</b> ${esc(p.rationale)}</p>
<h2 style="font-size:16px">Warnings</h2>${warn}
<p>Status: <b>${esc(p.status)}</b></p>
${p.status === "pending_approval" ? `<form method="post" action="/approvals/${esc(p.id)}/approve" style="display:inline"><button>Approve</button></form>
<form method="post" action="/approvals/${esc(p.id)}/reject" style="display:inline"><button>Reject</button></form>` : ""}
</body>`);
  });

  const decide = (verdict) => (req, res) => {
    const r = decideProposal(store, req.params.id, verdict);
    if (r.code !== 200) return res.status(r.code).json(r.body);
    if ((req.headers.accept || "").includes("application/json")) return res.json(r.body);
    res.type("html").send(`<p style="font-family:system-ui">Proposal ${esc(r.body.status)}. You can close this tab.</p>`);
  };
  app.post("/approvals/:id/approve", decide("approve"));
  app.post("/approvals/:id/reject", decide("reject"));

  let actualPort = port;
  if (extend) await extend({ app, store, getBaseUrl: baseUrl, getLocalUrl: () => `http://127.0.0.1:${actualPort}` });
  const http = await new Promise((resolve, reject) => {
    // Express 5 hands listen errors to this callback instead of throwing, so check it
    const s = app.listen(port, host, (err) => (err ? reject(err) : resolve(s)));
    s.on("error", reject);
  });
  actualPort = http.address().port;
  return {
    app,
    store,
    port: actualPort,
    url: `http://${host === "0.0.0.0" ? "localhost" : host}:${actualPort}`,
    apiKey,
    // closeAllConnections: a connected agent (e.g. the demo's Muse) holds keep-alive sockets that would otherwise stall shutdown
    close: () => new Promise((r) => {
      http.close(() => r());
      http.closeAllConnections();
    }),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = await startServer();
  console.log(`calendar-agent connector listening on ${s.url}`);
  console.log(`  MCP endpoint:  ${s.url}/mcp   (Authorization: Bearer ${s.apiKey === "demo-key-change-me" ? "demo-key-change-me  <- change this" : "<your key>"})`);
  console.log("  Muse cannot reach this address: it needs a public HTTPS URL. See connector/README.md.");
}
