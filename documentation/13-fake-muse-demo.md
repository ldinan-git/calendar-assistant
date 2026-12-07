# The demo: a personal agent connects to calendar-agent

One command opens a chat that resembles a personal AI agent (Muse). It starts chat-only. You ask it to connect to the calendar-agent tool, sign in, and have it pop the tool open. In the tool you set rules in plain English. Close the tool, and Muse now knows things it couldn't a minute ago.

The point of the demo is **the integration**: a personal agent that is good at conversation and general context, plugged into a tool that is good at calendar facts and rules, with you in control of the connection.

```powershell
npm install
npm run demo          # opens http://localhost:8788
```

For anyone else, `run-demo.ps1` does the same with dependency checks and plain-English errors, and `README-DEMO.md` is the step-by-step guide.

Optional, for real rule-reading in the tool: install Ollama and `ollama pull llama3.1` (see below). Without it, everything still works through hardcoded fixtures.

## The story, in three steps (also shown as the "Demo script" panel next to the chat)

### 1. See where Muse runs out
Muse is not connected to anything. Ask it:
- "What's on my calendar this week?" It lists titles and times from its own calendar, and says that's all it has.
- "When is Jake free on Thursday?" It can't see Jake's calendar.
- "Tell me about my Partner review." No agenda, notes, or context.
- "Who are the important people in my schedule?" It has nothing saved.
- "Can you connect to the Calendar Agent tool?" **Yes**, and it asks you to sign in.

These replies are **simulated to illustrate the gap**. Each carries a note saying so. They are not measurements of the real Muse.

### 2. Sign in, open the tool, set rules
- **Sign in to Calendar Agent** opens the tool's *own* sign-in page in a pop-up. You type the password there (the demo account is prefilled), and see what you're allowing. Muse only ever receives a one-time code. Allow it, and Muse says what it can now do.
- "Pull up the calendar assistant dashboard." Muse calls the connector's `open_dashboard` tool and the tool pops up over the chat.
- In the tool, **Tell calendar-agent a rule**: type, or click, sentences like *Jake is a partner, anything with him is high priority*. The tool's own AI reads the sentence and saves a structured rule, then re-rates your week. The tool shows **which AI read it**: Ollama (with the model name) or the built-in fixtures.
- The tool's **Connected agents** panel shows Muse and exactly what it may do. You can disconnect it there.
- Close the dashboard.

### 3. Back in Muse, with context
Same questions as step 1, different answers:
- "What rules have I set in Calendar Agent?" Reads them back.
- "What do you know about Jake?" The rule, plus his meetings this week and their ratings.
- "When is Jake free on Thursday?" Now answered.
- "Tell me about my Partner review." Your notes, its rating, and why.
- "Set up 45 minutes with Jake this week." Three options, each verified free across all three calendars. One works by moving a flexible meeting, and the explanation cites the rule you set in the tool.
- Choose an option. Nothing is booked. Say "open the dashboard so I can approve it", approve there, and Muse checks back on its own.

## Three separate pieces

```
 Muse (muse/)                 connector (connector/)              calendar-agent tool (dashboard/)
 ─────────────                ──────────────────────              ────────────────────────────────
 chat page + scripted         MCP server over HTTP, 11 tools,     dashboard page, sign-in page,
 replies; connects ONLY       bearer-token auth, shared           the tool's own AI (Ollama or
 over HTTP; imports nothing   calendar store                      fixtures), event/rule/proposal API
 from the other two
        │                            ▲                                      ▲
        │  1. sign in (code → token) │                                      │
        └────────────────────────────┼──────────── /oauth/* ────────────────┤
        │  2. MCP calls with token   │                                      │
        └──────────── /mcp ──────────┘                                      │
                                  demo/server.js wires all three, on one port ─┘
```

- **Muse never imports the tool, and the tool never imports Muse.** A test fails if either happens (it was checked by planting a bad import).
- The only file that knows about all three is `demo/server.js`.
- **Two doors into the calendar.** The dashboard (a person clicking) can edit events and approve proposals. The agent's door, `/mcp`, can read, and propose, but can't change the calendar or approve anything.

## The tool's own AI (Ollama)

The rule box in the tool is the midpoint's "teach it" feature. It now tries a local model first:

