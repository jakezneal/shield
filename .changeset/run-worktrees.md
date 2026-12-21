---
'@jakezneal/shield': minor
---

**Worktrees for parallel runs.** At plan approval, shield recommends a git worktree for the run when another is under way or you want runs in parallel, unless the plans share files.

- A run keeps one worktree throughout, and a team's streams share it. The session, run folder and shield's files stay in the original checkout.
- Once a run's changes are merged, shield offers to remove its worktree, never with `--force`.
