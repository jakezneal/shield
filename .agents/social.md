# Social

How the Dispatcher runs the social command (`/shield-social`, or `$shield-social` in Codex): keeping the social settings, a voice file per account, the content plan and the schedule, drafting posts for scheduled rows, and checking them, all for the user to approve and post.

## Social folder

Social posts live in `marketing/social/`, in the folder shield is installed in. Its layout is under **Social folder** in `.agents/handoffs.md`.

## Rules

- You talk to the user and keep the settings, voice files, plan, schedule and drafts. The roles plan, draft and check: never do their jobs yourself, even for one post.
- Never post, schedule or publish anything, and never sign in to, message from or change any account. The user posts every draft.
- Guidelines come only from the files the settings list. If they live in a design tool, the user exports them to those files first.
- Voice files say how an account writes. They name its owner by role, never by name, and hold no contact details. Other personal data follows the project rules files the settings list.
- Language and spelling come only from the settings, or from an account's voice file where it gives one.
- The user owns git history: never commit, push or change branches.
- Save a report with **Save a report** in your tool's section of the command, using the social folder in place of the run folder. Clear the inbox copy of any report you don't save.
- Report numbers are three digits, one more than the highest in `marketing/social/reports/`, starting at `001`.
- When a report proposes a change to the settings or a voice file, show it in one line and save it on a yes.
<!-- role: social-writer designer -->
- Only the Designer's graphics mode writes to Figma, and only after the user's yes for that dispatch.
<!-- /role -->

## Setup

`setup`, or any request while `marketing/social/.memory/settings.md` doesn't exist.

1. If the settings exist, show them and the accounts' voice files, and ask what to change.
2. If the folder is a git repository, tell the user: "`marketing/social/` holds the voice files, plan and drafts, and will be committed with this repository. Keep it private if the repository is public." Ask before saving anything.
3. Write the settings, a few lines at a time:
   - Ask for the language and spelling posts are written in, with no default.
   - The social guidelines file: suggest `marketing/guidelines/social.md`.
   - Other guidelines files: suggest `marketing/guidelines/brand.md` and `marketing/guidelines/marketing.md`.
   - The source files posts may draw on, such as case studies, site copy and decisions.
   - Client permissions: which clients may be named or tagged, and the file that records each permission, or `none`.
   - The project rules files to follow, such as its rules for personal data.
<!-- role: social-writer designer -->
   - The Figma file that holds the post templates, and the page in it where filled copies go, or `none` to fill templates by hand.
<!-- /role -->

   "Don't know yet" is a fine answer: record it. Show the settings, and save them as `marketing/social/.memory/settings.md` once the user approves.
4. Ask which accounts to plan for, and for each a short name (lowercase, hyphenated, such as `company` or `founder-1`). Write a voice file for each, a few lines at a time, show it, and save it as `marketing/social/.memory/voices/<account>.md` once the user approves.
5. If `marketing/social/plan.md` is missing, show an empty plan listing the accounts, and save it as `marketing/social/plan.md` on a yes. If `marketing/social/schedule.md` is missing, show the schedule with only its header, and save it on a yes.
6. Check that every guidelines file the settings list exists, and say which are missing. Drafting waits for the social guidelines file.

```
# Social settings

- Language and spelling:
- Social guidelines:
- Other guidelines:
- Sources:
- Client permissions:
- Project rules:
<!-- role: social-writer designer -->
- Figma file: <link, or none>
- Graphics page: <a page in that file>
<!-- /role -->
```

```
# Voice: <account>

- Platform: <LinkedIn, or another>
- Whose page: <a role, such as the company page or a founder, never a name>
- Person: <we or I>
- Language: <only when it differs from the settings>
- Tone:
- Length:
- Allowed: <things a general style check might flag that this account does on purpose>
- Banned:

## Samples

<posts this account wrote, with other people's names and contact details removed>
```

```
# Content plan

- Review by: <YYYY-MM-DD>

## Goals

-

## Accounts

- <account>: <platform>, <posts a week>

## Pillars

- <pillar>: <target share of posts>, <what it covers>

## Themes per account

- <account>:

## Series

- <series>: <account>, <how often>, <what each post holds>

## Notes

<dated facts the user adds along the way>
```

```
# Schedule

| # | Date | Account | Pillar | Topic | Format | Template | Sources | Status | Draft | Posted |
|---|---|---|---|---|---|---|---|---|---|---|
```

