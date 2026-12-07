# calendar-agent

An AI calendar assistant you teach in plain English. Class project, built with Claude.

Say "Jake is a partner" or "when you see a flight, add an hour buffer" and it remembers, rates your week with those facts, warns you about buffer violations, and suggests meeting times (including which flexible meeting to bump).

**No real LLM calls by default.** Every response comes from a hardcoded file in `/responses`. Flip to live mode when you have an API key.

## Run the demo (one command)

**Sharing it with someone else?** Give them `README-DEMO.md` (what to install, step-by-step, troubleshooting) and `run-demo.ps1` (a PowerShell launcher that checks everything and starts the demo).

```bash
npm install
npm run demo      # opens http://localhost:8788
```

A chat that resembles a personal AI agent (Muse) opens on its own. Ask it to connect to calendar-agent, sign in, have it pop the tool open, set rules in plain English, close the tool, and ask Muse again: it now has the context.

No API key and nothing leaves your machine. Muse's replies are scripted, and the calendars are simulated. Optionally, [Ollama](https://ollama.com) reads the rules you type in the tool (without it, hardcoded fixtures do). Full walkthrough, Ollama setup, and troubleshooting: `documentation/13-fake-muse-demo.md`.

## Run the original app

```bash
npm install
npm run dev            # open http://localhost:5173
```

Tabs: **Calendar** (`/#/`) and **Summary** (`/#/summary`: walkthrough, live trace of every LLM call, rendered docs).

## Try this

1. Calendar tab: in "What I know", click the first three example sentences.
2. In "Ask for a meeting", click "Set up 45 minutes with Jake this week". Hover the options. The third one bumps Josh.
3. Choose it, send it, then click "Simulate an incoming invite".
4. Open the Summary tab and look at the trace.

## Layout

```
src/
  api/llm.js           callLLM(task, input): mock or live, plus the trace
  api/prompts.js       the five system prompts
  lib/scheduler.js     pure scheduling logic (no React, no LLM)
  lib/time.js          day/time helpers
  data/mock.js         hardcoded calendars, free/busy, demo invites
  components/          calendar grid, memory panel, assistant panel, side panels
  views/SummaryView.jsx
responses/             hardcoded LLM outputs + manifest.json routing
documentation/         design notes, decisions, ideas, AI collaboration log
summary/walkthrough.md the walkthrough shown on the Summary tab
scripts/               fixture generator, check scripts
```

## Checks

```bash
npm run check        # candidate slots for each demo scenario
npm run check:flow   # 25 assertions through the whole mock pipeline
npm run check:all    # flow + connector + demo checks + build
npm run check:demo   # 80 assertions for the demo (Muse before and after sign-in, the tool's AI, module isolation, pages served)
npm run build
```

## Live mode

```bash
cp .env.example .env.local
# set VITE_LLM_MODE=live and VITE_ANTHROPIC_API_KEY=...
```

The key is exposed to the browser. Local demos only. Live mode has not been run yet. See `documentation/08-ai-collaboration-notes.md`.

## Muse connector (phase 2)

`connector/` is an MCP server that a Muse-style agent can call for calendar judgment: verified meeting slots, buffer rules, bump options, and propose-only booking with human approval. Never connected to a real Muse.

```bash
npm run connector            # http://127.0.0.1:8788/mcp (key: demo-key-change-me)
npm run check:connector      # 44 assertions through a real MCP client (11 tools)
npm run simulate:muse        # scripted Muse stand-in, writes documentation/12-sample-muse-session.md
```

See `connector/README.md` and `documentation/11-muse-connector.md`.

## Layout of the demo

```
muse/        the simulated personal agent (own look, imports nothing from the others)
dashboard/   the calendar-agent tool: dashboard, sign-in page, its own AI
connector/   the MCP connector and the shared calendar store
demo/        run.mjs (the one command), server.js (wires the three), tests
```

## Docs

Start at `documentation/00-index.md`.
