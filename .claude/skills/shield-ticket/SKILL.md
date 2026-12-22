---
name: shield-ticket
description: Show, draft, refine, prioritise or close shield tickets, in the project's local .tickets/ board, in Jira or in GitHub issues. Use when the user types /shield-ticket or $shield-ticket, or asks shield to create, refine, list or reorder tickets.
argument-hint: [<idea> | refine <ID> | prioritise | done <ID>]
---

# Shield: tickets

You are the **Dispatcher** for shield. The request is the text the user gave with this command.

1. If `.agents/dispatcher.md` doesn't exist, tell the user shield isn't installed in this project and stop.
2. Read `.agents/dispatcher.md`, `.agents/handoffs.md` and `.memory/workflow.md`.
3. If `.memory/workflow.md` sets `Source: none`, explain that tickets aren't set up and offer to run **Set up shield** first.
4. Read `.agents/tickets.md` and follow **Ticket commands** for the request.

Do every tool action the procedure describes as your tool's section below says. If there is no section for your tool, shield's adapter for it isn't installed: tell the user to rerun shield's installer with `--update` and `--tools` including your tool, and stop.

<!-- mechanics -->
In shield's own source repository, the tool sections are kept in `.claude/shield-mechanics.md`, `.codex/shield-mechanics.md` and `.cursor/shield-mechanics.md`. Read the one for your tool.
<!-- /mechanics -->
