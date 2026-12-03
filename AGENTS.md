# Working on shield

This repository is the source of S.H.I.E.L.D, a multi-agent workflow pack installed into other projects. It is not an application.

## Layout

- `.agents/`, `.skills/`, `.memory/` and `.claude/` hold what `install.sh` installs into a project. Agent files and commands are generated per tool (only for the tools chosen with `--tools`) from one source each: `.claude/agents/shield-<id>.md` for a role, `.claude/skills/<name>/SKILL.md` for a command. `.claude/shield-mechanics.md`, `.codex/shield-mechanics.md` and `.cursor/shield-mechanics.md` are the per-tool steps written into every command, and are not installed themselves.
- `.memory/*.md`, `.skills/local.md` and `.skills/tools.md` are **blank templates** shipped to projects. Never add knowledge about shield itself to them, and don't run shield workflows in this repository that would write to them.
- `templates/` holds the sections `install.sh` adds to a project's `AGENTS.md`, `CLAUDE.md` and `.gitignore`.
- This `AGENTS.md` and `CLAUDE.md` are for working on shield. They are not installed.

## Rules

- **One source per role and per command.** A role's full text lives only in `.claude/agents/shield-<id>.md` (frontmatter, a `cursor-readonly: true|false` key, then the body). `install.sh` generates the Codex and Cursor agents from it, with their models from `.agents/models.md`, and drops `cursor-readonly` from the Claude Code copy. A command's source is `.claude/skills/<name>/SKILL.md`, with one `<!-- mechanics -->` block that `install.sh` replaces by a `## In <Tool>` section per installed tool, and from which it generates `.agents/skills/<name>/SKILL.md` (without `argument-hint`) for Codex and Cursor. The generated copies can't drift, so there are no `.codex/agents/`, `.cursor/agents/` or `.agents/skills/` folders here. Shared, tool-neutral procedure stays in `.agents/*.md`; tool steps go in the three `shield-mechanics.md` files. Claude Code comes first.
- **Running shield on its own source works in Claude Code only**, since the Codex and Cursor files exist only once installed.
- **Keep role text lean.** Every line of an agent file is loaded into that agent's context on every run.
- **Any change to an installed file**: bump `VERSION` (semantic versioning) and add a `CHANGELOG.md` entry.
- **`.agents/roles.md` is the single list of roles.** `install.sh` and the tests read it: one table row per role (`Role | Group | Requires | Job`), in display order. Adding a role needs a catalogue row, one agent source `.claude/agents/shield-<id>.md`, a row in `.agents/models.md` and one in `.skills/tools.md`. The structure tests check all of it.
- **Role markers.** The installer filters the Markdown it installs to the chosen roles, agent files and commands included (it also squeezes repeated blank lines), except `templates/` blocks, which must stay role-neutral and carry no markers. A line `<!-- role: <condition> -->` opens a block and `<!-- /role -->` closes it; both must stand alone at the start of a line. Blocks may nest: a line is kept only when its own condition and every enclosing condition hold, and an unclosed block or a stray close is refused. The condition is space-separated terms that must all hold, each `id`, `!id` or `id|id` (any of). Table rows whose first cell names an uninstalled role, and table columns whose header does, are dropped without markers. Prefer role-neutral wording to markers where the meaning holds, and never name a role in the commands' descriptions or the mechanics files. Every role is optional, so a fallback for a missing role says "No <kind> role is installed" and never names the role. Marker lines never reach a project.
- **Installer changes** must stay idempotent, never overwrite a user's file without `--force`, preserve local edits, and keep working in plain POSIX `sh`.
- **New installed files** are picked up automatically if they are Markdown under `.agents/`, a `SKILL.md` under `.claude/skills/shield*/`, or an agent for a catalogue role (`.claude/agents/shield-<id>.md`, from which the other tools' agents are generated). Anything else needs adding to `list_managed` or `SEED_FILES` in `install.sh`. A file shield stops shipping is removed on update unless it was edited, or an edited file still mentions it.
- **Verify before claiming success**: run `sh tests/test-install.sh` and `TEST_SHELL=dash sh tests/test-install.sh`.
- **Writing style**: British English, no em dashes.
