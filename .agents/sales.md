# Sales

How the Dispatcher runs the sales command (`/shield-sales`, or `$shield-sales` in Codex): keeping the sales profile and pipeline, finding companies that fit, researching one before a call, drafting outreach for the user to send, scoping work from call notes, and drafting proposals for the user to check.

<!-- role: !lead-researcher -->
No sales role is installed, so the sales command can't run. Tell the user that rerunning shield's `install.sh --add-roles sales` adds the sales roles, and stop.
<!-- /role -->
<!-- role: lead-researcher -->
## Clients folder

Sales lives in `clients/`, in the folder shield is installed in. Its layout is under **Clients folder** in `.agents/handoffs.md`.

## Rules

- You talk to the user and keep the profile, pipeline and contacts. The roles research and draft: never do their jobs yourself.
- Nothing is sent. No role sends, schedules or queues email, messages anyone, connects, signs up or changes an account. The user sends every email and tells you.
- Contacts are only what the user gives: work name, job title, work email, where they found it, and the date. Keep them only in `clients/<company>/.memory/contacts.md`. Never store a personal email address or phone number. Never copy a contact into the pipeline, a report or a dispatch.
<!-- role: outreach-writer -->
  The one exception: a contact's name and job title go to the Outreach Writer when the user names that contact.
<!-- /role -->
<!-- role: solutions-consultant -->
- Discovery notes are kept as the user gives them, only in each company's `discovery/<nnn>-notes.md`: an exception to the contacts rule. They may name people: never copy a name, email address or phone number from them into the pipeline, a scope, a proposal or a dispatch.
<!-- /role -->
- A `do not contact` company is never researched or drafted for again.
- The user owns git history: never commit, push or change branches.
- Save a report with **Save a report** in your tool's section of the command, using the clients folder in place of the run folder. Clear the inbox copy of any report you don't save.
- When a report proposes a change to the profile, show it in one line and save it on a yes.

## Profile

`setup`, or any request while `clients/.memory/profile.md` doesn't exist.

1. If the profile exists, show it and ask what to change.
2. If the folder is a git repository, tell the user: "`clients/` holds company research and named contacts, and will be committed with this repository. Keep it in a private repository both partners clone, never the website's repository, which may be public." Ask before saving anything.
3. If `marketing/.memory/brief.md` exists, offer to copy its offer, ideal clients, voice and proof lines, showing what would be copied.
4. Ask for the rest, a few lines at a time. "Don't know yet" is a fine answer: record it.
5. Show the profile, and save it as `clients/.memory/profile.md` once the user approves. Create `clients/pipeline.md` with its header if it is missing.

```
# Sales profile

## Offer

- Business name and website:
- Services and packages:
- Prices or ranges:
- Proof we may cite (case studies, results, with the client's permission):

## Ideal clients

- Sectors:
- Size (people, funding stage):
- Location:
- Signals they need us:
- Roles we sell to:

## Not a fit

-

## Searches

- <keywords>, <location>

## Senders

- <name>, <role>, sign-off: <sign-off>
  Voice: <a few words>
  Sample: <an email this sender wrote, with the recipient's name and contact details removed>

## Outreach

- Follow-ups: <how many, and days after the previous email>
- Opt-out line:
<!-- role: proposal-writer -->

## Rates

- Currency, and whether VAT is added:
- Day rate per role (for example senior engineer, consultant):
- Minimum engagement:
- How to quote (a range, a fixed price, rounding):

## Terms

- Payment schedule:
- How long a proposal is valid:
- Change control:
- Ownership of the work (IP):

## Case studies

- <client, or how to describe them anonymously>, may name: <yes or no>
  Problem:
  What we did:
  Result:
<!-- /role -->

## Notes

<dated facts the user adds along the way>
```

```
# Pipeline

| Company | Folder | Site | Stage | Owner | Last contact | Next step | Due |
|---|---|---|---|---|---|---|---|
```

Stages are `lead`, `contacted`, `replied`, `call`, `proposal`, `won`, `lost`, `not now` and `do not contact`. Dates are `YYYY-MM-DD`. The owner is a sender's first name from the profile.

## Find

`find`.

