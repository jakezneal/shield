---
'@jakezneal/shield': minor
---

**Memory records: one file per decision, pitfall or other durable fact.** Projects with a software role keep what shield learns in `.memory/records/<id>.md`, each from one template with YAML frontmatter (type, status, priority, dates, tags, the paths it applies to and links to related records), so roles read only the records that bear on their work.
- New installs get the template, `.agents/templates/memory-record.md`, and a script, `.agents/scripts/shield-memory.mjs`, that lists, prints and checks records with Node built-ins only. They no longer create `.memory/decisions.md` or `.memory/pitfalls.md`.
- An existing `decisions.md` or `pitfalls.md` is left as it is and still read; the Dispatcher adds nothing new to it.
- A later release offers to move their entries into records.
