// Tests for the demo: Muse before and after connecting, the tool's sign-in, the tool's own AI (Ollama or fixtures), the shared calendar,
// and the separation between the Muse module and the tool.
//   npm run check:demo            backend only
//   npm run check:demo -- --ui    also fetches the pages from Vite and checks they compile
import http from "node:http";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { startDemo } from "./server.js";
import { overlaps } from "../src/lib/scheduler.js";

let failed = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`);
  if (!cond) failed++;
};
const withUi = process.argv.includes("--ui");
const root = fileURLToPath(new URL("../", import.meta.url));

/* ---------------- a fake Ollama: same endpoints and shapes as the real one, with failure modes ---------------- */
function fakeOllama() {
  const f = { mode: "good", requests: [] };
  f.server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const send = (code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
      if (req.url === "/api/tags") return send(200, { models: [{ name: "nomic-embed-text:latest" }, { name: "llama3.1:latest" }] });
      if (req.url === "/v1/chat/completions" && req.method === "POST") {
        const b = JSON.parse(body);
        f.requests.push(b);
        const user = b.messages[b.messages.length - 1].content;
        let content;
        if (f.mode === "garbage") content = "Sorry, I can't help with that.";
        else if (f.mode === "invalid") content = JSON.stringify({ fact: { type: "buffer_rule", summary: "Bad buffer", trigger: { event_type: "plane" }, buffer_before_min: 99999, buffer_after_min: 60, severity: "warning" }, confirmation: "ok" });
        else {
          let fact;
          if (/flight/i.test(user)) fact = { type: "buffer_rule", summary: "Flights get a 1-hour buffer warning", trigger: { event_type: "flight" }, buffer_before_min: "60", buffer_after_min: 60, severity: "Warning" };
          else if (/jake/i.test(user)) fact = { type: "person", name: "Jake", summary: "Jake is a partner, his meetings are high priority", attributes: { role: "partner" }, priority: "high", flexibility: "low", rule: null };
          else fact = { type: "preference", summary: "A test preference", rule: user, strength: "soft" };
          content = JSON.stringify({ fact, confirmation: "Got it (answered by the fake Ollama)." });
        }
        return send(200, { model: b.model, choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }] });
      }
      send(404, { error: "not found" });
    });
  });
  return new Promise((r) => f.server.listen(0, "127.0.0.1", () => { f.url = `http://127.0.0.1:${f.server.address().port}`; r(f); }));
}

/* ---------------- source-level separation: who imports whom ---------------- */
function importsOf(file) {
  const src = readFileSync(file, "utf8");
  return [...src.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g)].map((m) => m[1]).filter((s) => s.startsWith("."));
}
function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(js|jsx|mjs)$/.test(n) ? [p] : [];
  });
}
function crossImports(moduleDir, forbidden) {
  const bad = [];
  for (const file of walk(join(root, moduleDir))) {
    for (const spec of importsOf(file)) {
      const target = resolve(dirname(file), spec);
      for (const f of forbidden) if (target.startsWith(join(root, f))) bad.push(`${file.replace(root, "")} -> ${spec}`);
      if (moduleDir === "muse" && !target.startsWith(join(root, "muse"))) bad.push(`${file.replace(root, "")} -> ${spec}`);
    }
  }
  return [...new Set(bad)];
}

const fake = await fakeOllama();
const demo = await startDemo({ port: 0, ui: withUi, apiKey: "demo-test-key", env: { OLLAMA_URL: fake.url } });
const offline = await startDemo({ port: 0, ui: false, apiKey: "k-offline", env: { OLLAMA_URL: "http://127.0.0.1:9" } });

