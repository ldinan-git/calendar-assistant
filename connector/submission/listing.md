# Directory listing packet (draft, NOT submitted)

For Meta's Muse Connector Platform (muse.ai/platform). **Nothing here has been submitted.** The form fields below come from a third party's write-up of the form; Meta's own page is reported to be sparse, and no fees, review timeline, or developer terms were published when I checked. Reported review stages: risk assessment, tool review, end-to-end QA. Reported extras: business verification and a data processing questionnaire. Approval is not guaranteed.

Items marked **[TODO]** need a real value before submitting. A class project probably cannot satisfy business verification, so treat this as documentation of what a submission would contain.

## Step 1: Overview

| Field | Value |
|---|---|
| Connector name | calendar-agent |
| Company or developer | **[TODO: your name or organization]** |
| Product website | **[TODO: public HTTPS page that explains the product in one screen]** |
| Example prompts | "Set up 45 minutes with Jake this week." / "Priya invited me Wednesday at 2. Should I accept?" / "When you see a flight, add an hour buffer warning." |
| Icon (512x512 PNG or SVG) | `icon.svg` |
| Accepts payments | No |
| Contact name / work email | **[TODO]** |
| Support email or URL | **[TODO: a contact you actually monitor]** |
| Privacy policy URL | **[TODO: host `privacy-policy.template.md` after review]** |
| Terms of service URL | **[TODO: host `terms.template.md` after review]** |

## Step 2: Technical specs

| Field | Value |
|---|---|
| Connection type | Existing MCP server |
| Endpoint | **[TODO: public HTTPS URL of /mcp]** |
| Documentation | `documentation/11-muse-connector.md`, `connector/samples/mcp-handshake.md` |
| Authentication offered by the form | API key, OAuth with PKCE, other. **This sample supports a static bearer key only.** OAuth with PKCE is the likely requirement for a multi-user product |
| Access requirements | One user per key in this sample. A real product needs per-user sign-in and per-user data |

## Step 3: Review readiness checklist

Compiled from third-party advice on what reviewers check. None of it is an official rubric.

- [ ] Live product on a custom domain with valid HTTPS (not localhost, not staging)
- [ ] Privacy policy and terms at public URLs that describe the real data practices
- [ ] Support contact that is monitored
- [ ] Documentation a reviewer can follow without an account, up to the auth step
- [ ] Self-serve key issuance or OAuth sign-up
- [ ] Test credentials for the reviewer, clearly labeled (see `reviewer-notes.md`)
- [ ] A demo of the connector working through Muse (**not possible without Muse access**)
- [ ] Tool descriptions written as documentation; structured errors; JSON results

## Draft answers for a data processing questionnaire

Accurate for **this sample**. A real deployment must re-answer every line.

| Question | Answer |
|---|---|
| What user data does the connector access? | Calendar events (titles, times, attendees) for the connecting user, and free/busy blocks for named teammates. Teammate event titles are never accessed or returned |
| What does it store? | Facts the user teaches it (for example "Jake is a partner"), ratings the agent writes for events, proposals, and an audit log of tool calls. **In this sample, all in memory; lost on restart** |
| Retention | None beyond process lifetime in the sample. A real deployment needs a stated retention period and deletion on disconnect |
| Used for model training? | No. The connector calls no model |
| Shared with third parties? | No |
| Can it change the user's calendar? | Not directly. No tool can create, move, or delete events. `propose_meeting` creates a proposal; changes apply only when the user approves in a separate browser page |
| Can the agent approve its own proposal? | No. Approval is an HTTP endpoint that is not exposed as a tool |
| Audit trail | Every tool call, error, and approval is logged (`GET /audit`, key required) |
| Known gaps | No rate limiting, no OAuth, no per-user isolation, approval links are unguessable URLs without user login, no persistence |