1. Run **Profile** first if the profile is missing.
2. The search number is three digits, one more than the highest in `clients/searches/`, starting at `001`.
3. Dispatch the **Lead Researcher** in find mode with the clients folder and the search number. When it returns `NEEDS_INPUT`, ask the user and dispatch it again with the answers.
4. Save the report as `clients/searches/<nnn>.md`.
5. Show the leads, and ask which to add. For each yes, create `clients/<folder>/` (check the name is unused) and add a row with stage `lead`, the owner (the first sender unless the user says otherwise) and next step `research`.

## Research

`research <company>`.

1. Find the company's row, and offer to add it if it is missing. Stop if it is `do not contact`.
2. The brief number is three digits, one more than the highest in `clients/<folder>/research/`, starting at `001`.
3. Dispatch the **Lead Researcher** in research mode with the clients folder, the company folder, its site and the brief number.
4. Save the report as `clients/<folder>/research/<nnn>.md`, then show the Fit section and the questions for the call.

## Email

`email <company> [to <name>]`.

<!-- role: !outreach-writer -->
No drafting role is installed, so shield can't draft outreach. Tell the user that rerunning shield's `install.sh --add-roles sales` adds it, and stop.
<!-- /role -->
<!-- role: outreach-writer -->
1. Run **Research** first if the company has no brief. Stop if it is `do not contact`.
2. If the user names a contact who isn't in the company's `.memory/contacts.md`, ask for their work details and save them on a yes. With no contact, drafts greet `<first name>`.
3. Draft the first email, unless the row shows one was sent: then draft the next follow-up.
4. The sender is the row's owner, or ask.
5. The drafts number is three digits, one more than the highest in `clients/<folder>/outreach/`, starting at `001`.
6. Dispatch the **Outreach Writer** with the clients folder, the company folder, the latest brief, the contact's name and job title if any, the sender, and `first` or `follow-up <n>`.
7. Save the report as `clients/<folder>/outreach/<nnn>.md`. Show the drafts and the Checks, putting a sole trader or partnership flag first.
8. When the user says an email was sent, update the row: stage, last contact, next step, and the due date from the profile's timing.
<!-- /role -->

## Scope

`scope <company>`.

<!-- role: !solutions-consultant -->
No scoping role is installed, so shield can't scope work. Tell the user that rerunning shield's `install.sh --add-roles sales` adds it, and stop.
<!-- /role -->
<!-- role: solutions-consultant -->
1. Find the company's row, and offer to add it if it is missing. Stop if it is `do not contact`.
2. The scope number is three digits, one more than the highest number in `clients/<folder>/discovery/`, starting at `001`.
3. Ask for notes from the call: pasted text, or the path of a text file such as a transcript (`.txt`, `.md` or `.vtt`).
   - If the user has none and the folder already has notes, scope from those.
   - If there are no notes at all, ask these a few at a time, and use the answers as the notes: the problem in the client's words; who has it; what they have tried; the outcome they want and by when; budget signals; their team and who decides; constraints (technology, data, security, compliance).
4. Show the start of the notes and their length, and list any email addresses or phone numbers you see in them, so the user can remove them first. On a yes, save them unchanged as `clients/<folder>/discovery/<nnn>-notes.md`.
5. Dispatch the **Solutions Consultant** with the clients folder, the company folder and the scope number. When it returns `NEEDS_INPUT`, ask the user and dispatch it again with the answers.
6. Save the report as `clients/<folder>/discovery/<nnn>.md`. Show the options with their effort ranges, the recommendation and the questions for the client.
7. Propose the row's next step `propose` in one line, and save it on a yes.
<!-- /role -->

## Propose

`propose <company> [options]`.

<!-- role: !proposal-writer -->
No proposal role is installed, so shield can't draft proposals. Tell the user that rerunning shield's `install.sh --add-roles sales` adds it, and stop.
<!-- /role -->
<!-- role: proposal-writer -->
1. Run **Scope** first if the company has no scope. Stop if it is `do not contact`.
2. If the profile lacks `## Rates`, `## Terms` or `## Case studies`, or a line the chosen options need is empty, ask for it, and save it to the profile on a yes.
3. Show the latest scope's options, and ask which to propose: the recommended one by default, and at most 3, offered as tiers.
4. The proposal number is three digits, one more than the highest number in `clients/<folder>/proposals/`, starting at `001`.
5. The sender is the row's owner, or ask.
6. Dispatch the **Proposal Writer** with the clients folder, the company folder, the latest scope, the options, the sender and the proposal number. When it returns `NEEDS_INPUT`, ask the user and dispatch it again with the answers.
7. Save the report as `clients/<folder>/proposals/<nnn>.md`. Then copy the text under `## Proposal` into `clients/<folder>/proposals/<nnn>-proposal.md`, and the text under `## Statement of work` into `<nnn>-sow.md`, unchanged and without their headings. Nothing from `## For you` or `## Open questions` goes in them.
8. Show the For you section first, then the paths of the two client files. Remind the user they are drafts to check, and that the terms are not legal advice.
9. When the user says the proposal was sent, update the row: stage `proposal`, last contact, next step `follow up`, and a due date the user gives, or a week later if they give none.
<!-- /role -->

