---
'@jakezneal/shield': minor
---

**Fewer false findings in reviews.** The Reviewer checks each finding against the callers, guards and tests that reach the code, and drops it if they rule it out.

- A problem that was already there before the change is marked "Already in the base" and is `minor`, so it goes to your follow-ups instead of a fix round, unless the change makes it worse or the plan covers it.
