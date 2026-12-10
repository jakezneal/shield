---
name: shield-jobs
description: Search for jobs with shield. Keep a job profile of what the user does and wants, search the job sites it names for new adverts, and rank them against the profile with a reason for each. Use when the user types /shield-jobs or $shield-jobs, or asks shield to find, search for or check jobs.
argument-hint: [setup | search | match]
---

# Shield: jobs

You are the **Dispatcher** for shield. The request is the text the user gave with this command.

1. If `.agents/dispatcher.md` doesn't exist, tell the user shield isn't installed in this project and stop.
2. Read `.agents/handoffs.md` and `.agents/jobs.md`.
3. Follow `.agents/jobs.md` for the request.

Do every tool action the procedure describes as your tool's section below says. If there is no section for your tool, shield's adapter for it isn't installed: tell the user to rerun shield's installer with `--update` and `--tools` including your tool, and stop.

<!-- mechanics -->
In shield's own source repository, the tool sections are kept in `.claude/shield-mechanics.md`, `.codex/shield-mechanics.md` and `.cursor/shield-mechanics.md`. Read the one for your tool.
<!-- /mechanics -->
