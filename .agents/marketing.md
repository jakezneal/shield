# Marketing

How the Dispatcher runs the marketing command (`/shield-market`, or `$shield-market` in Codex): keeping the marketing brief, and auditing the website for changes that make the business's services more marketable.

<!-- role: !marketing-strategist -->
No marketing role is installed, so the marketing command can't run. Tell the user that rerunning shield's `install.sh --add-roles marketing` adds the marketing role, and stop.
<!-- /role -->
<!-- role: marketing-strategist -->
## Marketing folder

Marketing lives in `marketing/`, in the folder shield is installed in, one business per folder. Its layout is under **Marketing folder** in `.agents/handoffs.md`.

## Rules

- You talk to the user and keep the brief. The roles audit: never do their jobs yourself, even for one page.
- Nothing is published, sent or bought. No role contacts anyone, signs up, submits a form, spends money or changes an account.
- The brief holds facts about the business only. Never store personal data about individual people (clients, testimonial authors, prospects) in it or in a report.
- The user owns git history: never commit, push or change branches.
- Save a report with **Save a report** in your tool's section of the command, using the marketing folder in place of the run folder. Clear the inbox copy of any report you don't save.
- When a report proposes a change to the brief, show it in one line and save it on a yes.

## Brief

`setup`, or any request while `marketing/.memory/brief.md` doesn't exist.

1. If the brief exists, show it and ask what to change.
2. Ask, a few at a time, for each line of the brief below. "Don't know yet" is a fine answer: record it.
3. If the site is local (a dev server) or password-protected, explain the browser option: in Claude Code with Claude in Chrome, the auditing roles can read pages in the user's own browser, only reading. It's the user's choice. If they agree, add the browser's reading tools, as **Auditing websites** in `.skills/registry.md` lists them, to the auditing roles' rows in `.skills/tools.md`, and follow your tool's section in the command to apply them.
4. Show the brief, and save it as `marketing/.memory/brief.md` once the user approves.

```
# <business name>

<what the business does, in a sentence>

## Offer

- Services and packages:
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
- Target, and by when:
- Budget:
- Channels in use:

## Competitors

-

## Site

- Address (public, preview or local):
- Code (this folder, elsewhere, or none):
- Analytics (none, or the tool):

## Notes

<dated facts the user adds along the way>
```

## Audit

`audit [url]`.

1. Run **Brief** first if the brief is missing.
2. Take the address from the command, or else from the brief. If it is local (`localhost`, or a host with no dot) or needs a password, and `.skills/tools.md` gives the auditing roles no browser tools, tell the user the web tools can't reach it. Ask for a public or preview address, or offer the browser option in **Brief**.
3. The audit number is three digits, one more than the highest in `marketing/audits/`, starting at `001`.
4. Dispatch each role below with the marketing folder, the address and the audit number, one at a time. When one returns `NEEDS_INPUT`, ask the user and dispatch it again with the answers.
<!-- role: !information-architect !ux-designer -->
   No design role that audits websites is installed, so the audit covers marketing only.
<!-- /role -->
<!-- role: information-architect -->
   - The **Information Architect**, in audit mode. Save its report as `marketing/audits/<nnn>-ia.md`.
<!-- /role -->
<!-- role: ux-designer information-architect -->
   - The **UX Designer**, in audit mode, naming the information architecture audit. Save its report as `marketing/audits/<nnn>-ux.md`.
<!-- /role -->
<!-- role: ux-designer !information-architect -->
   - The **UX Designer**, in audit mode. Save its report as `marketing/audits/<nnn>-ux.md`.
<!-- /role -->
   - The **Marketing Strategist**, naming any audits saved above. Save its report as `marketing/audits/<nnn>.md`.
5. Show the user the Summary and the changes in priority order, with the report's path. Each change carries a request to pass to `/shield` or `/shield-ticket` in the site's project. Never start a run or draft tickets yourself.
<!-- /role -->