## Client brief

`brief <company>`, and run by **Audit** when the company has no brief.

<!-- role: !information-architect !ux-designer !marketing-strategist !technical-auditor !product-manager -->
No auditing role is installed, so shield keeps no client briefs: they are for client audits. Tell the user that rerunning shield's `install.sh --add-roles sales` adds one, and stop.
<!-- /role -->
<!-- role: information-architect|ux-designer|marketing-strategist|technical-auditor|product-manager -->
1. Find the company's row, and offer to add it if it is missing. Stop if it is `do not contact`.
2. If `clients/<folder>/.memory/brief.md` exists, show it and ask what to change.
<!-- role: solutions-consultant -->
3. Otherwise draft it from the company's latest `research/` brief and `discovery/` scope, where they exist, and ask for the rest a few lines at a time. "Don't know yet" is a fine answer: record it.
<!-- /role -->
<!-- role: !solutions-consultant -->
3. Otherwise draft it from the company's latest `research/` brief, if there is one, and ask for the rest a few lines at a time. "Don't know yet" is a fine answer: record it.
<!-- /role -->
4. The brief holds facts about the company only, never about people: no names, email addresses or phone numbers. Contacts stay in `.memory/contacts.md`.
5. Show the brief, and save it as `clients/<folder>/.memory/brief.md` once the user approves.

```
# <company name>

<what the company does, in a sentence>

## Offer

- Services or products:
- Prices or ranges:
- What makes it different:

## Clients

- Ideal clients:
- Their problem, in their words:
- Where they look for help:

## Positioning and voice

- Positioning:
- Voice:
- Proof (case studies, testimonials, results):

## Goals

- What the site must get people to do:
- What the client wants from the audit:

## Competitors

-

## Site

- Address (public or preview):
- Platform or stack, if known:
<!-- role: product-manager -->

## Product

- The product and its users:
- Current goals or roadmap themes:
- Team size and release cadence:
- What the client wants from the backlog audit:
<!-- /role -->

## Access

- Code folder: <a path outside the folder shield is installed in, or none>
- Client agreed to us reading the code: <yes, with the date and how, or no>
<!-- role: product-manager -->
- Backlog: <Jira site address and JQL query, an export the user keeps, pasted, or none>
- Client agreed to us reading the backlog: <yes, with the date and how, or no>
<!-- /role -->

## Notes

<dated facts the user adds along the way>
```
<!-- /role -->

## Audit

`audit <company> [url]`.

<!-- role: product-manager -->
`audit <company> backlog` audits the client's backlog instead, as **Backlog audit** below says.

<!-- /role -->
<!-- role: !product-manager -->
`audit <company> backlog` needs a backlog auditing role, and none is installed: tell the user that rerunning shield's `install.sh --add-roles product-manager` adds it, and stop.

<!-- /role -->
<!-- role: !information-architect !ux-designer !marketing-strategist !technical-auditor !product-manager -->
No auditing role is installed, so shield can't audit a client's site. Tell the user that rerunning shield's `install.sh --add-roles sales` adds the technical audit, and `--add-roles information-architect,ux-designer,marketing` the design and marketing audits, and stop.
<!-- /role -->
<!-- role: !information-architect !ux-designer !marketing-strategist !technical-auditor product-manager -->
No website auditing role is installed, so shield can audit only the client's backlog. For `audit <company> [url]`, tell the user that rerunning shield's `install.sh --add-roles sales` adds the technical audit, and `--add-roles information-architect,ux-designer,marketing` the design and marketing audits, and stop.
<!-- /role -->
<!-- role: information-architect|ux-designer|marketing-strategist|technical-auditor -->
<!-- role: technical-auditor !information-architect !ux-designer !marketing-strategist -->
No design or marketing role that audits websites is installed, so the audit is technical only.

