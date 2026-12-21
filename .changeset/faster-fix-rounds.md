---
'@jakezneal/shield': minor
---

**Faster fix rounds.** After the first review, the Reviewer checks only what changed since its last one and what that affects, and in Claude Code it runs at the same time as the Tester.

- The Dispatcher records a git snapshot at each review, new files included, without changing any file, branch or index.
- In a high-risk run, only the first review uses the scenario's `max` effort in Claude Code; later ones use the Reviewer's usual `high`, still on Opus.
- The first review and test still run in order, and a team run still tests once every stream is finished.
