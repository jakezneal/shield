---
'@jakezneal/shield': minor
---

**Memory opens in Obsidian.** `.memory/` works as an Obsidian vault: shield's `.gitignore` section ignores `.memory/.obsidian/`, the record template moves to `.memory/templates/memory-record.md` for Obsidian's Templates plugin, and records gain `aliases` so Obsidian finds them by title.

- `migrate` writes each record's title as its alias.
- `.memory/README.md` gives the settings to make once.
- Updating removes `.agents/templates/memory-record.md` unless you edited it.
