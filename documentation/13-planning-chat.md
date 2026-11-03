# The planning chat (before the build)

The project was worked out in a separate chat on claude.ai before any code was written in Claude Code. This file records what that chat was, what it decided, my own annotations on it, and what carried into the build. The chat itself is kept as evidence:

**`documentation/evidence/Chat1_General_Claude_Chat_Annotated.pdf`** (20 pages, exported from the shared chat, with 8 of my own annotations)

## When it happened, and what the evidence does and doesn't show

**My account:** the theorizing (the design discussion in the first half of the chat) was done the week before I started building in Claude Code on 2026-10-29. The chat then continued into the build: Claude wrote the first version, I created the GitHub repo, and the chat ended when I moved to Claude Code.

**What the files can show:**

| Evidence | What it shows | What it does **not** show |
|---|---|---|
| The PDF's page footer: "10/30/26, 11:41 AM" and the share link `https://claude.ai/share/89a43f0c-91b7-44a2-9bf6-e43882812bf9` | The chat is a real shared conversation, and the PDF was printed on 2026-10-30 | When each message was written. The footer is the **print** time, which is after the build began, not the date of the conversation |
| PDF metadata | Created 2026-10-30; edited 2026-11-01 (my annotations were added then) | The conversation dates |
| Git commit `bb21b93` ("Initial commit"), dated **2026-10-29 09:06 CDT** | The chat's last steps (creating the repo and pushing the first commit) had happened by the morning of 2026-10-29. The Claude Code session began about 16 minutes later | That the earlier part of the chat was a week earlier |
| `01-conversation-log.md` | A turn-by-turn record of this chat, written by the AI at the end of it | Dates. Its line "Date of this session: 2026-10-29" was the AI's assumption and has been corrected |

**Gap to close:** nothing in the PDF dates the first messages. The simplest proof of the "week before" is a screenshot of the claude.ai chat list (or the chat's own timestamps in the app) showing the conversation's date. If I add it, it goes in `documentation/evidence/` and is referenced here.

## What the chat decided, in order

Page numbers refer to the PDF.

| Pages | What happened | Where it ended up in the build |
|---|---|---|
| 1 to 2 | I asked whether a teammate's calendar can be pulled (free/busy). Claude explained Google's freeBusy and Microsoft Graph `getSchedule`, and that a tool like this is "a few weeks for one developer" with the hard parts being OAuth, sync, privacy and trust | Free/busy and Graph-shaped data: `src/data/graph`, `lib/graph.js` |
| 2 to 3 | I said it "doesn't need to be real" and described the assistant I wanted (many calendars, intelligent priority, "Jake is a partner", suggest meeting times with buffers). Claude proposed: code does the facts, the LLM does judgment | D5 in `06-decisions.md`: code owns facts, the model owns judgment |
| 3 | Claude proposed hardcoded priority scores (partner +50, client +30). I asked whether this is a backend knowledge base with an LLM on top | Not built. This was the point I redirected |
| 4 to 5 | **I pushed back: "I also want to be able to say 'Jake is a partner' and store it somewhere. This is meant to be AI-enabled, not rules-based."** Claude moved to a memory layer: the LLM extracts a structured fact, and the facts go into every prompt | D3; the knowledge base; the `extract` prompt |
| 5 to 6 | I asked whether facts could be stored as JSON created by an LLM. Claude described structured extraction, with `source_text`, ids, contradictions and validation | `03-fact-schema.md`; `validate.js` |
| 6 to 7 | I tried "Josh is a team member who is my friend, anything with him can be rescheduled". This led to splitting **priority** from **flexibility** and to the "who do I bump?" scenario | D4; the bump logic; Josh later became Alyssa |
| 7 to 8 | I described the interface: a calendar, a prompt box, option cards, and sending from a chosen email. Claude suggested a simulated send with an Approve step | Simulated booking and the Booked card |
| 8 to 9 | I asked for rules like "when you see a flight, add an hour buffer warning". Claude produced the `buffer_rule` schema (60 before, 60 after, severity "warning") | The soft holds. Note this exact rule is the one later repeated in the demo script |
| 9 to 10 | I checked the scope ("a class project, no real integration") and asked whether to move to Claude Code. Claude said to build a first version in the chat and move later | The tool choice, and the switch on pages 18 to 19 |
| 10 to 11 | Claude built a one-file React prototype called "Margin" (with the caveat that it hadn't been run) | The seed of the repo |
| 11 to 14 | I said I'm a software engineer and wanted real code, a `/responses` folder of hardcoded responses, a `/documentation` folder to show the AI process, and a `/summary` tab. Claude built a Vite + React project, tested it through its own scripts, and wrote a conversation log | The initial commit `bb21b93` |
| 15 to 18 | The repo: Claude couldn't write to my computer, the GitHub connector got a 403 on creating a repo, so I created `calendar-assistant`, and Claude walked me through the git commands. I pushed it | `origin` is `ldinan-git/calendar-assistant` |
| 18 to 19 | I asked whether to switch to Claude Code. Claude said yes and suggested first tasks: run and click through the demo, rename the project, add a `CLAUDE.md`, work on separate branches, and document the switch | The next phase: this repo's history from `2369938` on |

## My annotations on the PDF, verbatim

These are the eight notes I added to the PDF (typed over the pages). They are my reasoning at the time.

1. **p.3:** "Here I direct the text to focus on functionality rather than a 'real' API from Gmail or Outlook. This makes the project more manageable, and it focuses on using AI rather than technical infrastructure."
2. **p.4:** "Here I make sure the AI knows I do not want something that is rules-based. This distinctly calls out the difference between 'AI' and 'deep learning', as discussed in class."
3. **p.5:** "Here I theorize a data structure with the input from Claude"
4. **p.6:** "Here I give an example of a way the LLM-powered knowledge base can be used to document real-world context"
5. **p.7:** "This example shows how AI can help directly with scheduling"
6. **p.9:** "Here I confirm the scope of the project. This is meant to be a class project, not a full startup, so I wanted to confirm the work was reasonable."
7. **p.10:** "Here I question Claude about the best tool to use. This is critical to effectively building the prototype"
8. **p.18:** "Here I get the project started with all of the necessary artifacts to send to Claude Code."

## What I steered in this chat

- **Scope:** real calendar integration was dropped in favour of hardcoded data (p.3, p.9).
- **The central design decision:** facts the user teaches the AI, instead of coded scoring rules (p.4). Everything after, including the knowledge base, the `extract` prompt and "Priya only works 8 AM to 12 PM ET", follows from this.
- **The tool:** a repo with mock responses and documentation, not just an artifact (p.11).

## What the chat got wrong or left unverified

- Claude's statement that Google requires "a security review (sometimes a paid audit)" for apps reading calendar data came from memory and was flagged as unverified in `08-ai-collaboration-notes.md`.
- The Margin prototype and the Vite project were **never run** in that chat ("I haven't opened it in a browser"). The first real run came in Claude Code.
- The GitHub connector couldn't create the repo (403). The repo was created by hand.
- Claude's p.19 suggestions were only partly followed. I started Claude Code with a new, larger brief (four features, a new cast), not the suggested rename-and-first-run tasks. No `CLAUDE.md` was created, and the project was renamed twice (Pascal, then Tessera) rather than to `calendar-assistant`. See `11-steering-log.md`.

## Where this fits

`13-planning-chat.md` (this file) is the planning. `01-conversation-log.md` is the AI's turn-by-turn record of the same chat. `11-steering-log.md` and `06-decisions.md` pick up from the moment I moved to Claude Code.
