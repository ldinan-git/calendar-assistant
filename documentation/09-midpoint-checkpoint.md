# Midpoint checkpoint: 2026-12-03

> **Naming note:** this document was written when the project was called **margin**. It was renamed **calendar-agent** on 2026-12-03. The old name is left as written below because this file is a record of the process, not a description of the current project.

Snapshot of the project at the line between phase 1 and the final project. Written in the chat, at the moment the user said they were starting the final project piece. Anything after this is logged in `10-final-project-log.md`.

## What exists

| Thing | State |
|---|---|
| App | Vite + React, builds. Calendar tab and Summary tab (`/#/summary`) |
| Scheduling logic | `src/lib/scheduler.js`, pure functions, no React or LLM |
| LLM access | one function, `callLLM(task, input)`, with mock/live switch and a trace |
| Hardcoded responses | 25 JSON files in `/responses` + `manifest.json` routing |
| Docs | `/documentation` files 00 to 10, `/summary/walkthrough.md`, README |
| Checks | `npm run check` (prints candidate slots), `npm run check:flow` (25 assertions) |
| Earlier prototype | `margin-calendar-assistant.jsx`, a single-file chat artifact. Superseded by the repo, never run by the AI |

## Where the code lives

- **GitHub:** `ldinan-git/calendar-assistant`. The user created it by hand. The AI's GitHub connector could *read* it (it saw the repo empty, HTTP 409, before the first push) but got **403 when trying to create a repo**, so the connector cannot create repositories on this account.
- **Local:** `C:\Users\luke_\OneDrive\Documents\GitHub\CalendarAssistant`. Inside OneDrive, so `node_modules` will sync unless excluded.
- **The user reported the push worked.** The AI did not re-read the repo afterward, so the contents on GitHub have not been independently confirmed.
- **Branch:** a branch was suggested (`chore/first-run-and-rename`). The AI did not verify one was created.
- **Naming mismatch:** the code, README, and docs still say `margin`; the repo and folder are `calendar-assistant`. First rename task of phase 2.

## Verified vs not (at the midpoint)

| Item | Verified? | How |
|---|---|---|
| `npm run build` | Yes | Ran in the AI's sandbox |
| Mock pipeline: extract, analyze, parse, rank, advice | Yes | `check:flow`, 25 assertions pass |
| Scheduler output for each demo scenario | Yes | `check`, plus slots in the rank fixtures cross-checked against it |
| Every component renders with realistic props | Yes | Server-rendered in the sandbox. One real bug found and fixed (`useSyncExternalStore` needs a server snapshot) |
| App working in a real browser | **No** | The AI has no browser. Nobody has clicked through it yet |
| Live mode against the Anthropic API | **No** | Never run |
| Prompts producing good output on a real model | **No** | Prompts exist, no evals |
| Facts from `04-mock-layer.md`, `08-ai-collaboration-notes.md` "unverified" table | **No** | Google audit claim, Graph permission names, header name, model name still to check |
| Push to GitHub succeeded, branch exists | Reported by the user, not checked by the AI | |

## Known limitations carried into phase 2

From `04-mock-layer.md` and `02-architecture.md`, restated:
1. Fixtures only cover the demo prompts; off-script input falls back to generic responses.
2. Rank fixtures are keyed by which facts exist, so they multiply with fact combinations.
3. Reasoning text inside some fixtures hardcodes details (like Josh's 1:1 moving to Monday 10:30) that match the current mock calendar only.
4. New events created after load are unrated in mock mode.
5. No schema validation on LLM output.
6. No time zones, no recurring events, no real calendar integration.
7. Live mode puts the API key in the browser. Local demo only.
8. The mock calendar week is Nov 2 to Nov 6, 2026, which is now in the past. It's fixture data, but a reader may find it odd.

## Why switch to Claude Code now

Recorded in turn 19 of the conversation log. Short version: the remaining work is run-and-fix, multi-file, and git-heavy, which the chat environment can't do (no browser, no way to test live mode, hand-delivered files).

## Carry-over tasks for the final project (suggestions, not commitments)

Ordered roughly by dependency.

1. First run: `npm install`, `npm run dev`, click through the demo script in `summary/walkthrough.md`. Fix whatever breaks.
2. Rename `margin` to `calendar-assistant` in `package.json`, README, docs, UI header.
3. Add `CLAUDE.md` at the repo root. Suggested content:
   - Code owns time math and facts; the LLM owns judgment (`02-architecture.md`).
   - All LLM calls go through `callLLM`; every new fixture needs a manifest rule.
   - Run `npm run check:flow` and `npm run build` before committing.
   - Log every design decision or AI-assisted change in `documentation/10-final-project-log.md`.
4. Verify the unverified claims in `08-ai-collaboration-notes.md` against real docs.
5. Live mode: try it with a real key, compare real output to the fixtures, fix prompts or fixtures where they disagree.
6. Schema validation (zod) inside `callLLM`, with one retry.
7. Eval set for `extract` and `rank` (see `07-ideas-backlog.md`).
8. Record/replay so fixtures come from real responses instead of hand-authored text.
9. A UI smoke test that clicks the demo script.
10. Final write-up, drawing on `06-decisions.md`, `08-ai-collaboration-notes.md`, and the phase 2 log.

## Unknowns the user hasn't told the AI

- The **requirements or rubric** of the final project. Everything above is the AI's guess at useful next steps.
- The **deadline**.
- Whether the final project is **this same app** or builds on it differently.
- How the **documentation** itself is graded (this repo assumes the AI-collaboration record is part of it).

Fill these in at the top of `10-final-project-log.md` once known, and re-order the task list accordingly.