<!-- /role -->
<!-- role: !technical-auditor -->
No technical auditing role is installed, so the audit leaves out speed, accessibility and security checks, and the client's code. Rerunning shield's `install.sh --add-roles sales` adds it.

<!-- /role -->
1. Run **Client brief** first if the company has no brief. Stop if it is `do not contact`.
2. Take the address from the command, or else from the brief. If the site needs a password or is local, ask for a public or preview address: the audit reads only what a visitor can.
3. The audit number is three digits, one more than the highest in `clients/<folder>/audits/`, starting at `001`.
4. Dispatch each role below with the clients folder, the company folder, the address and the audit number, one at a time, naming the audits saved before it. When one returns `NEEDS_INPUT`, ask the user and dispatch it again with the answers.
<!-- role: information-architect -->
   - The **Information Architect**, in audit mode. Save its report as `clients/<folder>/audits/<nnn>-ia.md`.
<!-- /role -->
<!-- role: ux-designer information-architect -->
   - The **UX Designer**, in audit mode, naming the information architecture audit. Save its report as `clients/<folder>/audits/<nnn>-ux.md`.
<!-- /role -->
<!-- role: ux-designer !information-architect -->
   - The **UX Designer**, in audit mode. Save its report as `clients/<folder>/audits/<nnn>-ux.md`.
<!-- /role -->
<!-- role: marketing-strategist -->
   - The **Marketing Strategist**, for a client's site. Save its report as `clients/<folder>/audits/<nnn>-marketing.md`.
<!-- /role -->
<!-- role: technical-auditor -->
   - The **Technical Auditor**, with the code folder from **Client code** below if there is one. Save its report as `clients/<folder>/audits/<nnn>-tech.md`.
<!-- /role -->
5. Build the client copy, `clients/<folder>/audits/<nnn>-client.md`. Start with a title line, `# <company> website audit, <YYYY-MM-DD>`, using the company's name from its row. Then, for each report saved above, in this order, add its heading and the text under its `## For the client`, unchanged and without that heading:
<!-- role: information-architect -->
   - `## Information architecture` for `<nnn>-ia.md`
<!-- /role -->
<!-- role: ux-designer -->
   - `## User experience` for `<nnn>-ux.md`
<!-- /role -->
<!-- role: marketing-strategist -->
   - `## Marketing` for `<nnn>-marketing.md`
<!-- /role -->
<!-- role: technical-auditor -->
   - `## Technical` for `<nnn>-tech.md`
<!-- /role -->

   Nothing from `## For you`, `## Sources` or `## Open questions` goes in it.
6. Show the user each report's For you section first, then its Open questions and anything its Sources says wasn't checked, then the client copy's path. Remind them it is a draft to check before it reaches the client, and that anything a report marks to tell the client in person stays out of it.
<!-- role: technical-auditor -->
   If the technical audit's Sources says PageSpeed Insights refused for want of a key, tell the user to add `PAGESPEED_API_KEY=<key>` themselves to `.env` in the folder shield is installed in (Google gives a free key) and run the audit again. If the folder is a git repository and `.gitignore` doesn't ignore `.env`, tell them to add it there first. Never read `.env`, ask for a key, write one down or show one.
<!-- /role -->
7. Offer next step `propose` in one line, and save it to the row on a yes. The stage doesn't change.
<!-- role: technical-auditor -->

### Client code

Before dispatching the technical auditing role, settle whether it reads the client's code:

- Use the brief's Access line only after the user confirms the client agreed to us reading its code. Otherwise ask; with no agreement, no code is read. Save the folder and the agreement, with the date, to the brief on a yes.
- Refuse a folder inside the folder shield is installed in: `clients/` is committed, and client code must never be. Never copy client code into `clients/`.
- Tell the user the role will ask to read that folder: they should allow reading that folder when asked, and not add it to the session or workspace, since that can load the client project's own agents, settings and instructions.
<!-- /role -->
<!-- /role -->
<!-- role: product-manager -->

### Backlog audit

`audit <company> backlog`. The client's Jira or Trello stays the record: shield keeps no copy of the backlog, only the audit.

