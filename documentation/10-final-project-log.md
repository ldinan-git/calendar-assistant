# Final project log

Phase 2. Everything after the midpoint (2026-12-03) goes here. Phase 1 is closed in `01-conversation-log.md`.

## How to use this file

- **Append only.** Newest entry at the bottom. If an earlier entry turns out wrong, add a correction entry instead of editing it.
- One entry per meaningful piece of work. Date it.
- Keep the user's prompts verbatim when they matter (same convention as phase 1). Summarize AI answers, but keep the claims that drove a decision.
- Always record: what was asked, what the AI did, **what was checked and how**, and what was *not* checked.
- If a phase 1 doc (`02` to `08`) becomes wrong, fix it and add a "Docs changed" line to the entry.

## Entry template

```
## YYYY-MM-DD: short title

**Tool:** Claude Code / chat / other
**Branch / commit:** 

**Asked:**
> verbatim prompt

**AI did:** 

**Checked how:** (commands run, output seen, manual click-through)
**Not checked:** 

**Decisions:** (link to 06-decisions.md if a new one was added)
**Docs changed:** 
**Surprises / AI mistakes:** 
```

## Project requirements (fill in)

- Final project requirements / rubric:
- Deadline:
- Same app as phase 1?:
- How documentation is evaluated:

## Open task list (copied from `09-midpoint-checkpoint.md`)

- [ ] First run in a browser, fix what breaks
- [x] Rename `margin` to `calendar-agent` (done 2026-12-03, see the rename entry at the bottom)
- [ ] Add `CLAUDE.md`
- [ ] Verify unverified claims from `08-ai-collaboration-notes.md`
- [ ] Try live mode with a real key
- [ ] Schema validation inside `callLLM`
- [ ] Eval set for `extract` and `rank`
- [ ] Record/replay fixtures
- [ ] UI smoke test
- [ ] Final write-up

---

## 2026-12-03: midpoint

**Tool:** chat (Claude)

**Asked:**
> No I am now starting the final project piece. Anything from here is after the midpoint. The documentation should be updated accordingly

**AI did:** closed `01-conversation-log.md` with a midpoint marker, added turns 15 to 21 (GitHub setup attempt, Claude Code recommendation, the misread of "cutoff"), wrote `09-midpoint-checkpoint.md`, created this file, updated `00-index.md`.

**Checked how:** read back the edited files and grepped for the midpoint markers.
**Not checked:** that the user's GitHub repo contains these updates. They have to copy the files in (the AI can read the repo but cannot create one, and has not pushed to it).

**Docs changed:** `00-index.md`, `01-conversation-log.md`, new `09`, new `10`.

**Surprises / AI mistakes:** the AI first read "use this message as a cutoff" as "end of the record" and started working before asking. It also found its sandbox had reset between turns, so it rebuilt the updates from the zip it had saved earlier.

---

## 2026-12-03: rethinking the project as a Muse integration

**Tool:** chat (Claude), with web search

**Asked:**
> I want to rethink this project as an interface that works with an AI agent like Muse or Instinct. Again, this does not need to be functional. The project should have it's own AI interface, but I would rather think of it as a wrapper on top of Muse or Instinct to directly help with Calendar functionality. Help me understand whether this is possible and what the steps would be.

