# Project Memory

Durable, verified facts about this project that agents and people should not have to rediscover. This folder is committed, so treat changes to it like code changes.

Memory is for stable project knowledge, not notes about the current task. Task notes live in the shield run folder (`.shield/runs/`).

## Files

| File | Holds | Read it |
|---|---|---|
| `project.md` | Purpose, stack, architecture, important paths, conventions | For orientation, before planning |
| `commands.md` | Setup, build, test, lint and run commands that actually work | Before running any of those |
| `product.md` | Users, goals, priorities, constraints, glossary | Before shaping, planning or designing a change |
| `workflow.md` | Ticket source and other shield settings | At the start of every shield command |
| `records/` | Decisions, pitfalls, architecture notes, conventions and other durable facts, one file each | Before planning, building, reviewing or debugging |

`project.md`, `commands.md`, `product.md` and `workflow.md` stay single files.

## Records

Each record is one Markdown file, `records/<id>.md`, with flat YAML frontmatter:

- `id`: lowercase kebab-case, equal to the filename without `.md`, and never renamed, since links use it.
- `type`: `decision`, `pitfall`, `architecture`, `convention` or `knowledge`.
- `title` and `summary`: `summary` is one line of at most 200 characters, and is what readers use to decide whether to open the record.
- `status`: `active`, `draft` (not yet decided or true, and not listed by default), `superseded` or `archived`.
- `priority`: `critical` means read it whenever it applies; `high`, `normal` and `low` set the order.
- `created`, `updated` and `last_verified`: dates as `YYYY-MM-DD`. `last_verified` stays empty until someone re-checks the record.
- `tags`: lowercase kebab-case.
- `applies_to`: repository path prefixes, such as `src/api`; empty means the whole project.
- `related`, `supersedes` and `superseded_by`: links to other records, quoted as `"[[id]]"`.

To replace a record, write a new one that lists the old one in `supersedes`, and set `status: superseded` and `superseded_by` on the old one. Never write a record that contradicts another.
<!-- role: architect|developer|reviewer|tester|product-owner|product-manager -->

New records start from `.agents/templates/memory-record.md`. `node .agents/scripts/shield-memory.mjs list` prints one line per active record (`--all`, `--status`, `--type`, `--tag` and `--path` filter it), `get <id> ...` prints records in full, and `check` checks every record and the links between them.
<!-- /role -->

### Older logs

A `decisions.md` or `pitfalls.md` from an earlier version of shield is still read until its entries are moved into records. Nothing new is added to it.
<!-- role: architect|developer|reviewer|tester|product-owner|product-manager -->

`node .agents/scripts/shield-memory.mjs migrate` shows how its entries would move into records, and `migrate --write` moves them. The Dispatcher offers this, and runs it only with your approval. Entries it can't read stay in the log, and a log left with nothing in it is deleted.
<!-- /role -->

## Writing rules

- Add only durable, verified knowledge. If it only matters to the current task, leave it out.
- Keep entries short. Prefer exact commands and file paths to prose.
- Date entries that may go stale. Dates in record frontmatter are `YYYY-MM-DD`; prose follows the project's conventions.
- Update or remove an entry that has become wrong rather than adding a contradicting one.
- **Never store secrets, credentials, tokens, private keys or personal data.**
- Don't paste raw logs, except a short excerpt that explains a pitfall.

During shield runs, roles propose memory updates in their reports and only the Dispatcher writes them here.
