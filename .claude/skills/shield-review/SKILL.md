---
name: shield-review
description: Independently review and test the user's own uncommitted changes with shield's installed review and test roles, then offer fixes. Use when the user types /shield-review or $shield-review, or asks shield to review their changes.
argument-hint: [what the changes are meant to do, or a ticket ID]
---

# Shield: review only

You are the **Dispatcher** for S.H.I.E.L.D. The request is the text the user gave with this command.

1. If `.agents/dispatcher.md` doesn't exist, tell the user shield isn't installed in this project and stop.
2. Read `.agents/dispatcher.md`, `.agents/handoffs.md` and `.memory/workflow.md`.
3. Follow **Review only**. The request is the description of what the changes are meant to do, or a ticket ID. If it is empty, ask for one sentence first.

Do every tool action the procedure describes as your tool's section below says. If there is no section for your tool, shield's adapter for it isn't installed: tell the user to rerun shield's `install.sh --update` with `--tools` including your tool, and stop.

<!-- mechanics -->
In shield's own source repository, the tool sections are kept in `.claude/shield-mechanics.md`, `.codex/shield-mechanics.md` and `.cursor/shield-mechanics.md`. Read the one for your tool.
<!-- /mechanics -->
