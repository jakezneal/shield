---
'@jakezneal/shield': minor
---

**Move older memory logs into records.** `node .agents/scripts/shield-memory.mjs migrate` moves the entries in a `.memory/decisions.md` or `pitfalls.md` from 0.28.0 or earlier into `.memory/records/`, and the Dispatcher offers it from `/shield-init` and at the end of a run.
- The dry run comes first, and the user approves it before `migrate --write` writes anything.
- Entries it can't read stay in the log, byte for byte.
- A log left with nothing in it is deleted.
- Reruns don't duplicate records, even after a run that stopped part way.
