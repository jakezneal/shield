---
'@jakezneal/shield': minor
---

**Legal drafting in Word files.** A new Legal Drafter drafts documents from terms you agree, and makes agreed changes to a Word file as tracked changes on a new copy.

- `/shield-legal draft <document>` builds a Word file with real clause numbering, and highlights anything still `[TO CONFIRM]`.
- `/shield-legal update <file>` takes your changes or the review findings you pick, and shows the old and new words before it builds anything. The original is never changed.
- A fresh Legal Analyst checks every draft and changed document, with at most 2 fix rounds.
- `.agents/scripts/shield-docs.mjs` gains `create` and `redline` beside `read`.
