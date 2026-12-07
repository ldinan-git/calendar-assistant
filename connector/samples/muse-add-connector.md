# Adding this connector to Muse (sample, not tested against Muse)

**Status:** written from third-party guides and from what Meta's help center is reported to say. I have not run this against a real Muse account (Muse is US and Canada only, per the sources). Where sources disagree, both versions are listed.

## What Muse needs from the server

| Requirement | Why | This connector |
|---|---|---|
| Remote MCP server, **streamable HTTP** | Muse reportedly writes its own MCP client on its cloud VM and connects over HTTP | `POST /mcp`, stateless |
| **Public HTTPS URL** | The VM is in Meta's cloud. `localhost`, private networks, and stdio servers are unreachable | You must host it. See below |
| Auth Muse can use | Static bearer/API key is reported as smoothest. OAuth works but takes more back-and-forth | Static bearer key (`CONNECTOR_API_KEY`). OAuth is not implemented |
| Good tool descriptions | Muse decides when to call a tool from its description | Every tool description says when to use it and what it won't do |
| Structured errors | Lets the agent recover instead of guessing | `{error, message, hint}` on every failure |

## Step 1: host it somewhere public

For the class demo, any of these is enough; I have not tried any of them:
- a small host or container platform that gives you an HTTPS URL, or
- an HTTPS tunnel to your laptop for a live demo.

Run it with:

```bash
CONNECTOR_API_KEY="<long random string>" \
PUBLIC_BASE_URL="https://your-host.example" \
HOST=0.0.0.0 ALLOWED_HOSTS="your-host.example" \
npm run connector
```

- `PUBLIC_BASE_URL` matters: it is the base of the **approval link** the user opens in their browser. If it is wrong, approvals break.
- `ALLOWED_HOSTS` turns on the SDK's host-header check (DNS-rebinding protection) when binding beyond localhost.

## Step 2: check it from outside before touching Muse

```bash
node connector/samples/reachability-check.mjs https://your-host.example/mcp "<your key>"
```

This does what Muse reportedly does (connect with the official SDK, list tools). If it fails from another network, Muse will fail too.

## Step 3: tell Muse about it

### Path A: ask in chat (most sources describe this one)

Send Muse a message like this. The wording follows the shape other guides use; Meta does not publish an exact format, so adjust if Muse asks questions.

```
Create a custom connector for a remote MCP server.

Name: calendar-agent
Transport: Streamable HTTP
URL: https://your-host.example/mcp
Auth: Authorization header with a bearer key. Ask me for the key through your secure credentials prompt, never in this chat.

When it's connected, list the tools, call get_week as a test, and save this as a reusable skill.

Standing instructions for this skill:
- For anything about my schedule, scheduling meetings, moving meetings, invites, or buffers, use the calendar-agent tools instead of other calendar connectors. Only this connector knows my taught rules.
- Before rating events or choosing a time, call get_taught_facts and cite the facts you used.
- Never tell me a meeting is booked until get_proposal_status says "approved". propose_meeting only creates a proposal. Give me the approval link.
```

The standing instructions address a real risk: Muse also has built-in Google Calendar and Outlook connectors and may reach for them instead. Nothing in the sources says how Muse chooses between overlapping connectors, so this is a guess at steering, not a guarantee.

### Path B: Settings, then Connectors, then Add custom connector (**sources disagree**)

Some third-party guides describe a settings flow where you paste the MCP URL and sign in with OAuth. Other sources checked Meta's help center and found no such field, and say the documented route is the chat request above. If your app has the field, it will probably expect OAuth, which this sample does not implement.

## Step 4: expected behavior

Ask: "What's my week look like?" and Muse should call `get_week`. Then run the demo script in `documentation/12-sample-muse-session.md`.

## Troubleshooting (guesses, since this was not run)

| Symptom | Likely cause |
|---|---|
| Muse says it cannot connect | URL not public, not HTTPS, or server is stdio-only. Run the reachability check from another network |
| Connects but tools don't show | Server blocked the `Accept` header or returned non-JSON. Compare against `connector/samples/mcp-handshake.md` |
| Muse uses Google Calendar instead | Add the standing instructions above, or name the connector in your request |
| 401 | Key mismatch. The sample compares the exact bearer string |
| Approval link opens a page that can't be reached | `PUBLIC_BASE_URL` not set to the public address |
| Muse reports the sign-in failed | It expects OAuth. This sample only supports a static key |

## Revoking

Change `CONNECTOR_API_KEY` and restart. Then disconnect it in Muse's connector settings (or ask Muse to remove it).

---

## Other MCP clients, for local testing (also not run by me)

Any MCP client can talk to this server. These are useful before Muse is involved:

```bash
# Official MCP Inspector (npm package; opens a local web UI)
npx @modelcontextprotocol/inspector
#   transport: Streamable HTTP, URL: http://localhost:8788/mcp, header: Authorization: Bearer demo-key-change-me

# Claude Code
claude mcp add --transport http calendar-agent http://localhost:8788/mcp --header "Authorization: Bearer demo-key-change-me"
```

## Muse Code (Meta's terminal coding agent)

Muse Code is reported to support MCP servers directly through a settings file. `muse-code-settings.json` in this folder is a sample. **Sources disagree on the key name** (`mcp_servers` in one, `mcpServers` with a `schema_version` in another), so check Meta's page on extending Muse Code before using it. Muse Code is a coding agent, so it is not the audience for a calendar connector. It is useful as a way to exercise the server with a Meta client.
