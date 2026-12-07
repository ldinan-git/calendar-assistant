// Test suite for the connector, run through a real MCP client over real HTTP.
//   npm run check:connector
import { readFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const run = promisify(execFile); // async on purpose: a blocking call would freeze the in-process server
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { startServer } from "./server.js";

const load = (f) => JSON.parse(readFileSync(new URL(`../responses/${f}`, import.meta.url), "utf8"));
let failed = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`);
  if (!cond) failed++;
};

const srv = await startServer({ port: 0, apiKey: "test-key" });
const mkClient = async (key = "test-key") => {
  const c = new Client({ name: "check", version: "1.0.0" });
  await c.connect(new StreamableHTTPClientTransport(new URL(`${srv.url}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
  return c;
};
const client = await mkClient();
const call = async (name, args = {}) => {
  try {
    const r = await client.callTool({ name, arguments: args });
    const text = r.content?.[0]?.text ?? "";
    let body;
    try { body = JSON.parse(text); } catch { body = { raw: text }; }
    return { isError: !!r.isError, ...body };
  } catch (e) {
    return { isError: true, thrown: String(e.message || e) };
  }
};
const post = (path) => fetch(`${srv.url}${path}`, { method: "POST", headers: { Accept: "application/json" } });

try {
  /* transport + auth */
  ok((await (await fetch(`${srv.url}/health`)).json()).ok === true, "/health answers without a key");
  const noKey = await fetch(`${srv.url}/mcp`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  ok(noKey.status === 401 && /Bearer/.test(noKey.headers.get("www-authenticate") || ""), "/mcp without a key: 401 with WWW-Authenticate");
  const badKey = await fetch(`${srv.url}/mcp`, { method: "POST", headers: { "content-type": "application/json", Authorization: "Bearer nope" }, body: "{}" });
  ok(badKey.status === 401, "/mcp with a wrong key: 401");
  ok((await fetch(`${srv.url}/audit`)).status === 401, "/audit requires the key");

  /* tool surface */
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name);
  ok(tools.length === 11, `11 tools listed (${names.join(", ")})`);
  ok(tools.every((t) => t.description && t.description.length > 80), "every tool has a real description (Muse chooses tools from descriptions)");
  ok(tools.every((t) => t.annotations && typeof t.annotations.readOnlyHint === "boolean"), "every tool declares readOnlyHint");
  ok(!names.some((n) => /^(create|move|delete|approve|commit|book)/.test(n)), "no tool can change the calendar directly or approve proposals");
  ok(tools.find((t) => t.name === "propose_meeting").description.includes("DOES NOT CHANGE THE CALENDAR"), "propose_meeting says it does not change the calendar");

  /* read tools */
  const week = await call("get_week");
  ok(week.events.length === 14, "get_week returns the 14 events");
  ok(week.issues.some((i) => i.kind === "conflict") && week.issues.some((i) => i.kind === "b2b"), "get_week reports the overlap and back-to-back found by code");
  const jake = await call("get_teammate_availability", { teammates: ["Jake"], days: [0] });
  ok(JSON.stringify(jake).indexOf('"title"') === -1, "teammate availability contains no event titles");
  ok(jake.availability.Jake.Mon.busy.some((b) => b.start === "10:00" && b.end === "12:00"), "Jake's Monday busy block is 10:00 to 12:00");

  /* validation */
  const bad = await call("teach_fact", { fact: { type: "buffer_rule", summary: "x y z", source_text: "x", buffer_before_min: 9999 } });
  ok(bad.isError, "teach_fact rejects a 9999-minute buffer");
  const badTime = await call("check_proposed_time", { day: 0, start_time: "25:99", duration_min: 30 });
  ok(badTime.isError, "check_proposed_time rejects start_time 25:99");

  /* teach + rate */
  const facts = ["extract/jake_partner.json", "extract/josh_flexible.json", "extract/flight_buffer.json"].map((f) => load(f).facts[0]);
  for (const f of facts) await call("teach_fact", { fact: f });
  ok((await call("get_taught_facts")).count === 3, "three facts taught and stored");
  const fixture = load("analyze/jake_josh.json");
  const ratings = Object.entries(fixture).map(([event_id, r]) => ({ event_id, ...r }));
  ratings.push({ event_id: "zzz", priority: "low", flexibility: "low", type: "other", reason: "bogus id" });
  const rated = await call("rate_events", { ratings });
  ok(rated.saved === 14 && rated.unknown_event_ids.join() === "zzz", "rate_events saves 14 and reports the unknown id");

  /* buffer rule + bump */
  const chk = await call("check_proposed_time", { day: 2, start_time: "14:00", duration_min: 60, attendees: ["Priya"] });
  ok(chk.verdict === "clear_with_warnings" && chk.issues.some((i) => i.kind === "buffer_zone") && chk.issues.some((i) => i.kind === "back_to_back"), "Wed 14:00 flags the flight buffer and back-to-back");
  const slots = await call("find_meeting_slots", { attendees: ["Jake"], duration_min: 45 });
  const bump = slots.candidates.find((c) => c.moves.length);
  ok(bump && bump.moves[0].title === "1:1 with Josh" && bump.moves[0].moves_to.start === "10:30", "find_meeting_slots offers moving Josh's 1:1 to Mon 10:30");
  ok(!slots.candidates.some((c) => c.day === 2 && c.start >= "14:00"), "no candidate inside the Wednesday flight buffer");
  ok(slots.candidates.every((c) => c.free_minutes_before !== undefined), "candidates carry gap data for the agent's judgment");

  /* proposals refuse bad input */
  const busy = await call("propose_meeting", { title: "x", attendees: ["Jake"], day: 0, start_time: "10:00", duration_min: 30, rationale: "test" });
  ok(busy.isError && busy.error === "teammate_busy" && busy.hint, "propose refuses a time when Jake is busy, with a hint");
  const overlap = await call("propose_meeting", { title: "x", attendees: ["Jake"], day: 2, start_time: "11:00", duration_min: 30, rationale: "test" });
  ok(overlap.isError && overlap.error === "overlap", "propose refuses overlap with the Northwind client call");
  const noMove = await call("propose_meeting", { title: "x", attendees: ["Jake"], day: 2, start_time: "11:00", duration_min: 30, move_event_id: "e8", rationale: "test" });
  ok(noMove.isError && noMove.error === "not_movable", "propose refuses to move a client call (not rated flexible)");
  const flightMove = await call("propose_meeting", { title: "x", attendees: [], day: 2, start_time: "15:00", duration_min: 30, move_event_id: "e9", rationale: "test" });
  ok(flightMove.isError && flightMove.error === "not_movable", "propose refuses to move a flight");

  /* proposal then approval, out of band */
  const before = JSON.stringify((await call("get_week")).events);
  const prop = await call("propose_meeting", {
    title: "Meeting with Jake", attendees: ["Jake"], day: 0, start_time: "14:00", duration_min: 45, move_event_id: "e3",
    rationale: "Jake is a partner and Josh's meetings can move.",
  });
  ok(!prop.isError && prop.calendar_changed === false && prop.status === "pending_approval", "propose_meeting returns a pending proposal");
  ok(/\/approvals\/[a-z0-9]{8,}$/.test(prop.approval_url), "proposal includes an approval_url");
  ok(prop.will_move.to.start === "10:30", "proposal states exactly what will move and where");
  ok(JSON.stringify((await call("get_week")).events) === before, "calendar is unchanged after proposing");
  ok((await call("get_proposal_status", { proposal_id: prop.proposal_id })).status === "pending_approval", "status is pending_approval");
  const page = await (await fetch(prop.approval_url)).text();
  ok(page.includes("Meeting with Jake") && page.includes("1:1 with Josh"), "approval page shows the meeting and the move");

  const approve = await post(`/approvals/${prop.proposal_id}/approve`);
  ok(approve.status === 200 && (await approve.json()).status === "approved", "user approval over HTTP succeeds");
  const after = await call("get_week");
  const josh = after.events.find((e) => e.id === "e3");
  ok(josh.start === "10:30" && josh.day_name === "Mon", "Josh's 1:1 moved to Mon 10:30");
  ok(after.events.some((e) => e.title === "Meeting with Jake" && e.start === "14:00"), "the new meeting is on the calendar");
  ok((await call("get_proposal_status", { proposal_id: prop.proposal_id })).calendar_changed === true, "status reports approved and calendar_changed");
  ok((await post(`/approvals/${prop.proposal_id}/approve`)).status === 409, "approving twice is refused (409)");

  /* reject + stale */
  const p2 = await call("propose_meeting", { title: "Reject me", attendees: [], day: 4, start_time: "16:00", duration_min: 30, rationale: "t" });
  const wk = JSON.stringify((await call("get_week")).events);
  ok((await (await post(`/approvals/${p2.proposal_id}/reject`)).json()).status === "rejected" && JSON.stringify((await call("get_week")).events) === wk, "rejecting leaves the calendar unchanged");
  const pa = await call("propose_meeting", { title: "A", attendees: [], day: 4, start_time: "16:00", duration_min: 30, rationale: "t" });
  const pb = await call("propose_meeting", { title: "B", attendees: [], day: 4, start_time: "16:00", duration_min: 30, rationale: "t" });
  await post(`/approvals/${pa.proposal_id}/approve`);
  const stale = await post(`/approvals/${pb.proposal_id}/approve`);
  ok(stale.status === 409 && (await stale.json()).error === "stale", "a proposal made stale by another approval is refused, not double-booked");

  /* audit */
  const audit = await (await fetch(`${srv.url}/audit`, { headers: { Authorization: "Bearer test-key" } })).json();
  ok(audit.entries.some((e) => e.tool === "propose_meeting" && e.is_error) && audit.entries.some((e) => e.tool === "approval:approved"), "audit log records tool calls, errors, and human approvals");

  /* open_dashboard: refuses cleanly when there is no dashboard, and works when the host provides one */
  const noDash = await call("open_dashboard", {});
  ok(noDash.isError && noDash.error === "no_dashboard" && noDash.hint, "open_dashboard says so (with a hint) when this deployment has no dashboard");
  const withDash = await startServer({ port: 0, apiKey: "k2", dashboardPath: "/dashboard.html" });
  const c2 = new Client({ name: "check2", version: "1.0.0" });
  await c2.connect(new StreamableHTTPClientTransport(new URL(`${withDash.url}/mcp`), { requestInit: { headers: { Authorization: "Bearer k2" } } }));
  const od = JSON.parse((await c2.callTool({ name: "open_dashboard", arguments: { view: "proposals" } })).content[0].text);
  ok(od.opened === true && od.url === `${withDash.url}/dashboard.html#proposals`, "open_dashboard returns the dashboard URL for the requested view");
  ok(JSON.parse((await c2.callTool({ name: "open_dashboard", arguments: {} })).content[0].text).url === `${withDash.url}/dashboard.html`, "default view is the calendar (no hash)");
  await c2.close();
  await withDash.close();

  /* tokens issued by a sign-in service are accepted; others are not */
  const tokenSrv = await startServer({ port: 0, apiKey: "static", acceptToken: (t) => t === "issued-token" });
  const okTok = await fetch(`${tokenSrv.url}/audit`, { headers: { Authorization: "Bearer issued-token" } });
  const badTok = await fetch(`${tokenSrv.url}/audit`, { headers: { Authorization: "Bearer revoked-token" } });
  ok(okTok.status === 200 && badTok.status === 401, "an issued token is accepted and an unknown or revoked one is refused");
  await tokenSrv.close();

  /* the reachability sample works against a live server */
  const { stdout: out } = await run("node", ["connector/samples/reachability-check.mjs", `${srv.url}/mcp`, "test-key"]);
  ok(/OK: connected, 11 tools/.test(out), "samples/reachability-check.mjs connects and lists 11 tools");
  await client.close();
} catch (e) {
  console.error(e);
  failed++;
} finally {
  await srv.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nall connector checks passed");
process.exit(failed ? 1 : 0);
