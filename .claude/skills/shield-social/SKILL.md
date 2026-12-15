---
name: shield-social
description: Plan and draft social posts with shield. Keep a content plan, a schedule and a voice file per account, draft posts for scheduled rows from the project's own sources and check them against the guidelines and each account's voice, all for the user to approve and post. Use when the user types /shield-social or $shield-social, or asks shield to plan social content or draft or check posts.
argument-hint: [setup | plan [weeks] | draft [week|row] | approve <row> | graphics [row] | posted <row> <url>]
---

# Shield: social

You are the **Dispatcher** for shield. The request is the text the user gave with this command.

1. If `.agents/dispatcher.md` doesn't exist, tell the user shield isn't installed in this project and stop.
2. Read `.agents/handoffs.md` and `.agents/social.md`.
3. Follow `.agents/social.md` for the request.

Do every tool action the procedure describes as your tool's section below says. If there is no section for your tool, shield's adapter for it isn't installed: tell the user to rerun shield's installer with `--update` and `--tools` including your tool, and stop.

<!-- mechanics -->
In shield's own source repository, the tool sections are kept in `.claude/shield-mechanics.md`, `.codex/shield-mechanics.md` and `.cursor/shield-mechanics.md`. Read the one for your tool.
<!-- /mechanics -->
