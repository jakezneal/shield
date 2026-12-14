---
'@jakezneal/shield': minor
---

**Local installs, and no duplicate `.shield/` ignore.** Shield's installer takes `--local` for using shield privately in a shared repository: it writes nothing to `AGENTS.md`, `CLAUDE.md` or `.gitignore`, and updates remember it.

- `--local` removes shield's sections from `AGENTS.md` and `CLAUDE.md`, and `.gitignore`'s only when the file already ignores `.shield/` with its own line.
- Claude Code reads shield's guidance from `.claude/rules/shield.md` instead.
- `--update --no-local` turns it off and adds the sections back.
- Any install now leaves a `.gitignore` alone when it already ignores `.shield/` itself.
- Uninstall mentions keeping `.gitignore`'s `.shield/` entry only when the file has shield's section.
