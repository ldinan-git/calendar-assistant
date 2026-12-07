# Decisions

Short records. Format: what we chose, what we rejected, why. Newest at the bottom.

## D1. Teammates are free/busy only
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

## Phase 2 (after the 2026-12-03 midpoint)

## D15. Integrate with Muse as a custom connector, not as a wrapper
- **Chose:** the calendar engine becomes an MCP server Muse can call (`connector/`).
- **Rejected:** driving Muse from our own UI (no official API for the Muse agent found); an unofficial reverse-engineered wrapper that uses a login; directory submission as the primary route.
- **Why:** it's the only integration that is both possible today and directly extends what Muse does for calendars. Meta reportedly doesn't review custom connectors, so no approval is needed to try it.

## D16. No tool can change the calendar or approve a proposal
- **Chose:** `propose_meeting` returns an approval URL; approval is a plain HTTP page the agent can't call.
- **Rejected:** a `create_event` tool guarded by a "user_confirmed" flag.
- **Why:** a flag the agent sets is not consent. Anything the agent can call, anyone who can influence the agent can call (hostile invite titles reach its context). The test suite asserts no tool is named create/move/delete/approve/book.

## D17. Judgment stays in the agent; facts and time math stay in code
> **Status (2026-12-03):** superseded or amended by D37 (partly: the tool now rates its own events).
- **Chose:** Muse extracts facts and rates events, then stores them with `teach_fact` and `rate_events`. Code verifies slots.
- **Rejected:** putting an LLM inside the connector.
- **Why:** it keeps the project's one principle (D5) and means the connector is deterministic and testable. Cost: quality depends on Muse's ratings, and a bad rating hides or invents a bump option.

## D18. Stateless streamable HTTP and a static bearer key
- **Chose:** stateless transport per the SDK's own example; one bearer key, compared in constant time.
- **Rejected for now:** sessions, OAuth with PKCE.
- **Why:** sources say a static key is the smoothest path with Muse and OAuth takes extra back-and-forth. OAuth is the right answer for a real multi-user product and is listed as a gap.

## D19. One scheduler for the web app and the connector
- **Chose:** `connector/` imports `src/lib/scheduler.js` and `src/data/mock.js` directly.
- **Why:** one implementation of the time math, so both surfaces agree. The mock calendar is also the same, so transcripts match the web app.

## D20. `find_meeting_slots` always includes movable-meeting options
- **Found by a failing test:** a plain top-N by score hid bump options because they score worse. The agent would never have seen the option that makes the tool valuable.
- **Chose:** best N clean slots plus up to three options that require a move, each labeled with what moves and where.

## D21. Teammates are free/busy at the tool boundary
- **Chose:** `get_teammate_availability` returns busy blocks and free windows only; a test asserts no `"title"` appears anywhere in its result.
- **Why:** D1 (free/busy only), enforced where an agent can read it.

## D22. A scripted stand-in for Muse generates the sample session
- **Chose:** `simulate-muse.mjs` connects with a real MCP client and plays scenarios using the existing `/responses` fixtures as the agent's judgment. Output is labeled as scripted.
- **Rejected:** hand-writing a fake transcript.
- **Why:** the tool calls, arguments, results, validation, and approval step are real, so the sample can't drift from the code. It would not catch anything about Muse's real behavior, and the output says so.

---

## Demo phase: the fake Muse (see `13-fake-muse-demo.md`)

## D23. A scripted "LLM" inside a real agent loop
- **Chose:** the fake Muse's reasoning is a deterministic generator (`yield {tool, args}`, `return {text}`), driven by a real loop that calls tools through a real MCP client.
- **Rejected:** a scripted transcript played back; a real model call.
- **Why:** you chose a no-key, repeatable mock. The generator contract is the same one a model would have, so a real model replaces one file. It also forces the script to learn about the calendar only through tool results, so it can't cheat by reading the store.

## D24. One process, one port
> **Status (2026-12-03):** superseded or amended by D33 (the composition changed; one process and one port still hold).
- **Chose:** the MCP connector, the dashboard API, the fake Muse, and the UI (Vite in middleware mode) all in one Node process behind `npm run demo`.
- **Rejected:** separate processes and a dev-server proxy.
- **Why:** "one command" and nothing to coordinate. Cost: Vite 5's `close()` can stall mid-optimization, so shutdown waits a bounded time for it.

