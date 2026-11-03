# Decisions

Short records. Format: what we chose, what we rejected, why. Newest at the bottom.

## Change list: what changed, in order

One row per commit. The decisions (D-numbers) are the reasoning; this is the chronology. My messages that prompted each step are in `11-steering-log.md`.

| # | Commit | Date | What changed | Prompted by | Decisions |
|---|---|---|---|---|---|
| 0 | (planning chat, no commit) | the week before, per my account | Worked out the idea in a separate claude.ai chat: free/busy and Graph, "code owns facts, the LLM owns judgment", the teach-it-facts memory (**my pushback: AI-enabled, not rules-based**), priority vs flexibility, flight buffer rules, scope as a class project, and the decision to build a repo. Annotated PDF kept as evidence | My own questions in that chat | D2 to D5, D8 to D11 (made there) |
| 1 | `bb21b93` | 2026-10-29 | Starting point: "margin", a mock-only assistant with canned model responses, three teammates (free/busy only), one calendar | Earlier chat (`01-conversation-log.md` turns 1 to 14) | D1 to D14 |
| 2 | `2369938` | 2026-10-29 | New cast (Jake, Alyssa, Brad, Sarah, Priya); Outlook/Graph-style sample calendars (3 for me, 1 each for them); time zones and working hours; flight soft holds and per-person buffers; single chat box that routes, schedules, books (calendar, Zoom/Teams link, Busy mirrors); sync gap list; team diagram | My four-feature brief and four answered questions | D15 to D20 |
| 3 | `72da3bc` | 2026-10-29 | Ollama connected (with validation, retry, per-call fallback, priority queue); two apps instead of one with tabs; teammate roster added separately from calendars; one knowledge base inside the assistant; taught working hours override calendar settings; calendar checkboxes and a Teammates tab with compare view; Monday 5 PM ORD to LGA flight with a 60/60 hold; five-part copy-and-paste demo script | "Separate apps for new and filled out", "I really want an LLM connected", "one that I can prompt", checkboxes and a compare tab, the flight example, the walkthrough; then my mid-turn corrections (add teammates myself, no tabs, five parts, Priya's messy hours) | D21 to D27 |
| 4 | `6ff57c0` | 2026-10-29 | Developer controls hidden unless `?dev=1`; Thursday 8 to 10 PM return flight and a grid that runs to 11 PM; six seeded double-bookings across calendars; the agent: "Fix my conflicts" (propose and apply), "Brief me on my week", proactive buttons; renamed to Pascal | "Remove ollama connected", "add a return flight", "a fully holistic platform... interactive AI agent" | D28 to D30 |
| 5 | `6622c72` | 2026-10-29 | Renamed to Tessera ("Pascal" was taken) | "There is already a Pascal AI", then my Tetris idea | D31 |
| 6 | `d3527dc` | 2026-10-29 | Process documentation: the steering log (what I asked, where I redirected Claude, where Claude was wrong) and the prompt iterations (before and after text from git, with the real outputs that broke them) | "Showing the intermediate steps and what I had to guide you towards" | D35 |
| 7 | `5994134` | 2026-10-30 | Packaging: relative build paths, a zero-dependency static server, `npm run package` that builds a zip, `npm start` | "Package it up where someone can simply open a folder or run a command" | D32 |
| 8 | `03870ef` | 2026-11-02 | Separate launchers for the new and completed app (.bat, .ps1, .sh); the launcher uses Ollama if it is there (starts it, asks before downloading a model, otherwise built-in rules); the app re-checks Ollama if it was down at page load | "Two PowerShell scripts, one for the blank and one for the completed application... use ollama if installed" | D33, D34 |

**Not committed or not done yet:** the 2 to 3 page capstone workflow document, a measured before/after timing, repeated-run pass rates for the prompts, and a test of the Claude API provider. A screenshot showing the planning chat's own date (the PDF only shows its print date). A readable transcript of the Claude Code chat exists outside the repo (it contains personal file paths).

---

## D1. Teammates are free/busy only (superseded by D15)
- **Chose:** other people's calendars have no titles, just busy blocks.
- **Rejected:** full event detail for everyone.
- **Why:** matches what real APIs give you (Google `freeBusy`, Graph `getSchedule`), and it keeps teammates' private information away from the LLM.

## D2. No knowledge base / RAG
- **Chose:** put all calendar data and all taught facts directly in each prompt.
- **Rejected:** vector store over events and notes.
- **Why:** a week of events is a few KB. RAG would add moving parts for no benefit. Revisit if notes grow into months of history.

## D3. Taught facts, not coded rules for priority
- **Chose:** the user teaches "Jake is a partner" in English; an LLM extracts JSON; the LLM reads it back later to rate events.
- **Rejected:** hardcoded scoring (partner +50, external +30...), which was the AI's own first proposal.
- **Why:** the user's goal was an AI-enabled assistant, not a configurable rules engine. Facts no one anticipated ("protect Thursdays") should still work.
- **Cost:** results depend on the model actually using the facts. Needs evals when live.

## D4. Split `priority` from `flexibility`
- **Chose:** two independent fields on person facts and on every event rating.
- **Rejected:** a single "importance" number.
- **Why:** "who do I bump" and "what matters" are different questions. Enables the Josh-for-Jake scenario.

## D5. Code owns time math, LLM owns judgment
- **Chose:** `scheduler.js` generates and verifies candidate slots; the LLM only chooses among them.
- **Rejected:** giving the LLM raw calendars and asking for a time.
- **Why:** LLMs are unreliable at time arithmetic, and unit tests can only cover code. Also gives a free guardrail (`matchRankedOptions` drops anything code didn't verify).

## D6. Buffer rules = LLM classifies, code does geometry
- **Chose:** the LLM tags events with a `type`; `computeZones` expands rule windows from that.
- **Rejected:** keyword-matching titles in code ("flight", "UA ###"), or asking the LLM to decide whether a slot is inside a buffer.
- **Why:** classification of messy titles is an LLM strength, interval overlap is not.

## D7. Everything through `callLLM(task, input)`
- **Chose:** a single choke point, with mock/live switch and a trace.
- **Why:** makes the mock layer honest (the app can't tell), gives the Summary tab its live trace for free, and gives one place to add validation, caching, retries, or recording later.

## D8. Hardcoded responses live in `/responses` and are routed by `manifest.json`
- **Chose:** JSON files + a declarative manifest with regex rules and required fact tags.
- **Rejected:** a big `if` ladder in code; inline strings in components.
- **Why:** the user asked for a `/responses` folder; the manifest keeps the "fake NLU" in data, readable in one place, and easy to extend without touching code.

## D9. Rank fixtures reference slots by `{day, start}`, not candidate id
- **Chose:** `matchRankedOptions` accepts either form.
- **Why:** candidate ids (`c1`...) depend on state, fixtures can't know them.

## D10. Fixtures are keyed by which facts are present
- **Chose:** `requireTags` on rank/advice rules, so reasoning never cites a fact the user didn't teach.
- **Cost:** fixture count grows with fact combinations (see `04-mock-layer.md`). Acceptable at demo scale.

## D11. Sending is simulated
- **Chose:** add to local state and show a "Sent" log with the email account used.
- **Rejected for now:** `.ics` export, real Google Calendar `events.insert`.
- **Why:** no integrations needed for the class demo. Real send is the riskiest feature (an AI emailing people), so the approve step stays regardless.

## D12. Summary tab is part of the app, not just a markdown file
- **Chose:** `#/summary` renders `summary/walkthrough.md`, the live trace, and every file in `/documentation`.
- **Why:** the user wants to show the process. A live trace of mock calls alongside the walkthrough makes "what's going on" inspectable, not just described.

## D13. Hash routing, no router library
- **Chose:** `window.location.hash` with a 10-line hook.
- **Why:** two views, zero dependencies, works from any static host.

## D14. Browser-only; live mode calls the API directly
- **Chose:** `anthropic-dangerous-direct-browser-access` header, key in `.env.local`.
- **Why:** class demo on a laptop. **Never deploy this way**, the key is visible to anyone who loads the page. A server route is the first step toward real.

---

The decisions below came with the second build (new cast, Outlook-shaped data, chat-driven booking). D1 and D8 to D10 are superseded or narrowed by them.

## D15. Teammates have full-detail Outlook calendars (supersedes D1)
- **Chose:** each teammate has a full Microsoft Graph `calendarView` response (titles, flights, locations, attendees). The user's three calendars (work, personal, club) merge into one master view.
- **Rejected:** keeping free/busy only.
- **Why:** the premise changed. The assistant should see that Jake is mid-flight, not just that he is "busy", and the user wants every calendar fully synced so colleagues see personal events too (as private Busy blocks). Privacy is handled by the mirror design (D17), not by hiding titles from the assistant.

## D16. Everything is converted into the user's zone once, at the edge
- **Chose:** `lib/graph.js` converts each Graph event (each carries its own Windows time zone name) into `{day, start, end}` in Chicago time. Working hours are checked per person with `Intl` in `lib/tz.js`. The scheduler and UI never see another zone.
- **Rejected:** UTC everywhere and converting in every component; display-only time zones.
- **Why:** the scheduler is the tested core and it works in integer minutes. Converting at the boundary left it unchanged and made Priya's 9 to 11 AM Central overlap fall out of the working-hours check instead of a special case.
- **Cost:** the week is hardcoded to Nov 2 to 6 (so DST changes are not exercised), and anything outside Mon to Fri in the user's zone is dropped.

## D17. Mirrors are "Busy" placeholders, and sync is a visible gap list
- **Chose:** a source event on one calendar is mirrored as a private "Busy" block on the others (Graph `categories: ["Synced"]`, `transactionId` = source id). The sample data deliberately leaves personal and club events unmirrored so the app can show "10 events are invisible to colleagues" and fix them in one click. Bot-booked meetings are mirrored immediately.
- **Rejected:** copying full event details across calendars.
- **Why:** colleagues only see the work calendar, so a flight booked on the personal calendar is invisible to Sarah when she schedules over it. Busy placeholders fix that without leaking titles.

## D18. One chat box, a router, and code-made decisions after the pick
- **Chose:** a single chat input. A `route` task classifies each message (schedule, teach, recall, book, sync). Booking itself is code: which calendar, which video provider, the link, the mirrors, the invites. Each decision comes with a reason the bot shows.
- **Rejected:** separate teach and ask panels (what v1 had); letting the LLM pick the calendar or write the link.
- **Why:** the user wants to do everything by prompting. Calendar and provider choice have right answers and should be testable.

## D19. Soft holds are buffer rules with two triggers
- **Chose:** `buffer_rule` facts trigger on an event type (flights) or an attendee (Jake). Code expands them into zones next to the event, shown hatched on the calendar. For attendee rules the gap is also checked in that person's own calendar.
- **Rejected:** creating real hold events in Outlook.
- **Why:** zones are derived, so changing a rule updates everything with nothing to clean up. Real hold events are the obvious next step once writes to Outlook exist.

## D20. Free-form mock tasks are functions, not fixtures (narrows D8, D9, D10)
- **Chose:** `analyze`, `parse`, `route`, `rank`, `advice` are answered by deterministic functions in `src/api/mockBrain.js` that return the live prompts' JSON shape. Teaching (`extract`) stays as fixture files routed by the manifest.
- **Rejected:** per-scenario fixture files.
- **Why:** fixtures keyed by event id or by combinations of taught facts do not survive a realistic calendar. See `04-mock-layer.md`.

---

Third build: a real model, two apps, a teammate roster.

## D21. Two apps from one codebase, no tabs
- **Chose:** `index.html` is the finished product, `fresh.html` the same app starting blank, `demo.html` the script, `summary.html` the docs. `Workspace` takes `mode="fresh" | "final"`, which only changes the starting state.
- **Rejected:** a tab bar switching between a fresh and a finished view in one page (my first attempt), and two separate codebases.
- **Why:** the finished app must be exactly what you end up with after the script, so it can't be a different program. A page per purpose also keeps the product screen free of demo chrome.

## D22. People and their calendars are separate steps
- **Chose:** a roster (`Add Jake as a teammate`) and, separately, `Add Jake's calendar`. The new app starts with no roster. Asking for a meeting with someone not on the roster is refused with the exact sentence to add them.
- **Rejected:** a fixed team that's always there.
- **Why:** the demo's point is setup. It also matches real life: you know who your team is before you have access to their calendars.

## D23. What you taught overrides what the calendar says
- **Chose:** `effectiveDirectory` builds each teammate's profile from their calendar's mailbox settings and then overrides with taught `working_hours`, `timezone` and `location`. With neither, a teammate is assumed to keep your hours.
- **Why:** teams are messy and calendars are often wrong about people. Priya's calendar says 9 to 6 in India (no overlap with you at all); the truth is 8 AM to 12 PM Eastern. The scheduler, the Compare view and the shading all read the effective profile, so one sentence changes everything consistently.

## D24. One knowledge base, inside the assistant
- **Chose:** a single list of the user's own sentences, each with the structured facts derived from it, shown as a drawer in the chat. The model gets the plain sentences for any question about context; code reads the structured part. No per-person profile store and no panel on the home screen.
- **Rejected:** a separate knowledge-base module, and a profile attached to each person.
- **Why:** it's what the user asked for: one place you can prompt. Per-person views are derived (the Teammates tab's "Ask the knowledge base" is just a question to the same list).

## D25. A local model behind validation, a queue and per-call fallback
- **Chose:** Ollama as the default provider, with `validate.js` checking every answer, one retry, repair where code can, and a fallback to the mock for that single call, recorded in the trace. A priority queue puts chat calls ahead of background work, because a local model serves one request at a time.
- **Why:** with `llama3.2` (3B, CPU only) the first real run showed wrong numbers (120/120 minutes), made-up times in explanations, one option instead of three, hallucinated teammates in an import, and a stall when the context size changed between requests (Ollama reloads the model; fixed by not setting `num_ctx`). Each is now a code guard with a test.

## D26. Rating the calendar is rules plus taught facts by default
- **Chose:** `analyze` is deterministic unless the provider is the Claude API or `VITE_LLM_ANALYZE=1`. Ratings also appear instantly as a provisional rating and are refined if a model is rating.
- **Rejected:** model-rated events on every change.
- **Why:** measured on the 3B model: 75 to 83 seconds per pass, all 12 judged events failed validation, and it queued ahead of chat. Not a good trade for a rating a rule gets right.

## D27. Code reads names, calendars, option numbers and buffer minutes from your words
- **Chose:** the router model only picks an intent. `routeEntities` finds names, which calendar, and "option 2" in the text. `sayMinutes` sets buffer minutes from "an hour", "30 minutes" and before/after when the sentence states them.
- **Why:** small models returned every teammate when asked to import one calendar, and doubled an hour. These are facts, so they belong to code.

---

Fourth build: an agent, not just an assistant.

## D28. The product screen has no developer controls
- **Chose:** the model picker, the LLM trace and the links between pages only show with `?dev=1`. The app probes Ollama quietly and falls back to its built-in rules if nothing is running.
- **Why:** what someone sees should be the product, not the plumbing. The demo script mentions `?dev=1` where a presenter needs it.

## D29. Tessera finds problems and proposes fixes you can apply
- **Chose:** `lib/resolve.js` finds every overlap (often across calendars) and every meeting inside a flight's soft hold, keeps the event with the higher priority and lower flexibility, finds a new time with the same search used for scheduling (everyone's calendars, working hours and holds), drafts the note to anyone affected, and applies it on click. Moves are planned sequentially so two fixes never collide.
- **Rejected:** letting the model choose what to move; applying fixes silently.
- **Why:** it's the same split as everywhere else. The model's job was to learn what matters to you (priority, flexibility from what you taught); choosing and placing is arithmetic. Nothing changes without a click.
- **Known gap:** moved meetings can land back-to-back with another (soft warning). The slot search takes the first free time, not the one with the most breathing room.

## D30. A weekly briefing, and buttons that offer the next step
- **Chose:** `brief` gathers counted facts (conflicts, flights, holds, important meetings, who's out) in code and a model only writes the paragraph. After your calendars connect, the assistant offers "Brief me on my week" and "Fix my conflicts" as buttons.
- **Why:** an agent should say what needs attention without being asked the right question.
- **Seed data:** the sample calendars now contain six realistic double-bookings across work, personal and club calendars, plus a meeting inside a flight hold, so there is something to find.

---

Fifth build: naming, packaging, launchers, and documenting the process.

## D31. The name: margin, then Pascal, then Tessera
- **Chose:** Tessera, a mosaic tile: a week assembled from pieces.
- **Rejected:** "Pascal" (I proposed it as "Passive Calendar", but there is already a Pascal AI, and "passive" contradicts an agent), "Tetris" (a defended trademark; the piecing-together idea survives in the name), "Loom" (an existing product, only ever a placeholder).
- **Caveat:** nobody has checked Tessera's availability (trademark, domain, app stores). Do that before using it beyond this class.

## D32. The built app is a folder anyone can serve; the only requirement is Node or Python
- **Chose:** relative asset paths (`base: "./"`), a zero-dependency static server written with Node's built-ins (`scripts/serve.mjs`), and `npm run package`, which builds `release/tessera.zip` with the app, the docs and launchers. A Python `http.server` fallback covers machines without Node.
- **Rejected:** shipping `node_modules`, a single self-contained HTML file per page, an Electron wrapper.
- **Why:** library dependencies only matter for building. The built `app/` has React and the rest bundled in, so a reviewer needs no npm and no pip. The zip is gitignored because it is a build artifact; anyone with the repo can rebuild it.

## D33. Two launchers for two starting states, and `.bat` for double-click
- **Chose:** `start-new` and `start-finished` for Windows (.bat and .ps1) plus `start.sh [new]`, all calling the same server with a start page.
- **Why .bat:** double-clicking a `.ps1` usually does nothing, and running one is often blocked by PowerShell's execution policy. The .bat files avoid that. The .ps1 versions document the `-ExecutionPolicy Bypass` command for anyone who prefers them.
- **Not tested:** the Mac and Linux script and the Python-only path (I'm on Windows).

## D34. A live model is optional, and the launcher helps without forcing it
- **Chose:** the launcher uses Ollama if it is running, starts it if installed, asks before downloading a model (about 2 GB), and otherwise carries on with the built-in rules. The app itself looks again if Ollama was down when the page loaded.
- **Rejected:** requiring Ollama, bundling a model in the zip, putting an API key in the build.
- **Why:** a reviewer should be able to open the app with nothing installed. The honest consequence: without Ollama, free-form text is handled by rules, not a model, so the real-model evidence has to come from my own runs (the prompt notes, the trace, a recording).
- **Not tested:** the start-Ollama and model-download branches, because they would stop my running Ollama or pull 2 GB.

## D35. The process is documented as a deliverable, not a by-product
- **Chose:** `11-steering-log.md` (where I redirected the AI, where it was wrong, who caught it, my messages verbatim), `12-prompt-iterations.md` (prompt text from git history with the outputs that broke it), and this change list.
- **Kept out of the repo:** the raw chat transcript, because it contains local file paths and an email address. It is available as a separate file.
- **Why:** the capstone is about how the AI was used and where it fell short. The failures are the evidence.