1. **Detect.** `GET <OLLAMA_URL>/api/tags` (default `http://localhost:11434`, 0.8 second timeout). It picks a chat model: `OLLAMA_MODEL` if set, else the first installed match from `llama3.1, llama3.2, qwen3, qwen2.5, gpt-oss, gemma, mistral, phi`, skipping embedding models.
2. **Ask.** `POST /v1/chat/completions` (Ollama's OpenAI-compatible endpoint) with a system prompt that includes three worked examples, temperature 0, and JSON mode.
3. **Validate.** The answer is cleaned (empty fields dropped, numbers coerced, enums lowercased), the user's exact words are put back in `source_text`, and it must pass the same schema the connector enforces. A buffer of 99,999 minutes is rejected.
4. **Fall back.** If Ollama isn't running, or answers badly, the midpoint's fixtures answer instead. The result always says which one was used and why. The fixtures read numbers from the sentence itself ("2 hour buffer" is 120 minutes) and decline sentences with a negation rather than answer with the opposite rule.

Only this one task uses Ollama. Muse's chat is scripted. Re-rating events is also a script (the midpoint's `analyze` step, as keyword rules plus your rules).

**Ollama has never been run against this code.** It was tested against a fake server that mimics Ollama's endpoints and its failure modes (garbage output, schema-breaking output). Check the real thing before presenting: see below.

## Using Ollama (PowerShell)

```powershell
ollama --version                    # is it installed? if not, get it from ollama.com
ollama pull llama3.1                # about 4.9 GB download
ollama list                         # llama3.1 should appear
npm run demo                        # the launcher prints which AI will read rules
```

The launcher prints either `Ollama, model llama3.1:latest` or `built-in fixtures (Ollama not detected: ...)`. The tool also shows the same status above the rule box. To pick a different model: `$env:OLLAMA_MODEL = "qwen2.5"` before `npm run demo`. Ollama has no password and listens on localhost by default, which is what the demo expects.

Small local models can fumble structured output. That is what the validation and fallback are for. Try each of the four example rules once before presenting, and look at the "Read by" line.

## What is real, scripted, simulated

| Real (executed and tested) | Scripted (a stand-in for a model) | Simulated |
|---|---|---|
| The connector: 11 tools, token auth, validation, the approval flow | Everything Muse says | Muse itself |
| The sign-in flow's shape: password on the tool's page, code to Muse, token exchange, revoke | Re-rating events from your rules | The sign-in (one demo account, no PKCE; **not real OAuth**) |
| Muse's connection to the tool over HTTP with a real MCP client | Muse checking back after an approval | The three calendars and Muse's own calendar view |
| Rule saving, validation, and fallback (against a fake Ollama) | | Teammates' availability |

## Not verified

- **Real Ollama.** See above.
- **A browser.** Components were server-rendered with real session data and every page was fetched through Vite, but nobody has clicked through it. The sign-in pop-up (iframe and `postMessage`) and the slide-over dashboard are the parts most worth watching on the first run.
- **Anything about the real Muse.** The "limits" in step 1 illustrate the gap and aren't a measurement. Whether a real Muse follows an instruction to use a connector, signs in this way, or checks back on its own is not known.
- **Pop-up blockers.** The dashboard opens inside the page (a slide-over), not `window.open`, to avoid them. The sign-in uses an in-page dialog for the same reason.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Port 8788 is already in use" | `$env:PORT=8800; npm run demo` |
| The rule box says Ollama isn't running | Start the Ollama app, or run `ollama serve`; the status refreshes every 8 seconds |
| Rules always say "built-in fixtures" though Ollama is running | Read the note under the rule: it says why the model's answer was rejected. Try `$env:OLLAMA_MODEL = "llama3.1"` |
| The sign-in pop-up stays blank | Open `http://localhost:8788/auth.html` directly to check the page loads |
| Muse says it isn't connected anymore | You (or Muse) disconnected it. Click **Sign in** again |
| Anything looks stuck | **Reset demo** (top right of Muse) |

## Files

```
muse/            the simulated Muse module (own README)
dashboard/       the calendar-agent tool: dashboard UI, sign-in page, REST API, the tool's own AI (own README)
connector/       the MCP connector and the shared store
demo/            run.mjs (the one command), server.js (wires the three), check-demo.mjs (80 assertions with --ui)
muse.html, dashboard.html, auth.html    the three pages
```
