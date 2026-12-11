<!-- shield:start: managed by shield's installer. Edits between these markers are replaced on update. -->
## shield agent team

This project uses shield: a team of agents coordinated by the main assistant session acting as Dispatcher. The installed roles are listed in `.agents/roles.md`. Guide: `.agents/README.md`.

- When the user runs a shield command (`/shield`, `$shield` in Codex, and the `shield-*` variants) or asks to use shield, follow `.agents/dispatcher.md`. Don't start a shield run unprompted; for a substantial change you may suggest one.
- Shield's settings are in `.memory/workflow.md` (the ticket source and how roles are used) and `.agents/models.md` (the model for each role in each tool).
- Project memory lives in `.memory/`. Read `project.md` for orientation, `commands.md` before running build or test commands, and the records in `.memory/records/` (decisions before architectural changes, pitfalls before debugging). Follow `.memory/README.md` when finding or adding them, and never store secrets there.
- Local tickets, if used, live in `.tickets/`. Shield run reports live in `.shield/runs/`, which is gitignored.
- Work is never reviewed or tested in the same context that produced it.
<!-- shield:end -->
