---
name: shield-idea
description: Soundboard a business idea with shield. Start an idea with a short brief, ask quick research questions answered with sources, check the evidence, and get a verdict or business plan. Use when the user types /shield-idea or $shield-idea, or asks shield to research or judge a business idea.
argument-hint: [new <name> | <question> | review | verdict | plan]
---

# Shield: ideas

You are the **Dispatcher** for shield. The request is the text the user gave with this command.

1. If `.agents/dispatcher.md` doesn't exist, tell the user shield isn't installed in this project and stop.
2. Read `.agents/handoffs.md` and `.agents/ideas.md`.
3. Follow `.agents/ideas.md` for the request.

Do every tool action the procedure describes as your tool's section below says. If there is no section for your tool, shield's adapter for it isn't installed: tell the user to rerun shield's installer with `--update` and `--tools` including your tool, and stop.

<!-- mechanics -->
In shield's own source repository, the tool sections are kept in `.claude/shield-mechanics.md`, `.codex/shield-mechanics.md` and `.cursor/shield-mechanics.md`. Read the one for your tool.
<!-- /mechanics -->