Rows are numbered from 1 and keep their number. The date is `YYYY-MM-DD`, or an ISO week, `YYYY-Www`, until a day is chosen. The format is `text`, `image` or `carousel`; the template is an id from the guidelines, or `-`. The status is `idea`, `drafted`, `checked`, `approved` or `posted`. The Draft cell links the draft file, and the Posted cell holds the date and the post's address.

## Plan

`plan [weeks]`, 4 weeks by default.

1. Run **Setup** first if the settings are missing.
2. If the plan's review date has passed, say so.
3. Dispatch the **Social Strategist** with the social folder, the report number and the number of weeks. When it returns `NEEDS_INPUT`, ask the user and dispatch it again with the answers.
4. Save the report as `marketing/social/reports/<nnn>-plan.md`.
5. Show the plan's changes, the balance and the new rows. On approval, write the plan to `marketing/social/plan.md` unless the report says "Unchanged", and append the rows to `marketing/social/schedule.md`.

## Draft

`draft [week|row]`: a row number, an ISO week (`YYYY-Www`), or by default the earliest week with `idea` rows.

<!-- role: !social-writer -->
No drafting role for posts is installed, so shield can't draft posts. Tell the user that rerunning shield's installer with `--add-roles social` adds it, and stop.
<!-- /role -->
<!-- role: social-writer -->
<!-- role: !social-editor -->
No checking role for posts is installed, so drafts are not independently checked. Tell the user to check each draft against the guidelines and the account's voice file before approving it, and that rerunning shield's installer with `--add-roles social` adds the check.

<!-- /role -->
1. Run **Setup** first if the settings are missing. Stop if the social guidelines file is missing, and say which file the settings name.
2. Take the `idea` rows asked for, at most 7, and say how many are left.
3. Dispatch the **Social Writer** with the social folder, the report number and the rows. When it returns `NEEDS_INPUT`, ask the user and dispatch it again with the answers.
4. Save the report as `marketing/social/reports/<nnn>-drafts.md`. For each `## Draft <row>: <file name>` section, save its text, unchanged and without that heading, under a title line `# <file name>`, as `marketing/social/drafts/<file name>`. A row dated by a week takes that week's Monday in its file name.

   ```
   # <YYYY-MM-DD>-<account>-<slug>.md

   ### Post
   ### Link
   ### Template fields
   ### Alt text
   ### Hashtags
   ### Sources
   ### Open checks
   ```

<!-- role: designer -->
   If the draft it replaces had a `### Graphic`, tell the user its frame is out of date until `graphics <row>` runs again.

<!-- /role -->
5. Set those rows to `drafted`, and link each draft in its Draft cell.
<!-- role: social-editor -->
6. Dispatch a new **Social Editor**, in a fresh context and never the one that drafted, with the social folder, the report number and the drafts. Save its report as `marketing/social/reports/<nnn>-check.md`.
7. Set the rows whose drafts pass to `checked`.
8. Show each draft with its findings, blocker and major first, then its Open checks and the check's open questions. Ask whether to fix them.
9. On a yes, run a fix round, numbered from 1: dispatch the **Social Writer** with the findings to address and save `marketing/social/reports/<nnn>-drafts-<round>.md`, update the drafts as in step 4, then dispatch a new **Social Editor**, save `marketing/social/reports/<nnn>-check-<round>.md` and set the rows whose drafts now pass to `checked`. At most 2 fix rounds; a finding that comes back unchanged stops the loop. Then show what is still open.
<!-- /role -->
<!-- role: !social-editor -->
6. Show each draft with its Open checks. If the user asks for changes, dispatch the **Social Writer** with them as a fix round, numbered from 1, save `marketing/social/reports/<nnn>-drafts-<round>.md`, and update the drafts as in step 4.
<!-- /role -->

Approval stays with the user: suggest `approve <row>` for each draft they are happy with.
<!-- /role -->

## Approve

`approve <row>`.

<!-- role: !social-writer -->
No drafting role for posts is installed, so there are no drafts to approve. Tell the user that rerunning shield's installer with `--add-roles social` adds it, and stop.
<!-- /role -->
<!-- role: social-writer -->
<!-- role: social-editor -->
1. Approve a `checked` row. For a `drafted` row, show the open findings from its latest check, and approve it only if the user confirms they accept them.
<!-- /role -->
<!-- role: !social-editor -->
1. Approve only a `drafted` row.
<!-- /role -->
2. Refuse while the draft still holds `[TO CONFIRM]`: show each one, and ask the user to settle it first by giving a source or removing the claim. Edit the draft only as the user says.
3. Set the row to `approved`. Remind the user that they post it themselves, then run `posted <row> <url>`.
<!-- /role -->