const apiOn = (d) => async (path, method = "GET", body) => {
  const r = await fetch(d.url + path, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  let json = {};
  try { json = await r.json(); } catch { /* not json */ }
  return { ...json, http: r.status };
};
const api = apiOn(demo);
const chat = async (message) => (await api("/api/muse/chat", "POST", { message })).message;
const state = () => api("/api/state");
const signIn = async (d = api) => {
  const { code } = await d("/oauth/authorize", "POST", { email: "you@company.com", password: "demo", client: "Muse (simulated)" });
  return d("/api/muse/connect", "POST", { code });
};
const slotOf = (when) => {
  const m = when.match(/^(\w{3}) (\d+):(\d+) (AM|PM)/);
  return { day: ["Mon", "Tue", "Wed", "Thu", "Fri"].indexOf(m[1]), start: ((Number(m[2]) % 12) + (m[4] === "PM" ? 12 : 0)) * 60 + Number(m[3]) };
};

try {
  /* ---------- the world ---------- */
  let st = await state();
  ok(st.calendars.length === 3 && st.events.length === 22, "demo world: 3 calendars, 22 events merged");
  ok(Object.keys(st.analysis).length === 22, "the tool rated all 22 events itself at startup (no agent involved)");
  ok(st.agents.length === 0, "no agent is connected at the start");
  ok(st.issues.some((i) => /Dentist appointment/.test(i.text)), "cross-calendar overlap found: Dentist (personal) vs Wednesday standup (work)");

  /* ---------- sign-in and tokens ---------- */
  const noToken = await fetch(`${demo.url}/mcp`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  ok(noToken.status === 401, "the connector refuses an agent with no token");
  ok((await api("/oauth/authorize", "POST", { email: "you@company.com", password: "wrong" })).http === 401, "sign-in with a wrong password is refused (401)");
  const a1 = await api("/oauth/authorize", "POST", { email: "you@company.com", password: "demo", client: "Test agent" });
  ok(typeof a1.code === "string", "sign-in with the demo account returns a one-time code, not a token");
  const t1 = await api("/oauth/token", "POST", { code: a1.code });
  ok(t1.access_token && t1.access_token.startsWith("ca_") && t1.scope.split(" ").length === 4, "the code is exchanged for a token with 4 scopes");
  ok((await api("/oauth/token", "POST", { code: a1.code })).http === 400, "a code can be used only once");
  const raw = new Client({ name: "t", version: "1" });
  await raw.connect(new StreamableHTTPClientTransport(new URL(`${demo.url}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${t1.access_token}` } } }));
  ok((await raw.listTools()).tools.length === 11, "an issued token opens the connector (11 tools)");
  await raw.close();
  st = await state();
  ok(st.agents.length === 1 && st.agents[0].name === "Test agent", "the tool lists the connected agent");
  await api(`/api/agents/${st.agents[0].id}/disconnect`, "POST");
  const afterRevoke = await fetch(`${demo.url}/mcp`, { method: "POST", headers: { "content-type": "application/json", Authorization: `Bearer ${t1.access_token}` }, body: "{}" });
  ok(afterRevoke.status === 401, "disconnecting from the tool revokes the token immediately");

  /* ---------- STEP 1: Muse, not connected, runs out ---------- */
  let m = await chat("What's on my calendar this week?");
  ok(m.steps.length === 0 && /titles and times/.test(m.text) && /Partner review/.test(m.text) && !/Algorithms lecture/.test(m.text), "unconnected Muse lists titles and times from its own calendar only (no School calendar), with no tool calls");
  m = await chat("When is Jake free on Thursday?");
  ok(/can't see when Jake is free/.test(m.text) && m.steps.length === 0, "unconnected Muse can't see Jake's availability");
  m = await chat("Tell me about my Partner review");
  ok(/everything the calendar entry gives me/.test(m.text) && !/revised budget/.test(m.text), "unconnected Muse has no notes or context for a meeting");
  m = await chat("Who are the important people in my schedule?");
  ok(/don't have anything saved/.test(m.text), "unconnected Muse knows nothing about who matters");
  m = await chat("Set up 45 minutes with Jake this week");
  ok(/I'd be guessing/.test(m.text) && m.actions && m.actions.length > 0, "unconnected Muse admits it would be guessing at a meeting time");
  m = await chat("Pull up the calendar assistant dashboard");
  ok(m.signin === true && !m.openDashboard, "unconnected Muse can't open the tool and asks to sign in");
  m = await chat("Can you connect to the Calendar Agent tool?");
  ok(/^Yes\./.test(m.text) && m.signin === true && /never see your password/.test(m.text), "asked to connect, Muse says yes and asks you to sign in on the tool's own page");
  const msgs = (await api("/api/muse/messages")).messages.filter((x) => x.role === "muse");
  ok(msgs.every((x) => /Simulated/.test(x.note || "") || x.signin), "every pre-connection reply is labeled as simulated");

  /* ---------- STEP 2: sign in, connect ---------- */
  const bad = await api("/api/muse/connect", "POST", { code: "not-a-real-code" });
  ok(bad.http === 400 && bad.session.connected === false && /didn't go through/.test(bad.message.text), "a bad code does not connect Muse");
  const conn = await signIn();
  ok(conn.http === 200 && conn.session.connected && conn.session.scopes.length === 4 && /You're signed in/.test(conn.message.text), "after sign-in Muse is connected with the 4 scopes you allowed");
  st = await state();
  ok(st.agents.length === 1 && st.agents[0].name === "Muse (simulated)", "the tool now shows Muse as a connected agent");
  m = await chat("Pull up the calendar assistant dashboard");
  ok(m.openDashboard && m.openDashboard.url.endsWith("/dashboard.html") && m.steps.map((s) => s.tool).join() === "open_dashboard", "asked to open the tool, Muse calls the connector's open_dashboard and gets the dashboard address");
  m = await chat("Open the dashboard so I can approve it");
  ok(m.openDashboard && m.openDashboard.url.endsWith("#proposals"), "it can open the tool at a specific part (proposals)");

  /* ---------- in the tool: rules in plain English, read by Ollama ---------- */
  let tai = await api("/api/tool-ai");
  ok(tai.ollama.available && tai.ollama.model === "llama3.1:latest", "the tool finds Ollama and picks a chat model (skips the embedding model)");
  const jakeText = "Jake is a partner, anything with him is high priority";
  let r = await api("/api/rules/interpret", "POST", { text: jakeText });
  ok(r.http === 201 && r.interpreter.kind === "ollama" && r.interpreter.model === "llama3.1:latest", "a rule is read by Ollama and the answer says so");
  const sent = fake.requests[fake.requests.length - 1];
  ok(sent.model === "llama3.1:latest" && sent.temperature === 0 && sent.response_format.type === "json_object" && sent.messages[0].role === "system" && sent.messages[1].content === jakeText, "the request to Ollama has the model, temperature 0, JSON mode, a system prompt, and the user's exact words");
  ok(r.fact.type === "person" && r.fact.name === "Jake" && r.fact.source_text === jakeText && !("rule" in r.fact), "the structured rule keeps the user's own words and drops the model's empty fields");
  ok(r.re_rated === 22, "saving a rule re-rates the whole week");
  st = await state();
  ok(st.analysis.e6.priority === "high" && st.analysis.e14.priority === "high" && /partner/.test(st.analysis.e6.reason), "Jake's meetings are now rated high priority, and the reason cites the rule");
  ok(st.facts[0].interpreted_by === "ollama:llama3.1:latest", "the rule records which AI interpreted it");

  fake.mode = "garbage";
  r = await api("/api/rules/interpret", "POST", { text: "Josh is a team member who is my friend, anything with him can be rescheduled" });
  ok(r.http === 201 && r.interpreter.kind === "fixtures" && /Ollama \(llama3\.1:latest\) couldn't do it/.test(r.interpreter.note), "if Ollama answers with garbage, the tool falls back to fixtures and says why");
  st = await state();
  ok(st.analysis.e3.flexibility === "high" && st.analysis.e5.flexibility === "high", "Josh's meetings are now rated movable");

  fake.mode = "invalid";
  r = await api("/api/rules/interpret", "POST", { text: "When you see a flight, add an hour buffer warning period" });
  ok(r.http === 201 && r.interpreter.kind === "fixtures" && /didn't fit the rule format/.test(r.interpreter.note), "an Ollama answer that breaks the rule format (a 99999-minute buffer) is rejected, not saved");
  st = await state();
  ok(st.facts.length === 3 && st.zones.length === 1 && st.facts.find((f) => f.type === "buffer_rule").buffer_before_min === 60, "the saved buffer rule comes from the fixtures: 60 minutes, and a Wednesday buffer zone appears");
  fake.mode = "good";
  ok((await api("/api/rules/interpret", "POST", { text: "hi" })).http === 400, "a too-short rule is rejected (400)");

  const off = apiOn(offline);
  ok((await off("/api/tool-ai")).ollama.available === false, "with no Ollama running the tool says so");
  r = await off("/api/rules/interpret", "POST", { text: jakeText });
  ok(r.http === 201 && r.interpreter.kind === "fixtures" && /isn't available/.test(r.interpreter.note), "with no Ollama, a known rule still works through the fixtures, and says so");
  r = await off("/api/rules/interpret", "POST", { text: "my cat is named Pixel" });
  ok(r.http === 422 && r.error === "not_understood", "with no Ollama, an unrecognized rule is declined clearly (422), not guessed at");
  r = await off("/api/rules/interpret", "POST", { text: "Add a 2 hour buffer around flights" });
  ok(r.http === 201 && r.fact.buffer_before_min === 120 && r.fact.buffer_after_min === 120, "the fixtures read the number from the sentence: 2 hours is saved as 120 minutes, not the canned 60");
  r = await off("/api/rules/interpret", "POST", { text: "Add a half an hour buffer around client meetings" });
  ok(r.http === 201 && r.fact.buffer_before_min === 30 && r.fact.trigger.event_type === "client_meeting", "\"half an hour\" is read as 30 minutes, for client meetings");
  r = await off("/api/rules/interpret", "POST", { text: "Jake is not a partner" });
  ok(r.http === 422, "a negated sentence is declined instead of being answered with the opposite rule");
  r = await off("/api/rules/interpret", "POST", { text: "When you see a flight, add an hour buffer warning period" });
  ok(r.http === 201 && r.fact.buffer_before_min === 60 && /Flights get a 1-hour buffer/.test(r.fact.summary), "the canonical flight sentence still gets its hand-written rule");

  /* ---------- STEP 3: close the tool, back in Muse: it has the context ---------- */
  m = await chat("What rules have I set in Calendar Agent?");
  ok(/Jake is a partner/.test(m.text) && /Josh/.test(m.text) && /Flights get a 1-hour buffer/i.test(m.text) && m.steps.map((s) => s.tool).join() === "get_taught_facts", "back in Muse: it reads back the rules you just set in the tool");
  m = await chat("What do you know about Jake?");
  ok(/Jake is a partner/.test(m.text) && /Partner review/.test(m.text) && /Weekly check-in/.test(m.text), "Muse knows Jake's rule and his meetings this week");
  m = await chat("When is Jake free on Thursday?");
  ok(/free/.test(m.text) && m.steps[0].tool === "get_teammate_availability" && !/can't see/.test(m.text), "the same availability question that failed in step 1 now gets an answer");
  m = await chat("Tell me about my Partner review");
  ok(/Context you added/.test(m.text) && /revised budget/.test(m.text) && /high priority/.test(m.text), "the same meeting question now returns your notes and its rating");
  m = await chat("Jake is a partner and a friend");
  ok(/live in Calendar Agent/.test(m.text), "if you try to teach Muse a rule in chat, it points you to the tool where rules live");

  m = await chat("Set up 45 minutes with Jake this week");
  const opts = m.options;
  ok(opts && opts.length === 3 && opts.some((o) => o.tags.some((t) => /^moves /.test(t))), "Muse offers three verified options, one of which moves a flexible meeting");
  st = await state();
  const clash = opts.filter((o) => {
    const s = slotOf(o.when);
    const slot = { day: s.day, start: s.start, end: s.start + 45 };
    const moved = (o.tags.find((t) => /^moves /.test(t)) || "").replace("moves ", "");
    return st.events.some((e) => e.title !== moved && overlaps(e, slot)) || st.otherBusy.Jake.some((b) => overlaps(b, slot));
  });
  ok(clash.length === 0, "no option overlaps any of the user's three calendars or Jake's busy time");
  ok(opts.some((o) => /You told Calendar Agent Josh's meetings can move/.test(o.reasoning)), "the explanation cites the rule you set in the tool");
  const before = JSON.stringify((await state()).events);
  const moverIdx = opts.findIndex((o) => o.tags.some((t) => /^moves /.test(t))) + 1;
  m = await chat(`Go with option ${moverIdx}`);
  ok(m.card && m.card.type === "proposal" && m.steps.map((s) => s.tool).join() === "check_proposed_time,propose_meeting", "choosing an option proposes it");
  st = await state();
  ok(JSON.stringify(st.events) === before && st.proposals[0].status === "pending_approval", "nothing is booked until you approve");
  const pid = st.proposals[0].id;
  ok((await api(`/api/proposals/${pid}/approve`, "POST")).status === "approved", "you approve it in the tool");
  st = await state();
  ok(st.events.length === 23 && st.events.some((e) => e.title === "Meeting with Jake"), "the calendar now has the meeting");
  const last = (await api("/api/muse/messages")).messages.slice(-1)[0];
  ok(last.auto && /You approved it/.test(last.text) && last.steps[0].tool === "get_proposal_status", "Muse checks back by itself after you approve (scripted)");
  m = await chat("Add a 45 minute meeting with Jake on Tuesday at 11:30");
  ok(/Algorithms lecture/.test(m.text) && !m.card, "Muse refuses Tuesday 11:30 because the tool sees the School lecture");
  m = await chat("Priya invited me to a Roadmap sync on Wednesday 2:00 to 3:00pm. Should I accept?");
  ok(/buffer/i.test(m.text) && /another time/i.test(m.text), "an invite inside the flight buffer is flagged against your rule");
  m = await chat("Any conflicts this week?");
  ok(/Coffee catch-up with Josh overlaps Partner review/.test(m.text) && /Dentist appointment/.test(m.text), "Muse lists conflicts across all three calendars");
  m = await chat("asdf qwerty");
  ok(/I'm connected to Calendar Agent/.test(m.text), "unrecognized input gets the help text");

  /* ---------- disconnecting from the tool's side ---------- */
  st = await state();
  await api(`/api/agents/${st.agents[0].id}/disconnect`, "POST");
  const sess = (await api("/api/muse/messages")).session;
  ok(sess.connected === false, "when you disconnect Muse in the tool, Muse is disconnected too");
  m = await chat("When is Jake free on Thursday?");
  ok(/can't see when Jake is free/.test(m.text), "after disconnecting, Muse is back to not knowing");
  await signIn();
  await api("/api/muse/disconnect", "POST");
  st = await state();
  ok(st.agents.length === 0, "disconnecting from Muse's side revokes the token at the tool");

  /* ---------- reset ---------- */
  await signIn();
  await api("/api/reset", "POST");
  st = await state();
  const after = await api("/api/muse/messages");
  ok(st.events.length === 22 && st.facts.length === 0 && st.proposals.length === 0 && st.agents.length === 0 && after.messages.length === 0 && after.session.connected === false, "reset restores the world: no rules, no proposals, no agents, an empty chat");
  ok(Object.keys(st.analysis).length === 22, "...and the tool re-rates the week");

  /* ---------- separation of modules ---------- */
  const museBad = crossImports("muse", ["dashboard", "connector", "src", "demo", "responses"]);
  ok(museBad.length === 0, `the Muse module imports nothing outside itself${museBad.length ? ": " + museBad.join(", ") : ""}`);
  const dashBad = crossImports("dashboard", ["muse"]);
  ok(dashBad.length === 0, `the dashboard module never imports Muse${dashBad.length ? ": " + dashBad.join(", ") : ""}`);
  const connBad = crossImports("connector", ["muse", "dashboard"]);
  ok(connBad.length === 0, `the connector imports neither Muse nor the dashboard${connBad.length ? ": " + connBad.join(", ") : ""}`);

  /* ---------- the pages are served by the same process ---------- */
  if (withUi) {
    const home = await fetch(demo.url + "/", { redirect: "manual" });
    ok(home.status === 302 && home.headers.get("location") === "/muse.html", "/ redirects to the Muse page");
    for (const [page, entry] of [["/muse.html", "/muse/ui/main.jsx"], ["/dashboard.html", "/dashboard/ui/main.jsx"], ["/auth.html", "/dashboard/ui/auth.jsx"]]) {
      const html = await (await fetch(demo.url + page)).text();
      ok(/<div id="root">/.test(html) && html.includes(entry), `${page} is served with its entry ${entry}`);
    }
    for (const entry of ["/muse/ui/main.jsx", "/dashboard/ui/main.jsx", "/dashboard/ui/auth.jsx"]) {
      const js = await (await fetch(demo.url + entry)).text();
      const deps = [...new Set([...js.matchAll(/from "(\/node_modules\/\.vite\/deps\/[^"]+)"/g)].map((x) => x[1]))];
      let good = deps.length >= 2;
      for (const d of deps) {
        const dr = await fetch(demo.url + d);
        good = good && dr.status === 200 && /export/.test(await dr.text());
      }
      ok(good, `${entry} compiles and its pre-bundled dependencies (react, react-dom) load as ES modules`);
    }
    for (const mod of ["/muse/ui/MuseApp.jsx", "/dashboard/ui/DashboardApp.jsx", "/dashboard/ui/Dashboard.jsx", "/src/components/CalendarView.jsx"]) {
      ok((await fetch(demo.url + mod)).status === 200, `Vite compiles ${mod}`);
    }
  }
} catch (e) {
  console.error(e);
  failed++;
} finally {
  await demo.close();
  await offline.close();
  fake.server.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nall demo checks passed");
process.exit(failed ? 1 : 0);
