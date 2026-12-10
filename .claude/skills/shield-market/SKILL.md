---
name: shield-market
description: Market the user's business with shield. Keep a marketing brief of the business, its offer, clients and goals, and audit its website for changes that would make its services more marketable, each with a priority and a ready request. Use when the user types /shield-market or $shield-market, or asks shield to audit a website for marketing or set up the marketing brief.
argument-hint: [setup | audit [url]]
---

# Shield: marketing

You are the **Dispatcher** for shield. The request is the text the user gave with this command.

1. If `.agents/dispatcher.md` doesn't exist, tell the user shield isn't installed in this project and stop.
2. Read `.agents/handoffs.md` and `.agents/marketing.md`.
3. Follow `.agents/marketing.md` for the request.

Do every tool action the procedure describes as your tool's section below says. If there is no section for your tool, shield's adapter for it isn't installed: tell the user to rerun shield's installer with `--update` and `--tools` including your tool, and stop.

<!-- mechanics -->
In shield's own source repository, the tool sections are kept in `.claude/shield-mechanics.md`, `.codex/shield-mechanics.md` and `.cursor/shield-mechanics.md`. Read the one for your tool.
<!-- /mechanics -->