## D25. Two doors into one store
- **Chose:** the dashboard writes through REST (`/api`), because a human is clicking; the agent can only read and propose through MCP (`/mcp`). Approval lives on the REST side and is not a tool.
- **Why:** it keeps D16 (the agent can't change the calendar or approve) true even though the demo now has a dashboard that can. Both doors share one store so each side sees the other's changes immediately.

## D26. Native Muse is a labeled model
> **Status (2026-12-03):** superseded or amended by D38.
- **Chose:** a small module that encodes reported limits of Muse's built-in calendar connectors (one account per provider, titles and times only, no teammate availability, creates directly after chat confirmation), clearly marked "modeled" in the UI and in every native reply.
- **Risk accepted:** it can be a strawman. The limits come from vendors with competing products and the sources conflict. The mitigation is the label plus the plan to run the same scenarios on a real Muse.

## D27. Three simulated calendars, one of them a second Google account
- **Chose:** Work (Google), School (a second Google account), Personal (Outlook).
- **Why:** the reported native limit is one account per provider, so the second Google account is exactly what native would miss. Chosen over ICS import and real sign-in because real integration was out of scope.

## D28. Context notes live in our layer, and `get_event_details` is the tenth tool
- **Chose:** notes are stored on our events, exposed to the agent only through `get_event_details`, and described as the user's private context.
- **Why:** this is difference #2. A calendar provider has no place for it, so native Muse can't see it. Progressive disclosure keeps `get_week` light.

## D29. Rule forms in the dashboard
> **Status (2026-12-03):** superseded or amended by D36 (forms remain, but plain-English rules are now the main way).
- **Chose:** structured forms (person, buffer, preference) that POST the same fact schema the agent uses.
- **Why:** difference #1: you shouldn't need a general agent to maintain your rules. Cost: new rules only affect ratings after events are re-rated, so the form offers "Ask Muse to re-rate now".

## D30. Muse's follow-up after approval is scripted
> **Status (2026-12-03):** superseded or amended by nothing; it still holds.
- **Chose:** after you approve, the fake Muse calls `get_proposal_status` and posts a message.
- **Caveat:** whether a real Muse checks back on its own is unverified. The message is labeled as scripted.

## D31. A fixed demo clock
- **Chose:** the week of Nov 2 to 6 is "this week"; "today" is Monday, "tomorrow" is Tuesday.
- **Why:** fixtures and mock calendars are fixed. Cost: the dates are in the past relative to the real calendar.

---

## D32. Renamed to calendar-agent
- **Chose:** `calendar-agent` as the project, package, connector, and UI name (2026-12-03). "margin" was a working name I made up for the first prototype.
- **Changed:** `package.json` and lockfile, page titles, UI headers and labels, the connector's MCP server name, health response, bearer realm, Muse setup message and samples, the submission packet, and living docs. The browser storage key changed to `calendar-agent-state-v1`, so rules saved in the original app under the old key won't carry over.
- **Left alone on purpose:** historical records (`01`, `09`, earlier entries of `10`), CSS `margin` properties, and the GitHub repo name `calendar-assistant`.
- **Not done:** renaming the GitHub repo, which needs an owner action on github.com (the connector can't do it).

---

## The agent-connects-to-a-tool demo (2026-12-03, after the user redirected the design)

## D33. The demo is a story about integration, not a side-by-side
- **Chose:** Muse alone first, chat only. Then sign in, open the tool, set rules there, close it, and ask Muse again. (The user's three steps.)
- **Rejected:** a side-by-side Muse and dashboard (built first, and judged by the user to "look the same, just says Muse"); an agent-to-tool "Context from Muse" inbox (my misreading: the user's steps show context flowing from the tool to Muse).
- **Why:** the claim to demonstrate is that the tool connects to a personal agent and makes it better. A story with a before and an after shows that. A static layout can't.

## D34. Muse is its own module, enforced by a test
- **Chose:** `muse/` has its own server, its own dark look, and imports nothing outside itself. The tool and the connector never import it. `demo/server.js` is the only file that knows all three.
- **Why:** the user asked for Muse to be "a clearly-differentiated module". A rule that can't be broken without a test failing is stronger than a convention. The check was proven by planting a bad import and watching it fail.

## D35. Sign-in happens on the tool's page (simulated OAuth)
- **Chose:** Muse opens the tool's `/auth.html` in a pop-up. You enter the password there. The tool returns a one-time code, Muse's server exchanges it for a token, and the connector accepts issued tokens. Disconnecting from either side revokes the token.
- **Rejected:** a login form inside Muse; a shared static key.
- **Why:** it shows the property that matters for trust: the agent never sees your password and you can cut it off. It is **not real OAuth** (one demo account, no PKCE) and is labeled that way.

## D36. Ollama lives in the tool, for one narrow job
- **Chose:** the tool's rule box sends one sentence to a local Ollama model (JSON mode, temperature 0, worked examples in the prompt), validates the answer against the rule schema, and falls back to the midpoint's fixtures. The result states which one answered.
- **Rejected:** Meta Model API (Muse Spark) as Muse's brain, which needs a US developer key and which the user decided against; a local model as a multi-tool agent brain, which small models are unreliable at.
- **Why:** turning one sentence into one structured rule is a task small local models can do, it's the midpoint's own feature ("teach it"), and failure is safe because of validation and fallback.
- **Caveat:** never run against a real Ollama. Tested against a fake server that reproduces its endpoints and its failure modes.

## D37. The tool rates its own events
- **Chose:** after any rule changes, the tool re-rates the week with its own stand-in (the midpoint's `analyze` step: keyword rules plus your rules). Ratings you set by hand are never overwritten.
- **Supersedes (partly) D17:** judgment used to be the agent's job through `rate_events`. That tool still exists, but Muse doesn't use it. With the tool owning its AI, the rating happens where the rules live.

## D38. Muse's "before" is a scripted illustration, not a model of the real Muse
- **Chose:** unconnected Muse answers a few questions with scripted replies that show the gap (can't see Jake's calendar, no context on a meeting, nothing saved about who matters). Each is labeled "Simulated reply to show the gap. Not measured against the real Muse."
- **Replaces:** the native-only toggle (D26), which the user removed. Claims about the real Muse's built-in connectors are no longer made anywhere in the UI.

## D39. The dashboard opens inside the Muse page, on command
- **Chose:** the connector gets an `open_dashboard` tool (the 11th). Muse calls it when asked and the Muse page shows the returned address as a slide-over. Muse learns nothing about the tool except that address.
- **Rejected:** `window.open` (pop-up blockers; the call happens after an async request); showing the dashboard from the start (the user's explicit requirement was that it stay hidden).

## D40. Rules are set in the tool, not taught to Muse in chat
- **Chose:** if you try to teach Muse a rule in chat, it says rules live in Calendar Agent and offers to open it.
- **Why:** the user's steps put rule-setting in the tool, and it keeps one source of truth. Muse reads the rules back through the connector, which is what makes step 3 work.

## D41. Context flows from the tool to the agent
- **Chose:** the tool is the source of truth for rules, notes, and ratings; the agent reads them through the connector.
- **Record of a mistake:** I first proposed the opposite, an inbox where Muse hands context to the tool. The user's three steps showed the intended direction. The agent-to-tool idea may still be worth building later (an agent knows things a calendar can't), but it isn't this demo.

## D42. A PowerShell launcher, written for the least experienced reader
- **Chose:** `run-demo.ps1` checks the project, Node (18+), npm, packages, Ollama, and the port, and says in plain words what to do about each. It calls `npm.cmd` (so PowerShell's script policy can't block `npm.ps1`), uses only ASCII (Windows PowerShell 5.1 misreads non-ASCII in scripts without a byte-order mark), and never treats a missing Ollama as an error.
- **Rejected:** a bare `npm install && npm run demo` as the only path (no help when Node is missing or old); a batch file (the user asked for PowerShell).
- **Why:** the audience is "anyone else", who can't ask the author what an error means. Every failure path was run, not read.
- **Limit:** tested under PowerShell 7 on Linux, not on Windows or Windows PowerShell 5.1. The README says so and gives the manual route.

## D43. The fixture fallback must decline rather than mislead
- **Found by testing the README's claims:** "Add a 2 hour buffer around flights" was answered with the canned 1-hour rule (the fixture matched "flight" before reading the number), and "Jake is not a partner" would have matched the canned partner rule. Both produce a confident answer that is the opposite of what was typed.
- **Chose:** read numbers and event types from the sentence, keep the canned answer only when it genuinely matches, and decline sentences with a negation.
- **Principle:** a stand-in that can't understand a sentence should say so. It must never answer with a rule the user didn't ask for.
