# Notes on working with the AI

Honest log of where the AI helped, where it needed correcting, and what is unverified. This is for the "documenting the process" goal, and for future me.

## Where it helped

- **Fast feasibility answers.** Which APIs expose free/busy (Google, Microsoft Graph), what's hard about real calendar integration (OAuth review, sync correctness, privacy, trust).
- **The code/LLM split.** Suggested early and it held through every later change.
- **Priority vs flexibility.** The AI proposed splitting these when I described Josh. It's what makes the bump scenario work.
- **Fact schema + structured extraction** pattern, including keeping `source_text` and `replace_ids` for updates.
- **Scoping.** Took "AI calendar tool" from weeks to days by cutting everything that wasn't the assistant logic.
- **Building and testing.** Wrote the app, the mock layer, fixtures, and two check scripts. `check:flow` has 25 assertions and passes.

## Where it was wrong or needed steering

- **Turn 4: it proposed hardcoded rules for priority** (partner +50, etc.), which is exactly what I didn't want ("AI-enabled, not rules-based"). I pushed back in turn 6 and the architecture changed. Lesson: when the AI proposes a deterministic shortcut, check whether it dodges the point of the project.
- **Over-eager "want me to build it?"** The AI offered to build the prototype about five times before I said yes. Not wrong, just noisy.

## Unverified claims (check before citing in a write-up)

These came from the AI's memory, not from a source it checked in this session.

| Claim | Where | Status |
|---|---|---|
| Google requires a security review "sometimes a paid audit" for apps reading calendar data | turn 2 | **Probably overstated.** Calendar scopes are, as far as I recall, "sensitive" scopes (verification required), and the paid third-party assessment applies to "restricted" scopes (Gmail, Drive). Verify in Google's OAuth docs |
| "Testing" mode OAuth apps allow up to 100 test users, no verification | turn 3 | Believed correct. There's also a limit on refresh-token lifetime for testing apps (about 7 days) that the AI did not mention. Verify |
| Graph `getSchedule` needs `Calendars.Read` or `Schedule.Read.All` | turn 1 | Exact permission names unverified. Check the Graph docs |
| Reclaim, Clockwise, Motion cover parts of this | turn 2 | Product landscape changes fast. Check what each does today before comparing |
| Time estimates (weekend / 3 to 5 days / 2 to 4 weeks) | turns 3, 12 | Estimates, not measurements |
| Header `anthropic-dangerous-direct-browser-access` for browser calls | `llm.js` | From memory, never exercised. Verify in the API docs before using live mode |
| Default model name `claude-sonnet-5-5` | `.env.example`, `llm.js` | Taken from the AI's product notes in this session. Verify against the current model list |

## What has and hasn't been run

