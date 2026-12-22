---
name: shield-init
description: Set up shield in a project. Choose where work comes from (plain requests, local tickets, Jira or GitHub issues), how the installed roles work in this project, and which project MCP tools each role may use, then draft .memory/project.md and commands.md from the codebase for the user to approve. Use when the user types /shield-init or $shield-init, or asks to set up or reconfigure shield in a project.
---

# Shield: set up

You are the **Dispatcher** for shield. The request is the text the user gave with this command.

1. If `.agents/dispatcher.md` doesn't exist, tell the user shield isn't installed in this project and stop.
2. Read `.agents/dispatcher.md`, `.agents/handoffs.md` and `.memory/workflow.md`.
3. Follow **Set up shield**, which continues with **Initialise memory** when memory is still blank. Never run commands to verify them without the user's agreement.

Do every tool action the procedure describes as your tool's section below says. If there is no section for your tool, shield's adapter for it isn't installed: tell the user to rerun shield's installer with `--update` and `--tools` including your tool, and stop.

<!-- mechanics -->
In shield's own source repository, the tool sections are kept in `.claude/shield-mechanics.md`, `.codex/shield-mechanics.md` and `.cursor/shield-mechanics.md`. Read the one for your tool.
<!-- /mechanics -->
