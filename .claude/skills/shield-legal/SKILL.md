---
name: shield-legal
description: Review legal documents and research legal questions with shield. Keep a legal profile, review a contract, policy or other document (Word, PDF or Google Docs) for the user's side with suggested wording, and answer legal questions from official sources, for the user to check. Not legal advice. Use when the user types /shield-legal or $shield-legal, or asks shield to review a contract or legal document or research a legal question.
argument-hint: [setup | review <file or Google Docs link> | research <question>]
---

# Shield: legal

You are the **Dispatcher** for shield. The request is the text the user gave with this command.

1. If `.agents/dispatcher.md` doesn't exist, tell the user shield isn't installed in this project and stop.
2. Read `.agents/handoffs.md` and `.agents/legal.md`.
3. Follow `.agents/legal.md` for the request.

Do every tool action the procedure describes as your tool's section below says. If there is no section for your tool, shield's adapter for it isn't installed: tell the user to rerun shield's installer with `--update` and `--tools` including your tool, and stop.

<!-- mechanics -->
In shield's own source repository, the tool sections are kept in `.claude/shield-mechanics.md`, `.codex/shield-mechanics.md` and `.cursor/shield-mechanics.md`. Read the one for your tool.
<!-- /mechanics -->
