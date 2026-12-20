---
'@jakezneal/shield': minor
---

**Team runs.** The Architect can plan bigger work as 2 or 3 streams, each with its own Developer and Reviewer, that build side by side without touching the same files; one Tester then checks the whole change.

- The plan gains a `## Team` section: `solo` (the default), or each stream's steps, acceptance criteria and the paths only it may change, plus the contracts between streams.
- Plan approval shows the team and lets you choose solo; `brief.md` records `Team:`.
- Each stream's reports are `develop-<stream>-<n>.md` and `review-<stream>-<n>.md`, with a `Stream:` line, and fix-round limits apply per stream.
- Claude Code runs streams in parallel; Codex and Cursor run them one after another.
- Teams form only when the Architect and Developer are both installed.
