---
'@jakezneal/shield': minor
---

**Bug fixes start from a failing repro.** A plan for a bug names one command that shows the reported symptom, or says how to build one, and the Developer sees it fail before changing any code.

- When a bug can't be reproduced, you are asked for what is missing before the plan is written.
- When the cause isn't clear, the Developer ranks a few hypotheses and tests one at a time. Temporary debug logs carry a tag, so none is left behind.
- The Tester runs the same repro to confirm the bug has gone.