| Thing | Run? |
|---|---|
| `npm run build` | yes, passes |
| `npm run check` (candidate slots for each scenario) | yes |
| `npm run check:flow` (25 assertions, full mock pipeline via Vite's module loader) | yes, passes |
| Every component server-rendered with realistic props | yes (one real issue found and fixed: `useSyncExternalStore` needs a server snapshot) |
| The app clicked through in a real browser | **no**, the AI has no browser |
| Live mode against the real API | **no** |
| The earlier single-file artifact prototype | written but never run by the AI. This repo supersedes it |

## Prompts that worked well (for reuse)

- "Is this a knowledge base?": asking the AI to name the architecture back to me exposed a mismatch early.
- "Could I say '...'?": giving a concrete example sentence and asking if the system would handle it. Each one found a missing schema field (flexibility, buffer rules).
- "So the engine can suggest...?": restating the scenario in my own words and asking the AI to confirm, which forced it to walk through the data flow.
- "How hard is this to build? Assume no real integration": adding the constraint explicitly changed the estimate from weeks to days.

## What I'd do differently next time

- Ask for a **written plan with the code/LLM boundary** before any code. Here it emerged from conversation, which was fine, but the boundary is the main design artifact.
- Ask the AI to **list its assumptions** at the end of each feasibility answer, so the unverified table above builds itself.
- Start the **eval set on day one**. The place this project is weakest is "does the LLM actually use the facts", and nothing in the mock layer tests that.
- Keep **verbatim prompts and responses** in the repo as they happen, instead of reconstructing the log at the end.

---

## Addendum, 2026-12-03 (phase 2): Muse research and the connector

### Where the AI got something wrong
- **I first said it was unclear whether Muse's agent could call outside tools.** After more searching it turned out Muse supports custom connectors and a developer directory. The first answer reflected one round of searches, not the whole picture. Lesson: for fast-moving products, expect the second search to change the answer, and say so up front.
- **My first `find_meeting_slots` hid the option that mattered** (D20). Caught by a test I wrote for the demo scenario, not by inspection.
- **A test of mine froze its own server** by running a client script with a blocking call in the same process. A test bug, not a product bug, but it looked like a connector failure for a minute.

### New unverified claims (do not cite without checking)
| Claim | Source quality |
|---|---|
| Muse reaches custom MCP servers over streamable HTTP from Meta's cloud | Several third-party guides, no Meta page read directly |
| Whether the Muse app has an "Add custom connector" URL field | **Sources conflict** |
| Muse Code config key name (`mcp_servers` vs `mcpServers`) | **Sources conflict** |
| How Muse chooses among overlapping connectors (built-in Google Calendar vs ours) | **Nobody documents it** |
| Muse limits: one calendar account per provider; no group scheduling | From a competitor's blog; later sources contradict the one-account claim |
| Directory review: business verification, data-processing questionnaire, three review stages | Third-party description of Meta's page |
| `claude mcp add --transport http ...` and `npx @modelcontextprotocol/inspector` syntax in `samples/muse-add-connector.md` | From memory, not run |
| Muse availability: US and Canada only | One source also mentions a Japan launch |

### What has and hasn't been run
| Thing | Run? |
|---|---|
| `npm run check:connector` (40 assertions via a real MCP client over HTTP) | yes, passes |
| `npm run simulate:muse` (14 tool calls through two scenarios) | yes |
| Wire format captured from the running server | yes |
| MCP SDK 1.32.2 / protocol 2025-11-25 used | yes, read from the installed package and the SDK's own stateless example |
| Connector reached by a real Muse | **no** |
| Connector run behind public HTTPS | **no** |
| OAuth, rate limiting, persistence | not built |

### What worked well this phase
- Reading the SDK's own example before writing the server, instead of writing from memory.
- Writing the test suite alongside the tools; two real bugs were found by it.
- Making the simulator use the existing fixtures so the transcript can't drift from the code.

---

## Addendum #2, 2026-12-03: the fake Muse demo

### New assumptions to flag (do not cite as facts)
| Assumption | Why it matters |
|---|---|
| Muse follows a standing instruction to prefer the connector over its built-in Google Calendar | The whole connector idea depends on this; nobody documents how Muse chooses |
| Native Muse sees one Google + one Microsoft account, titles and times only, creates events directly after chat confirmation | Modeled from vendor blogs with conflicting claims; may be a strawman |
| A real Muse checks back after an approval on its own | Scripted in the demo; unverified |
| Native-mode "earliest gap" suggestions resemble what a real Muse would suggest | A real model would likely choose better; this is deliberately naive |

### What has and hasn't been run
| Thing | Run? |
|---|---|
| `npm run check:demo` (57 assertions, both modes, shared store, Vite compiles every UI module, pre-bundled React served) | yes, passes |
| Every UI component server-rendered with real session data | yes |
| `npm run demo` launched and fetched (`/`, `/demo.html`, `/api/state`), port conflict handled | yes |
| The page in a real browser, clicking through | **no** |
| A real LLM in place of the scripted one | **no** |
| Anything against a real Muse | **no** |

### Where the AI's process was weakest this round
Every bug this round was found by running something, and several only by running it a second way (a shutdown hang, a port-conflict crash, a regex that missed a plural). None would have been found by re-reading the code. When the AI can't open a browser, the substitutes (server rendering, fetching what Vite serves, launching the real command) found real problems but can't replace a human clicking through. Do that before presenting.

---

## Addendum #3, 2026-12-03: the agent-connects-to-a-tool demo

### Researched but not used (kept in case it's wanted later)
From Meta's own developer documentation: Muse Spark is reachable at `https://api.meta.ai/v1` (OpenAI-style Chat Completions with tool calling), model ids `muse-spark-1.3` and `muse-spark-1.1`. A `-contributor` id lets Meta train on your prompts, so it shouldn't be used with calendar data. It was a public preview for US developers in mid-2026. The user decided not to connect to the real Muse, so none of this is in the code.

### New unverified claims
| Claim | Status |
|---|---|
| Ollama's OpenAI-compatible endpoint at `<base>/v1/chat/completions` accepts `response_format: {type: "json_object"}` and returns the answer in `choices[0].message.content` | From Ollama's docs and third-party guides; **never run against a real Ollama** |
| `GET /api/tags` lists installed models | Same |
| `llama3.1` is a reasonable default model for rule extraction | Chosen from Ollama's own tool-support post and common practice; untested here |
| The simulated "before" replies reflect what an agent can't do alone | Illustrative; deliberately not framed as measurements of the real Muse |

### What has and hasn't been run
| Thing | Run? |
|---|---|
| `npm run check:demo` (76 assertions, fake Ollama in good, garbage, and schema-breaking modes) | yes, passes |
| The isolation test catching a planted bad import | yes |
| Every page fetched through Vite, React dependencies served, production build of four pages | yes |
| Components server-rendered with real session data | yes |
| Real Ollama | **no** |
| The sign-in pop-up and slide-over dashboard in a browser | **no** |

### How this round went
The weakest moment was early: I produced a lot of working code before checking that it would show the user anything new, and two of the user's messages ("it looks the same" and "I don't want to actually connect to Muse") were corrections of direction that a single sentence of confirmation at the start would have avoided. The most useful habit was the one that worked: after tests passed on the first run, planting a deliberate failure to see whether the test could fail at all.
