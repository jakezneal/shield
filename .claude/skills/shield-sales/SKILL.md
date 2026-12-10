---
name: shield-sales
description: Sell the user's services with shield. Keep a sales profile and a pipeline of companies, find companies that fit, research one before a call, draft outreach emails in the user's voice, scope work from call notes, draft proposals and statements of work, and audit a client's website or backlog against its brief, all for the user to check and send. Use when the user types /shield-sales or $shield-sales, or asks shield to find leads, research a company, draft outreach, scope work, write a proposal or audit a client's site or backlog.
argument-hint: [setup | find | research <company> | email <company> | scope <company> | propose <company> | brief <company> | audit <company> [backlog] | pipeline | forget <name>]
---

# Shield: sales

You are the **Dispatcher** for shield. The request is the text the user gave with this command.

1. If `.agents/dispatcher.md` doesn't exist, tell the user shield isn't installed in this project and stop.
2. Read `.agents/handoffs.md` and `.agents/sales.md`.
3. Follow `.agents/sales.md` for the request.

Do every tool action the procedure describes as your tool's section below says. If there is no section for your tool, shield's adapter for it isn't installed: tell the user to rerun shield's installer with `--update` and `--tools` including your tool, and stop.

<!-- mechanics -->
In shield's own source repository, the tool sections are kept in `.claude/shield-mechanics.md`, `.codex/shield-mechanics.md` and `.cursor/shield-mechanics.md`. Read the one for your tool.
<!-- /mechanics -->
