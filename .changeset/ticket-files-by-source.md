---
'@jakezneal/shield': minor
---

**Ticket files only where you use tickets.** `/shield-ticket` and the ticket files install only when `.memory/workflow.md` sets `Source: local` or `jira`, and the new `--tickets` option sets it on a fresh install.

- Updating a project with `Source: none` removes the ticket files you haven't edited.
- `.tickets/` is never touched, and a warning says when it exists but isn't used.
- An install or update stops before changing anything when `.memory/workflow.md` can't be read.
- After changing the source, rerun with `--update`.
- Files you've edited keep their text until you merge the `.shield-new` copy.
