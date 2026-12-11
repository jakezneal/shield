---
'@jakezneal/shield': minor
---

**Roles read only the memory records their task needs.** New `recall` and `search` commands in `.agents/scripts/shield-memory.mjs` match records by the task's paths, modules and keywords, and always print the critical records that apply.
- Every software role and the Dispatcher use them, and each match says why. Records not shown are named, or counted when their ids don't fit.
- Limits and a token budget can be set under `## Memory` in `.memory/workflow.md`.
- `list` now names an older log whose title was edited.
