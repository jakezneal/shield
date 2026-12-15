# Social roles

[Back to the README](../README.md)

Social roles plan content for your social accounts, such as a company page and each founder's own page, and draft posts from your own files for you to approve and post. LinkedIn comes first.

## Roles

- Social Strategist (`social-strategist`): Plans social content for each account from the project's own sources, and fills the schedule with topics. Edits nothing.
- Social Writer (`social-writer`): Drafts posts for scheduled rows in each account's voice, with a source for every claim. Posts nothing. Needs the Social Strategist.
- Social Editor (`social-editor`): Checks each draft against the guidelines, the account's voice file and its sources. Edits nothing. Needs the Social Writer.

## Social

Install the social roles where your marketing files live, often alongside the marketing role:

```bash
npx @jakezneal/shield@latest --here --roles marketing,social
```

Or `--add-roles social` where shield is already installed.

Social posts live in a `marketing/social/` folder in the folder shield is installed in. From Claude Code:

1. `/shield-social setup` asks for the language and spelling posts use (there is no default), your guidelines files, the files posts may draw on, which clients may be named, and your project's rules files, and saves them to `marketing/social/.memory/settings.md`. It then writes a voice file per account (`.memory/voices/<account>.md`: whose page it is, by role, `we` or `I`, tone, length, and what the account allows and bans), an empty `plan.md` and a `schedule.md`, each once you approve it, and tells you which guidelines files are missing.
2. `/shield-social plan [weeks]` has the Social Strategist draft or extend the content plan (goals, accounts, pillars with their share of posts, themes and series) and fill the schedule for the coming weeks, 4 by default, following your guidelines' cadence. Every row names the source files behind its topic. You approve the plan and rows before they're saved.
3. `/shield-social draft [week or row]` has the Social Writer draft up to 7 rows at a time in each account's voice: the post, its link with UTM parameters, the template id and the text for each editable field, alt text and up to 3 hashtags. Every factual claim names its source file or is marked `[TO CONFIRM]`. Then a new Social Editor checks each draft in a fresh context, and shield shows you the drafts and findings and offers to fix them, for at most 2 rounds.
4. `/shield-social approve <row>` marks a checked draft approved, once nothing in it is still marked `[TO CONFIRM]`. A draft that hasn't passed the check is approved only once you've seen its open findings and confirmed you accept them.
5. `/shield-social posted <row> <url>` records that you posted it, with the date and the post's address.
6. `/shield-social graphics [row]`, with the Designer installed, fills the template of a checked or approved image or carousel post in Figma, once its Template fields hold no `[TO CONFIRM]` (see [Graphics in Figma](#graphics-in-figma)). By default it takes up to 7 such rows that have no graphic yet.

With no request, `/shield-social` shows the schedule: what is coming up, and what is waiting on you.

The guidelines are files you keep, such as `marketing/guidelines/social.md`, `brand.md` and `marketing.md`. If yours live in a design tool, export them to files first: the roles read only the files the settings list.

An account's voice file wins over the guidelines and general writing rules, so the Social Editor never flags what it allows, such as a founder's own punctuation. Claims, sources, client permissions, one call to action, template field limits, alt text and links are always checked.

Clients are named or tagged only where your settings say you have permission. Voice files name each account's owner by role, never by name, and hold no contact details. Other personal data follows the rules files your settings list.

Nothing is posted: no role posts, schedules or publishes anything, signs in to a social account or changes one. The social roles only read, and shield saves their reports. You post every draft yourself.

Results tracking and video posts aren't covered yet.

## Graphics in Figma

With the Designer installed (`--add-roles design`), `/shield-social graphics [row]` fills a post's template in Figma: the one time a shield role writes to an outside system.

- Setup, or the first `graphics`, asks for two more settings lines: `Figma file` (the file that holds your post templates, or `none` to fill them by hand) and `Graphics page` (an existing page in it, where filled copies go).
- Your social guidelines file must give, for each template id, the template frame's link, its editable fields, and for each field its text layer and length limit. A field with no layer named uses the one text layer with exactly the field's name.
- The Designer gets four Figma tools, by exact name in its `.skills/tools.md` row: `create_session`, `get_metadata`, `get_screenshot` and `use_figma` (for example `mcp__figma__use_figma`). The command checks the row and proposes it if needed, and never proposes the whole server.
- Before every dispatch, shield shows the file, the page and the frame each row will get, and asks for your yes. A yes covers that one dispatch.
- The Designer copies the template frame onto the graphics page, named after the draft file (or reuses that frame on a rerun), sets only the named text layers to the draft's Template fields, checks with a screenshot that the text fits, and changes nothing else. Shield writes each frame's link into the draft under `### Graphic`, and the row keeps its status.
- You export the image from Figma yourself. Changes can be undone from Figma's version history.
- In Claude Code the Designer's `tools:` line gives it those four Figma tools and no others. Codex and Cursor don't restrict tools per role, so there only the Designer's own rule limits it. Graphics is not verified in Cursor, where the Designer's agent is read-only.

## With fewer roles installed

- Without the Social Writer, `/shield-social` plans and keeps the schedule, but can't draft posts.
- Without the Social Editor, drafts aren't independently checked: check each one against your guidelines and the account's voice file before approving it.
- Without the Designer, `/shield-social graphics` tells you to fill each template by hand from its draft's Template fields.
