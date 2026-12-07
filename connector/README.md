# calendar-agent connector

An MCP server (streamable HTTP) that gives an AI agent such as Meta's Muse eleven calendar tools. The agent does the judgment; this does the facts and time math, and **cannot change the calendar without a human approving in a browser.**

Never connected to a real Muse. Full design, reading notes, and gaps: `documentation/11-muse-connector.md`.

## Run

```bash
npm install
npm run connector                    # http://127.0.0.1:8788/mcp   key: demo-key-change-me
```

| Endpoint | Auth | Purpose |
|---|---|---|
| `POST /mcp` | `Authorization: Bearer <key or issued token>` | MCP over streamable HTTP, stateless. The demo's sign-in issues the tokens |
| `GET /health` | none | liveness |
| `GET /audit` | bearer | last 200 tool calls and approvals |
| `GET /approvals/:id` | link only | human approval page |
| `POST /approvals/:id/approve` or `/reject` | link only | the decision (not an agent tool) |

## Tools

`get_week`, `get_event_details`, `get_teammate_availability`, `open_dashboard`, `get_taught_facts`, `teach_fact`, `rate_events`, `find_meeting_slots`, `check_proposed_time`, `propose_meeting`, `get_proposal_status`.

## Try it

```bash
npm run check:connector          # 40 assertions, real MCP client over real HTTP
npm run simulate:muse            # scripted Muse stand-in, 2 scenarios, writes the transcript
npm run capture:handshake        # real JSON-RPC requests/responses
node connector/samples/reachability-check.mjs http://127.0.0.1:8788/mcp demo-key-change-me
```

## Connect it to Muse (not tested)

`samples/muse-add-connector.md`: hosting requirements, the message to send Muse, troubleshooting, and where sources disagree.

## Directory submission (draft, not submitted)

`submission/`: listing fields, draft data-processing answers, reviewer test script, privacy/terms templates, icon.

## Folder

```
server.js  tools.js  schemas.js  state.js      the connector
check-connector.mjs                            tests
simulate-muse.mjs  capture-handshake.mjs       generate the sample session and wire capture
samples/  submission/
```

Shares `../src/lib/scheduler.js` and `../src/data/mock.js` with the web app, so both surfaces use the same time math and the same mock week.
