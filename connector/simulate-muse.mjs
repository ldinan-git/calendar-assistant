// A SCRIPTED STAND-IN FOR MUSE. It is not Muse and does not call Meta.
//
// It connects to the connector through a real MCP client over real HTTP, exactly as Muse's VM would, and plays two
// scenarios. Everything the "agent" decides comes from the same hardcoded fixtures in /responses that the web app uses,
// so the transcript shows the shape of a real session: which tools get called, in what order, with what arguments,
// and where the human approval sits.
//
// Output:  documentation/12-sample-muse-session.md   (readable transcript, shown in the app's Summary tab)
//          responses/muse/session-demo.json           (full tool inputs and outputs)
//   npm run simulate:muse
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { startServer } from "./server.js";

const root = new URL("../", import.meta.url);
const load = (f) => JSON.parse(readFileSync(new URL(`responses/${f}`, root), "utf8"));
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

const srv = await startServer({ port: 0, apiKey: "demo-session-key" });
const client = new Client({ name: "scripted-muse-standin", version: "0.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(`${srv.url}/mcp`), { requestInit: { headers: { Authorization: "Bearer demo-session-key" } } }));

const log = [];
const say = (who, text) => log.push({ who, text });
const section = (title) => log.push({ section: title });
let calls = 0;
async function tool(name, args = {}) {
  const r = await client.callTool({ name, arguments: args });
  const body = JSON.parse(r.content[0].text);
  calls++;
  log.push({ tool: name, args, result: body, is_error: !!r.isError });
  return body;
}

try {
  /* ---------- scenario 1: teach it, then schedule with a bump ---------- */
  section("Scenario 1: teach the assistant, then schedule 45 minutes with Jake");
  const tools = await client.listTools();
  say("note", `Muse connects, lists ${tools.tools.length} tools, and reads their descriptions to decide when to use them: ${tools.tools.map((t) => t.name).join(", ")}.`);

  for (const [sentence, file] of [
    ["Jake is a partner, anything with him is high priority", "extract/jake_partner.json"],
    ["Josh is a team member who is my friend, anything with him can be rescheduled", "extract/josh_flexible.json"],
    ["When you see a flight, add an hour buffer warning period", "extract/flight_buffer.json"],
  ]) {
    say("user", sentence);
    const fx = load(file);
    say("muse", `${fx.confirmation} (Muse structures the sentence itself; the connector only validates and stores it.)`);
    await tool("teach_fact", { fact: fx.facts[0] });
  }

  say("muse", "Let me re-rate your week with those rules.");
  const week = await tool("get_week");
  const fixture = load("analyze/jake_josh.json");
  await tool("rate_events", { ratings: week.events.map((e) => ({ event_id: e.id, ...fixture[e.id] })) });

  say("user", "Set up 45 minutes with Jake this week");
  const parsed = load("parse/jake_45.json");
  await tool("get_taught_facts");
  const found = await tool("find_meeting_slots", { attendees: parsed.attendees, duration_min: parsed.duration_min, days: parsed.days });
  const ranked = load("rank/jake45_full.json").options.map((o) => ({ ...o, cand: found.candidates.find((c) => c.day === o.slot.day && c.start === hhmm(o.slot.start)) })).filter((o) => o.cand);
  say("muse", "Here are three options, best first:\n" + ranked.map((o, i) => `${i + 1}. **${o.cand.when}**: ${o.headline}. ${o.reasoning}`).join("\n"));

  say("user", "Go with the third one");
  const pick = ranked[2];
  const verdict = await tool("check_proposed_time", { day: pick.cand.day, start_time: pick.cand.start, duration_min: 45, attendees: ["Jake"] });
  say("muse", `The check says "${verdict.verdict}": the only clash is a meeting I'm allowed to move. I'll propose it with the move included.`);
  const prop = await tool("propose_meeting", {
    title: "Meeting with Jake",
    attendees: ["Jake"],
    day: pick.cand.day,
    start_time: pick.cand.start,
    duration_min: 45,
    move_event_id: pick.cand.moves[0].event_id,
    rationale: pick.reasoning,
  });
  say("muse", `${prop.say_to_user}\n\nApproval link: ${prop.approval_url}`);
  say("note", "The agent has no tool that can approve. The user opens the link in a browser and decides.");
  say("user", "(opens the link and clicks Approve)");
  const approve = await fetch(prop.approval_url.replace(/\/approvals\//, "/approvals/") + "/approve", { method: "POST", headers: { Accept: "application/json" } });
  log.push({ http: `POST ${new URL(prop.approval_url).pathname}/approve`, status: approve.status, result: await approve.json() });
  const status = await tool("get_proposal_status", { proposal_id: prop.proposal_id });
  say("muse", `Approved. ${pick.cand.moves[0].title} moved to ${pick.cand.moves[0].moves_to.when}, and your meeting with Jake is on ${pick.cand.when}. (Only said once get_proposal_status returned "${status.status}".)`);

  // The new meeting has no rating yet. get_week says so, and a real agent would rate it before moving on.
  const wk2 = await tool("get_week");
  for (const id of wk2.unrated_event_ids) {
    await tool("rate_events", { ratings: [{ event_id: id, priority: "high", flexibility: "low", type: "one_on_one", reason: "Jake is a partner" }] });
  }
  say("muse", "I also rated the new meeting (high priority, not movable) so it's treated correctly from now on.");

  /* ---------- scenario 2: incoming invite lands in the flight buffer ---------- */
  section("Scenario 2: an invite arrives inside the flight buffer");
  say("user", "Priya invited me to a Roadmap sync on Wednesday 2:00 to 3:00pm. Should I accept?");
  const chk = await tool("check_proposed_time", { day: 2, start_time: "14:00", duration_min: 60, attendees: ["Priya"] });
  say("muse", load("advice/roadmap_sync_flight.json").advice);
  say("user", "Find another time");
  const alt = await tool("find_meeting_slots", { attendees: ["Priya"], duration_min: 60 });
  const altRanked = load("rank/roadmap_sync.json").options.map((o) => ({ ...o, cand: alt.candidates.find((c) => c.day === o.slot.day && c.start === hhmm(o.slot.start)) })).filter((o) => o.cand);
  say("muse", "Three verified options:\n" + altRanked.map((o, i) => `${i + 1}. **${o.cand.when}**: ${o.headline}. ${o.reasoning}`).join("\n"));
  say("note", `Session used ${calls} tool calls. Calendar changes made by the agent: 0. Calendar changes made through the user's one approval: 2 (one meeting added, one moved).`);

  /* ---------- write outputs ---------- */
  const trunc = (o) => {
    const s = JSON.stringify(o, null, 2);
    const lines = s.split("\n");
    return lines.length > 28 ? lines.slice(0, 28).join("\n") + `\n  ... (${lines.length - 28} more lines, full result in responses/muse/session-demo.json)` : s;
  };
  let md = `# Sample Muse session (scripted stand-in)\n\n> **This is not a real Muse session.** It is generated by \`connector/simulate-muse.mjs\`, a scripted stand-in that connects to the connector through a real MCP client over HTTP. The "Muse" lines and decisions come from the same hardcoded fixtures in \`/responses\` that the web app uses. The tool calls, tool results, validation, and approval step are real: they were executed against the running connector. Regenerate with \`npm run simulate:muse\`.\n\n`;
  for (const e of log) {
    if (e.section) md += `\n## ${e.section}\n\n`;
    else if (e.who === "user") md += `**User:** ${e.text}\n\n`;
    else if (e.who === "muse") md += `**Muse (scripted):** ${e.text}\n\n`;
    else if (e.who === "note") md += `> ${e.text}\n\n`;
    else if (e.tool) md += `\`\`\`\n→ ${e.tool}(${JSON.stringify(e.args)})${e.is_error ? "   [ERROR]" : ""}\n← ${trunc(e.result)}\n\`\`\`\n\n`;
    else if (e.http) md += `\`\`\`\n(browser, not an agent tool) ${e.http}  →  ${e.status} ${JSON.stringify(e.result)}\n\`\`\`\n\n`;
  }
  writeFileSync(new URL("documentation/12-sample-muse-session.md", root), md);
  mkdirSync(new URL("responses/muse/", root), { recursive: true });
  writeFileSync(new URL("responses/muse/session-demo.json", root), JSON.stringify({ generated_by: "connector/simulate-muse.mjs", note: "scripted stand-in, not a real Muse session", log }, null, 2) + "\n");
  console.log(`wrote documentation/12-sample-muse-session.md and responses/muse/session-demo.json (${calls} tool calls)`);
} finally {
  await client.close();
  await srv.close();
}
