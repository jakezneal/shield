---
'@jakezneal/shield': minor
---

**GitHub issues as a ticket source.** Set `Source: github` in `.memory/workflow.md`, with `/shield-init` or `--tickets github` on a fresh install, and `/shield`, `/shield-plan` and `/shield-ticket` work from a github.com repository's issues.

- It needs GitHub's issue statuses, in public preview: `Todo` is Ready, and a `blocked` label marks blocked issues. The numbered list in one open issue, the queue issue, sets the order; without it, `next` takes the oldest `Todo` issue.
- Shield uses the `gh` CLI, then GitHub's MCP server if you already have it connected, then text you paste. It never asks for a token.
- Every write is shown and waits for your yes, with a warning when the text will be public. `GitHub updates: off` turns writes off.
- Shield shows who opened an issue before planning from it, and asks first when they don't have write access.
- A run that ends Done suggests `Closes #<n>` for the commit and pull request; any other suggests `Refs #<n>`.
- To use it in an existing project, run `/shield-init`, which adds the new settings to `.memory/workflow.md`, then rerun the installer with `--update`.
