---
'@jakezneal/shield': minor
---

**New social roles and `/shield-social`.** A `social` group plans content for several accounts, such as a company page and its founders' own pages, and drafts posts from the project's own files for the user to approve and post, LinkedIn first.

- The Social Strategist plans content and fills the schedule with sourced topics; the Social Writer, which needs it, drafts posts in each account's voice; the Social Editor, which needs the Social Writer, checks each draft in a fresh context. Add them with `--add-roles social`.
- `/shield-social` keeps `marketing/social/`: a settings file, a voice file per account, the content plan, the schedule, drafts and reports.
- Nothing is posted, scheduled on a platform or signed in to: the roles only read, every claim names its source or is marked `[TO CONFIRM]`, and clients are named only where the settings say permission exists.
- Language and spelling come from the project's settings, never a default.
- Every agent's list of commands it must never invoke now includes `shield-social`.
