// Muse's runtime: a chat, a session with the tool, and the loop that runs the scripted brain.
//
// This module knows Calendar Agent only as a connector at a base URL: it signs in by exchanging a code for a token
// (POST <base>/oauth/token), then speaks MCP over HTTP (<base>/mcp) with that token. It imports nothing from the rest of the project.

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { followUp, plan } from "./scripted.js";
import { trunc, uid } from "./util.js";

const SCOPE_TEXT = {
  "calendar.read": "see your calendars and events, including the context you add",
  "rules.read": "see the scheduling rules you set",
  "availability.read": "check teammates' free/busy",
  "meetings.propose": "propose meetings (you approve each one yourself)",
};

export function createMuse({ getBaseUrl, fetchImpl = fetch }) {
  const session = { connected: false, token: null, scopes: [], connectedAt: null };
  const conv = { messages: [], state: {} };
  let client = null;

  const push = (m) => {
    const msg = { id: uid(), at: new Date().toISOString(), ...m };
    conv.messages.push(msg);
    return msg;
  };

  async function mcp() {
    if (client) return client;
    const c = new Client({ name: "muse-simulated", version: "0.0.0" });
    await c.connect(new StreamableHTTPClientTransport(new URL(`${getBaseUrl()}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${session.token}` } } }));
    client = c;
    return c;
  }

  async function dropSession() {
    session.connected = false;
    session.token = null;
    session.scopes = [];
    conv.state = {};
    if (client) {
      try { await client.close(); } catch { /* already gone */ }
      client = null;
    }
  }

  async function callConnector(name, args) {
    if (!session.connected) return { isError: true, error: "not_connected", message: "Not connected to Calendar Agent." };
    try {
      const c = await mcp();
      const r = await c.callTool({ name, arguments: args });
      let body;
      try { body = JSON.parse(r.content[0].text); } catch { body = { message: r.content && r.content[0] ? r.content[0].text : "" }; }
      return { ...body, isError: !!r.isError };
    } catch (e) {
      if (e && (e.code === 401 || /\b401\b|unauthori[sz]ed/i.test(String(e.message)))) {
        await dropSession(); // the tool revoked our token
        return { isError: true, error: "disconnected", message: "Calendar Agent isn't connected anymore." };
      }
      return { isError: true, error: "tool_failed", message: String(e.message || e) };
    }
  }

  async function run(generator) {
    const steps = [];
    const calls = [];
    const call = async (tool, args = {}) => {
      const t0 = performance.now();
      const result = await callConnector(tool, args);
      steps.push({ tool, args, result: trunc(result), is_error: !!result.isError, ms: Math.round(performance.now() - t0) });
      calls.push({ tool, args, result });
      return result;
    };
    let out;
    try {
      let r = generator.next();
      while (!r.done) r = generator.next(await call(r.value.tool, r.value.args));
      out = r.value;
    } catch (e) {
      out = { text: `Something went wrong while I was working on that: ${e.message}` };
    }
    return { out, steps, calls };
  }

  /** Turn tool results into things the chat can show: a proposal card, a command to open the dashboard. */
  function ui(out, calls) {
    if (!out) return;
    for (const c of calls) {
      if (c.result.isError) continue;
      if (c.tool === "propose_meeting") {
        out.card = { type: "proposal", proposal_id: c.result.proposal_id, title: c.args.title, when: c.result.will_add.when, move: c.result.will_move, warnings: c.result.warnings };
        conv.state.lastProposal = { id: c.result.proposal_id, title: c.args.title, when: c.result.will_add.when, move: c.result.will_move };
      }
      if (c.tool === "open_dashboard") out.openDashboard = { url: c.result.url, view: c.result.view };
    }
  }

  async function turn(text) {
    const wasConnected = session.connected;
    push({ role: "user", text });
    const { out, steps, calls } = await run(plan(text, { connected: session.connected, state: conv.state }));
    if (wasConnected && !session.connected) {
      return push({ role: "muse", text: "Calendar Agent isn't connected anymore, so I can't do that. Sign in again and I'll pick it back up.", signin: true, steps });
    }
    ui(out, calls);
    return push({ role: "muse", ...out, steps });
  }

  /** The user finished signing in on Calendar Agent's own page, which handed the browser a one-time code. */
  async function connect(code) {
    let res;
    let data = {};
    try {
      res = await fetchImpl(`${getBaseUrl()}/oauth/token`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) });
      data = await res.json().catch(() => ({}));
    } catch (e) {
      return { ok: false, message: push({ role: "muse", text: `I couldn't reach Calendar Agent to finish signing in: ${e.message}` }) };
    }
    if (!res.ok || !data.access_token) return { ok: false, message: push({ role: "muse", text: `The sign-in didn't go through: ${data.message || "unknown error"}. Want to try again?`, signin: true }) };
    session.connected = true;
    session.token = data.access_token;
    session.scopes = String(data.scope || "").split(" ").filter(Boolean);
    session.connectedAt = new Date().toISOString();
    const allowed = session.scopes.map((s) => `- ${SCOPE_TEXT[s] || s}`).join("\n");
    return {
      ok: true,
      message: push({
        role: "muse",
        text: `You're signed in, and I'm connected to Calendar Agent. Here's what you allowed me to do:\n${allowed}\n\nI can't change your calendar myself. Want me to open the dashboard so you can set some rules?`,
        actions: [{ label: "Open the dashboard", send: "Pull up the calendar assistant dashboard" }],
      }),
    };
  }

  /** Disconnect from Muse's side: revoke at the tool, then forget the token. */
  async function disconnect() {
    if (session.token) {
      try { await fetchImpl(`${getBaseUrl()}/api/agents/${session.token.slice(-8)}/disconnect`, { method: "POST" }); } catch { /* tool unreachable */ }
    }
    await dropSession();
    push({ role: "system", text: "Disconnected from Calendar Agent." });
  }

  /** Called when the tool revokes the connection from its side. */
  async function onDisconnected() {
    if (!session.connected) return;
    await dropSession();
    push({ role: "system", text: "Calendar Agent disconnected this connection." });
  }

  async function checkBack(proposalId) {
    if (!session.connected) return null;
    const { out, steps } = await run(followUp({ state: conv.state }, proposalId));
    if (!out) return null;
    return push({ role: "muse", auto: true, ...out, steps });
  }

  async function reset() {
    conv.messages = [];
    await dropSession();
  }

  const info = () => ({ connected: session.connected, scopes: session.scopes, connected_at: session.connectedAt });
  const close = () => dropSession();

  return { conv, turn, connect, disconnect, onDisconnected, checkBack, reset, info, close };
}
