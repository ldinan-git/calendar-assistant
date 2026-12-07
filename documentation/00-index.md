# Documentation index

Project: **calendar-agent** (the GitHub repo is still named `calendar-assistant`; it was called "margin" until 2026-12-03, see the rename note below), an AI calendar assistant you teach in plain English. Class project, built with Claude. Started 2026-10-29. **Midpoint: 2026-12-03.**

## Naming

| Name | What it refers to |
|---|---|
| **calendar-agent** | The project, the npm package, the connector, and everything in the UI (current name, since 2026-12-03) |
| `calendar-assistant` | The GitHub repo (`ldinan-git/calendar-assistant`) and the local folder `CalendarAssistant`. **Not renamed.** Renaming the repo is done on GitHub, see the rename entry in `10-final-project-log.md` |
| **margin** | The working name used until 2026-12-03. Still appears in `01-conversation-log.md`, `09-midpoint-checkpoint.md`, and earlier entries in `10-final-project-log.md`, which are left as written because they are records of the process |

## Project phases

| Phase | Covers | Where it's logged |
|---|---|---|
| Phase 1: idea, design, prototype, repo | Start through the midpoint | `01-conversation-log.md` (closed at the midpoint), `09-midpoint-checkpoint.md` |
| Phase 2: final project | After the midpoint | `10-final-project-log.md` (append only) |

Files `02` to `08` were written in phase 1. If a phase 2 change makes one of them wrong, edit it and note the change in `10-final-project-log.md` with the date, rather than silently rewriting history.

This folder is a working dump, not a polished write-up. The point is to show the process of working with AI: what was asked, what came back, what was kept, what was thrown out, and what is still unverified.

| File | What's in it |
|---|---|
| `01-conversation-log.md` | The chat that produced the idea, turn by turn, with the user's messages verbatim |
| `02-architecture.md` | Layers, module map, data flow, which parts are code vs LLM |
| `03-fact-schema.md` | The JSON schema for taught facts, examples, open questions |
| `04-mock-layer.md` | How `/responses` and `manifest.json` stand in for the LLM, and where that breaks |
| `05-prompts.md` | The five prompts, why they look the way they do |
| `06-decisions.md` | Short decision records (what we chose, what we rejected, why) |
| `07-ideas-backlog.md` | Ideas the AI had that aren't built yet |
| `08-ai-collaboration-notes.md` | Where the AI helped, where it was wrong or unverified, how to use it better next time |
| `09-midpoint-checkpoint.md` | Snapshot at the midpoint: what exists, what was verified, what wasn't, open questions, carry-over tasks |
| `10-final-project-log.md` | Running log for the final project phase |
| `11-muse-connector.md` | Phase 2: the Muse custom connector: what I read, design, tools, approval flow, gaps, evaluation plan |
| `../README-DEMO.md` and `../run-demo.ps1` | For anyone else: the dependency list, step-by-step instructions, troubleshooting, and the PowerShell launcher (tested under PowerShell 7 on Linux, not on Windows) |
| `13-fake-muse-demo.md` | The one-command demo: a personal agent connects to the tool. The three-step story, the three modules, the tool's Ollama rule reading, Ollama setup, limits, troubleshooting |
| `12-sample-muse-session.md` | Generated transcript of a scripted stand-in for Muse using the connector (not a real Muse session) |

Other places:
- `/summary/walkthrough.md`: the walkthrough shown on the app's Summary tab
- `/responses`: the hardcoded LLM outputs
- `/scripts`: fixture generator and the two check scripts
- `/connector`: the MCP connector (11 tools), its tests, samples, and a draft directory-submission packet
- `/muse`: the simulated personal agent, its own module with its own look (`muse/README.md`)
- `/dashboard`: the calendar-agent tool, with its own AI and sign-in (`dashboard/README.md`)
- `/demo`: `run.mjs` (the one command), `server.js` (wires the three), `check-demo.mjs`

## How to run

```bash
npm install
npm run demo         # the one-command demo: Muse chat first, then the tool (http://localhost:8788)
npm run dev          # http://localhost:5173, Summary tab at /#/summary
npm run check        # prints candidate slots for each demo scenario
npm run check:flow   # 25 assertions through the full mock pipeline
```

Live mode (optional, calls the real API from the browser, local demos only):
```bash
cp .env.example .env.local   # set VITE_LLM_MODE=live and VITE_ANTHROPIC_API_KEY
```
Live mode has not been run yet.

## Status at the midpoint (details in `09-midpoint-checkpoint.md`)

- Works (verified by build + `check:flow` + server-rendering every component): mock pipeline, scheduler logic, all UI components render with realistic props.
- Not verified: actually clicking through the UI in a browser. The AI cannot do that from its sandbox. First thing to do after `npm run dev` is to click through the demo script in `summary/walkthrough.md`.
- Not built: live mode has never been exercised; no schema validation of LLM output; no tests for the UI.