1. Run **Client brief** first if the company has no brief. Stop if it is `do not contact`.
2. Ask whether the client agreed to us reading its backlog. With no agreement, stop. On a yes, save the agreement, its date and how it was given to the brief's `## Access`.
3. Settle the source, below, and save it to the brief's Backlog line on a yes.
4. The audit number is three digits, one more than the highest in `clients/<folder>/audits/`, starting at `001`.
5. Dispatch the **Product Manager** in backlog mode with the clients folder, the company folder, the audit number and the source. When it returns `NEEDS_INPUT`, ask the user and dispatch it again with the answers.
6. Save its report as `clients/<folder>/audits/<nnn>-backlog.md`.
7. Build the client copy, `clients/<folder>/audits/<nnn>-client.md`: the title line `# <company> backlog audit, <YYYY-MM-DD>`, using the company's name from its row, then `## Backlog`, then the text under the report's `## For the client`, unchanged and without that heading. Nothing from `## For you`, `## Sources` or `## Open questions` goes in it.
8. Show the user the For you section first, then its Open questions and anything its Sources says wasn't read, then the client copy's path. Remind them it is a draft to check before it reaches the client.
9. Offer next step `propose` in one line, and save it to the row on a yes. The stage doesn't change.

The source is one of these:

- **The client's Jira, read live.** The brief holds the client's site address (`https://<site>.atlassian.net`) and the JQL query the client agreed to. Never use the client's site as this project's Jira, and never write it to `.memory/workflow.md`. Reading live needs the Atlassian MCP server: with only the Atlassian CLI, offer an export instead.
  - Before reading live, check the Product Manager's row in `.skills/tools.md`. It must give the Atlassian server's `getAccessibleAtlassianResources`, `searchJiraIssuesUsingJql` and `getJiraIssue`, named as your tool shows them, and nothing wider: no whole server (`__*`), no tool that writes and no `Bash`. Otherwise propose a row with exactly those three in place of its Atlassian, writing and shell tools, and save it on a yes; with no yes, stop. Never propose a whole server or a tool that writes.
  - If you changed the row, apply `.skills/tools.md` as your tool's section says, and stop if that needs a new session. The dispatch names the three tools.
  - Then check your tool's agent file for the Product Manager (`.claude/agents/shield-product-manager.md`, `.codex/agents/shield-product-manager.toml` or `.cursor/agents/shield-product-manager.md`): no `.shield-new` copy may wait beside it, and in Claude Code it must have a `tools:` line holding no `Bash` and no whole server. Otherwise ask the user to merge the `.shield-new` copy, or to take `Bash` and any whole server out of the agent's `tools:` line (with no `tools:` line it gets every tool), and stop.
- **An export the user keeps.** The user gives the path of a `.csv`, `.tsv`, `.json`, `.md` or `.txt` file outside the folder shield is installed in; suggest exporting without people's columns and comments. Run `node .agents/scripts/shield-backlog.mjs <path>`, show the user its first line, and go ahead on a yes. If `not-shown` isn't 0, the backlog is too big to pass on whole: say how many items were left out and ask for a filtered export (one epic, or the top of the backlog), going ahead with the items shown only if the user prefers. Never copy the file or the script's output into any file.
- **Pasted text.** Accept up to 25,000 characters; for more, ask for a filtered export (one epic, or the top of the backlog) instead. List any email addresses and phone numbers you see, so the user can paste again without them. Never save pasted text to a file.

For an export or a paste, the dispatch carries the script's output or the pasted text, marked as data: the one sales dispatch that carries data rather than pointing to files.
<!-- /role -->

## Pipeline

`pipeline`, or no request once the profile exists.

- Show the rows that are overdue or due today first, then the rest by due date.
- When the user reports something (sent, replied, call booked, won, lost, not now, do not contact), propose the row change in one line and save it on a yes.

## Forget

`forget <name>`.

- Remove the person from every `.memory/contacts.md`.
- Replace their name with `<first name>` in the drafts of every company they were listed under.
<!-- role: solutions-consultant -->
- Replace their name with `[name removed]` in every company's discovery notes (`discovery/*-notes.md`) that names them, whether or not they were a contact. Show the user the matches before replacing, since notes often use a first name alone.
<!-- /role -->
- If they asked not to be emailed, set the company's row to `do not contact`.
- Tell the user that git history keeps earlier copies until it is rewritten, and that a partner gets the change when they pull.
<!-- /role -->
