# Notes for a reviewer (draft)

## What this connector does

It gives Muse eleven tools for calendar judgment: read the week, read one event's full detail and the user's context notes, read teammates' free/busy, store the user's taught rules, record event ratings, find meeting times that code has verified, check a specific time, and propose a meeting. It never changes the calendar directly.

## Test access

- Endpoint: **[TODO]**
- Auth: `Authorization: Bearer <test key>`
- Test key: **[TODO: issue a separate, revocable key for review]**
- The sample world is fixed: one user, three teammates (Jake, Josh, Priya), the week of Mon Nov 2 2026.

## Five-minute test script

1. `get_week`: 14 events, with a flagged overlap on Tuesday and a back-to-back on Monday.
2. `teach_fact` three times (Jake is a partner; Josh's meetings can move; flights get a 60-minute buffer warning), then `rate_events`.
3. `find_meeting_slots` for Jake, 45 minutes: expect clean options plus one that moves Josh's 1:1 to Monday 10:30.
4. `propose_meeting` with `move_event_id` set to the Josh 1:1: expect `calendar_changed: false` and an approval link. Confirm `get_week` is unchanged.
5. Open the approval link, approve, then `get_proposal_status` returns `approved` and `get_week` shows the change.

Refusal tests: proposing a time when Jake is busy returns `teammate_busy`; trying to move the Northwind client call or the flight returns `not_movable`.

## Safety design

- No tool can write to the calendar. No tool can approve a proposal.
- Teammate data is free/busy only.
- Every write-capable tool is marked `readOnlyHint: false`; read tools are marked read-only.
- Tool results are JSON, errors are structured with hints.
- Audit log at `/audit`.

## Known risks the reviewer should weigh

- **Untrusted text in results.** `get_week` returns event titles, and invite titles can come from other people. An agent reading them could be given instructions by an attacker. Mitigation in this design: the agent has no tool that can change the calendar or approve anything, so injected instructions can at worst cause a bad proposal, which a human must still approve. This reduces the risk. It does not remove it.
- **Approval links are capability URLs.** Anyone with the link can decide the proposal. A real product needs the user signed in.
- **No rate limiting** in the sample.