**AI did:** searched what Muse and Instinct are. Found Muse (Meta) has a model API but, per one third-party source, no official API for the Muse agent itself; Instinct has no developer API, docs, or MCP support. Concluded a wrapper on the agents is not really possible; offered three alternatives (agent calls our tools, our app uses Muse's models, policy prompt only).

**Checked how:** web search only. Sources were mostly third-party blogs, several selling competing products.
**Not checked:** Meta's primary documentation.

**Mistake to note:** the answer said it was unclear whether the Muse agent could call outside tools. The next round showed it can (see below).

---

## 2026-12-03: Muse routes

**Asked:**
> Let's stick with integrating with Muse. The goal is for the calendar tool to be more robust than what Muse currently offers. What are your suggested potential routes?

**AI did:** searched Muse's calendar features and developer platform. Found custom connectors via MCP and a developer directory. Proposed four routes: custom connector (recommended), directory listing, own UI on Muse's models via Meta's API, policy-prompt baseline. Proposed an experiment comparing Muse alone vs Muse plus connector.

**Checked how:** web search. **Not checked:** anything against a real Muse.
**Decisions:** D15.

---

## 2026-12-03: building the Muse connector

**Asked:**
> I want to build the custom connector. I don't need to actually access Muse. Can you read the documentation and set up sample connections to show how it would be done?

**AI did:**
- Read connector documentation via search (and the MCP SDK's installed package and official stateless example).
- Built `connector/`: an MCP server (streamable HTTP, bearer auth) with 9 tools, an approval flow, and an audit log, reusing `src/lib/scheduler.js`.
- Wrote a 40-assertion test suite, a scripted stand-in for Muse that generates a sample session, a captured handshake, a Muse connection guide, a Muse Code settings sample, and a draft directory-submission packet.
- Docs: `11-muse-connector.md`, `12-sample-muse-session.md`, decisions D16 to D22, addendum in `08`.

**Checked how:** `npm run check:connector` (40 pass), `npm run simulate:muse`, `npm run capture:handshake`, `npm run build`, `npm run check:flow`.
**Not checked:** any behavior of Muse itself; deployment behind public HTTPS; OAuth.

**Decisions:** D16 to D22.
**Docs changed:** `00-index.md`, `06-decisions.md`, `08-ai-collaboration-notes.md`, `10-final-project-log.md`, new `11`, new `12`, `summary/walkthrough.md`, `README.md`.

**Surprises / AI mistakes:** first version of `find_meeting_slots` hid the bump options (fixed, D20). A test froze its own server (test bug). Sources conflict on several Muse details (see `11`).

---

## 2026-12-03: the fake Muse demo

**Tool:** chat (Claude)

**Asked:**
> Let's instead do a "fake" muse. I want to be able to spin up a browser that has a simple messaging feature. This should connect using an LLM to query the calendar connector. It should in one command be able to pull up the dashboard.
>
> The differentiation from normal Muse here is as follows:
>
> 1. The dashboard that allows you to update your calendar, add context, view existing information etc. instead of requiring a general agent.
> 2. The ability to ask Muse info and send detailed information from the calendar back.
> 3. Integrate calendars fully instead of relying on Muse's native integrations.
>
> These are the three features we need. There should be two different platforms for hte demo: The one we currently have and a sample Muse that is also an LLM which connects. What questions do you have for me?

**AI asked** three questions with tappable options. **Answers:** scripted mock only (no key, same every time); side by side in one window; simulated calendars (work, school, personal) merged. The AI also stated assumptions (one command, a limited "native" Muse with a toggle, dashboard writes directly while the agent only proposes, key stays server-side) and got no objection.

**AI did:**
- Extended the connector: a 3-calendar demo profile, per-event context notes, a tenth tool (`get_event_details`), and a shared `decideProposal`.
- Built `demo/`: REST API, a scripted "LLM" as a generator inside a real agent loop with a real MCP client, a modeled native connector, and one-command launcher (`npm run demo`, Vite in middleware mode).
- Built the UI: Muse chat pane and dashboard side by side (calendars, event editor with context, rule forms, proposals, activity).
- Wrote `documentation/13-fake-muse-demo.md` and decisions D23 to D31; regenerated the sample session and handshake.

**Checked how:** `check:demo` (57 assertions, including Vite compiling every UI module and serving pre-bundled React), every component server-rendered with real session data, the real launcher started and fetched, port-conflict behavior, `check:connector` (40), `check:flow` (25), `build`.
**Not checked:** loading it in a real browser. Anything about a real Muse. A real LLM in place of the script.

**Decisions:** D23 to D31.
**Docs changed:** `00-index.md`, `06-decisions.md`, `08-ai-collaboration-notes.md`, `11-muse-connector.md` (tool count), `README.md`, `summary/walkthrough.md`, `connector/README.md`, `connector/submission/reviewer-notes.md`; new `13`.

**Surprises / AI mistakes** (all caught by running things, not by reading):
- My test helper let a response body's `status` overwrite the HTTP status.
- Express 5 passes `listen` errors to the callback instead of throwing, so a port conflict crashed with a confusing `TypeError` instead of a friendly message.
- Vite 5's `close()` hung when called mid dependency-optimization; it took two rounds to find. Shutdown now waits a bounded time.
- Vite also opened its own websocket port, so two demos collided.
- "Any conflicts this week?" fell through to the help text: the regex matched "conflict" but not "conflicts".
- "I can't see Jake calendar" (missing possessive) and option headlines that repeated their own time.
- I once ran `pkill -f check-demo`, which killed my own shell.

---

## 2026-12-03: rename to calendar-agent

**Tool:** chat (Claude), GitHub connector (read only)

**Asked:**
> didn't we call it a different name?

then, after the AI found the repo's `package.json` still said "margin-calendar-assistant":

> Let's stick with calendar-agent for now. Update all of the names

**AI did:** searched the project for the old name (excluding CSS `margin` properties), renamed it everywhere it described the current project, added rename notes to the two historical documents instead of rewriting them, added D32, regenerated the generated docs (`12-sample-muse-session.md`, `mcp-handshake.md`), and rebuilt the project folder and zip under the new name.

**Checked how:** a final search for the old name (only the intended historical references remain), then `npm run check:all` (flow, connector, demo suites and the build).
**Not checked:** the rename on GitHub, and the app in a real browser.

**Notes / mistakes:**
- The user had to say "remember this isn't called margin anymore" before the AI noticed it was still using its own working name. The AI didn't know the new name and said so, then read the repo's `package.json` (which still said "margin-calendar-assistant") before the user stated the name.
- A first search hid a brand use (the HTML page title) because the filter that excludes CSS `margin:` also matched `margin: calendar assistant`. A second targeted search found it.
- Earlier, an old `margin.zip` in the user's Downloads folder was extracted instead of the new one (a stale-download problem). The new zip has a new filename to avoid that.

**Still to do (owner):** rename the GitHub repo if you want it to match. On github.com: repo Settings, Repository name, then update the local remote:
`git remote set-url origin https://github.com/ldinan-git/calendar-agent.git`

---

## 2026-12-03: redirecting the demo (an honest account of a detour)

**Tool:** chat (Claude)

**Asked, in order:**
> Let's take out the native-only. Is there any way we can get an LLM attached to the Muse connection? For example, the goal would be to show that it's Muse, because otherwise it looks the same as before.
>
> For the demo, let's split Muse into a clearly-differentiated module. The dashboard should not pop up. I want the demo to be conversationally able to add rules about people, then the dashboard should pop up when I command. Include the prompt options directly there so it's easy to show the demo.

The AI researched Meta Model API (the Muse model behind an OpenAI-style endpoint) and started building an agent loop around it. Then:

> let's stop for a second. Is there any difference in what we're building to what was there before? It looks the same, just says "muse" and doesn't use ollama

The AI agreed it was mostly a reskin, researched Ollama, and asked which brain to use. The user chose "talk through the approach first," then:

> I don't want to actually connect to Muse. What I want to show is that this tool can connect to a personal AI agent. Looking back at the midpoint demo, I want to start the new demo with solely a chat features that resembles Muse. Then, I want to prompt it to open the tool that we have here. Within that tool, I want it to have some feature such as "context from Muse". The add-on from the midterm is that this tool is integrated with personal AI agents.

The AI proposed a storyboard and asked how context should arrive (an inbox). The user answered with the actual steps:

> The steps of the demo should be as follows (remember that fake API responses are fine): 1. Show the current limitations of Muse. Have me ask Muse whether it can connect to the Calendar Agent tool. Then Muse should say yes, and ask for some login. Again, all of this is simulated 2. Once logged in, from Muse say to pull up the calendar assistant dishboard. From here, there should be some prompting available with Ollama to set rules, as before. 3. I can then close the calendar assistant dashboard, go back to Muse, and show that Muse has the necessary context if I ask.

**AI did:** removed the abandoned Meta-API code; built three separate modules (`muse/`, `dashboard/`, `connector/`) with an isolation test; added the tool's simulated sign-in (code, token, revoke); moved Ollama into the tool for rule interpretation with validation and fixture fallback; added the `open_dashboard` tool; built Muse's chat page with the three-step demo script and the dashboard as a slide-over; rewrote the tests and docs. Decisions D33 to D41.

**Checked how:** `check:demo` (76 assertions, including against a fake Ollama in three failure modes), `check:connector` (44), `check:flow` (25), the multi-page production build, every page fetched through Vite with its React dependencies, components server-rendered with real session data (including that the dashboard is not on screen when the Muse page loads), and the isolation test failing when a bad import is planted.
**Not checked:** a real Ollama; a real browser (the sign-in pop-up and the slide-over are the riskiest parts); anything about the real Muse.

**Mistakes, and what they cost:**
- I built a side-by-side Muse and dashboard first, and a live-model adapter for Meta's API, before the user had said what the demo was supposed to show. The user caught it ("it looks the same"). Cost: a round of work that was mostly thrown away.
- I misread the direction of the integration: I proposed Muse handing context to the tool, when the user's steps had the tool giving Muse context.
- The user chose a scripted mock, and I didn't make clear that this meant no LLM at all, which is why the demo looked unchanged.
- I deleted the old dashboard UI before saving it and had to recover it from the previous zip.
- The Vite config used `__dirname`, which doesn't exist in an ES-module project.
**Lesson:** when the user says "it looks the same," ask what a viewer should be able to see that they couldn't before, then build only that.

---

## 2026-12-03: shareable run instructions and a PowerShell launcher

**Asked:**
> Can you give me a summary of the backend architecture?

then, after a clarification that the connector sits between Muse and the shared calendar (not between Muse and the dashboard):

> Ok great! Help me export a shell script and written instructions for how anyone else can run the demo. One file should be the powershell script. The other should be a README with very clear instructions of what dependencies are required to run the project and what to do to get the demo working.

**AI did:** wrote `run-demo.ps1` and `README-DEMO.md` (dependencies in a table with how to check each, a three-step quick start, what the script does, every option, the demo script, Ollama setup, a troubleshooting table, what is real versus simulated, and what was and wasn't tested). Checked each dependency's real Node requirement from its package metadata (Vite needs 18 or 20+, so Node 19 gets a warning). Added D42 and D43.

**Checked how:** downloaded PowerShell 7.7 into the sandbox and ran the script through 11 scenarios: parse check, ASCII-only check, the happy path (then fetched the page and sent Muse a message), busy port, wrong folder, Node 16, no Node, missing packages with `-SkipInstall`, Ollama running with models, running without models, a missing `-Model`, installed but stopped, not installed, `-PullModel` with and without a working `ollama`, `-Model` actually reaching the app, and `-RunChecks`. Then re-read every claim in the README against the code.
**Not checked:** Windows, and Windows PowerShell 5.1 (the built-in one). A real Ollama. Whether the README is clear to someone who has never seen the project: the best test is giving it to one person and watching where they get stuck.

**Mistakes and findings:**
- Checking the README's claim about what the fixtures handle exposed a real bug: they answered "2 hour buffer around flights" with the canned 1-hour rule. Fixed (D43), with tests.
- Two test-harness slips of mine (a `pkill` pattern that matched my own shell, and backgrounding a command that held my variables) cost a few reruns. Neither affected the product.