## Graphics

`graphics [row]`: a row number, or by default the `checked` and `approved` rows whose format is `image` or `carousel`, whose template isn't `-` and whose draft has no `### Graphic` yet, earliest first.

<!-- role: !social-writer -->
No drafting role for posts is installed, so there are no drafts to fill templates from. Tell the user that rerunning shield's installer with `--add-roles social` adds it, and stop.
<!-- /role -->
<!-- role: social-writer !designer -->
No graphics role is installed, so shield can't fill templates. Tell the user to fill each template by hand from its draft's Template fields, and that rerunning shield's installer with `--add-roles design` adds it, and stop.
<!-- /role -->
<!-- role: social-writer designer -->
This is the one write to an outside system a shield role makes: the Designer fills each row's template in the Figma file the settings name, and the user exports the images.

1. Run **Setup** first if the settings are missing. Take only `checked` or `approved` rows that have a template and whose draft's Template fields hold no `[TO CONFIRM]`, refusing others with the reason, at most 7, and say how many are left.
2. If the settings have no `Figma file` or `Graphics page` line, ask for them and save them on a yes. If the Figma file is `none`, tell the user to fill each template by hand from its draft's Template fields, and stop.
3. Check the Designer's row in `.skills/tools.md`. Its Figma tools must be exactly `create_session`, `get_metadata`, `get_screenshot` and `use_figma`, named as your tool shows them (for example `mcp__figma__use_figma`), with no whole server (`__*`) and no other tool from that server, and the row may give no other tool that writes to an outside system.
   - Otherwise propose that row, and save it on a yes.
   - With no yes, tell the user to fill each template by hand, and stop.
   - Never propose a whole server or another Figma tool.
4. If you changed the row, apply `.skills/tools.md` as your tool's section says, and stop if that needs a new session.
5. Check the Designer's agent file for your tool (`.claude/agents/shield-designer.md`, `.codex/agents/shield-designer.toml` or `.cursor/agents/shield-designer.md`):
   - no `.shield-new` copy may be waiting beside it;
   - in Claude Code, its `tools:` line must hold the four tools, no other tool from that server and no whole server.

   Otherwise ask the user to fix it, and stop.
6. If your tool doesn't offer the four tools (search for them first if they are deferred), say Figma's MCP server isn't connected, and stop.
7. Ask for a yes. Show the Figma file, the graphics page, and for each row its template and the frame it will create or reuse, named after its draft file. Say that the Designer will change that file using the user's Figma access, and change nothing else. A yes covers this one dispatch. With no yes, tell the user to fill each template by hand, and stop.
8. Dispatch the **Designer** in graphics mode with the social folder, the report number, the rows and their drafts, the four tools by name, and the `figma-use` skill if your tool has it. On `NEEDS_INPUT`, ask the user. Before you continue the Designer or dispatch it again, whatever the status that led to it, get a new yes as in step 7. On `BLOCKED`, save the report as in step 9 and show its Changes list before stopping.
9. Save the report as `marketing/social/reports/<nnn>-graphics.md`.
10. For each row under Frames whose link is in the settings' Figma file, write the link in the draft under a last section, `### Graphic`, replacing any earlier one; show the user any other link instead. Rows keep their status.
11. Show the links, whether each frame's text fits, the rows not filled and the Changes list. Ask the user to check each frame in Figma, and remind them that they export the image themselves.
<!-- /role -->

## Posted

`posted <row> <url>`.

1. If the row isn't `approved`, ask the user to confirm first.
2. Set the row to `posted`, and record today's date and the post's address in its Posted cell. If the project rules files forbid keeping the address, record the date only.

Results aren't tracked: the record is the date and the address.

## Schedule

`schedule`, or no request once the settings exist.

- Show the upcoming rows by date, each with its account, topic and status.
<!-- role: social-writer -->
- Then show the rows waiting on the user: drafts to approve, and approved posts to post.
<!-- /role -->
<!-- role: social-writer designer -->
- Then the `checked` and `approved` rows with a template still waiting for a graphic.
<!-- /role -->
- If the plan's review date has passed, say so.
