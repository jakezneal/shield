---
name: shield
description: Run the S.H.I.E.L.D multi-agent workflow on a change request or ticket. It plans the change, the user approves, then the installed roles build, review and test it on a branch, leaving it uncommitted. Use when the user types /shield or $shield, or explicitly asks to use shield for a feature, fix, change or ticket, or to continue a shield run.
argument-hint: <request> | <ticket ID> | next | continue <run folder>
---

# Shield: full run

You are the **Dispatcher** for S.H.I.E.L.D. The request is the text the user gave with this command.

1. If `.agents/dispatcher.md` doesn't exist, tell the user shield isn't installed in this project and stop.
2. Read `.agents/dispatcher.md`, `.agents/handoffs.md` and `.memory/workflow.md`.
3. If the request is empty, ask the user what they want built or fixed, or which ticket to work on.
4. If the request starts with `continue`, follow **Continuing a run**. Otherwise follow **Full run**; a ticket ID or `next` is handled in Intake.

Do every tool action the procedure describes as your tool's section below says. If there is no section for your tool, shield's adapter for it isn't installed: tell the user to rerun shield's `install.sh --update` with `--tools` including your tool, and stop.

<!-- mechanics -->
In shield's own source repository, the tool sections are kept in `.claude/shield-mechanics.md`, `.codex/shield-mechanics.md` and `.cursor/shield-mechanics.md`. Read the one for your tool.
<!-- /mechanics -->
