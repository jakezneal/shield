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
<!-- role: architect|developer|reviewer|tester|product-owner|product-manager|writer|editor -->
| `templates/` | The record template, for shield and Obsidian's Templates plugin | When writing a record |
<!-- /role -->

`project.md`, `commands.md`, `product.md` and `workflow.md` stay single files.

## Records

A decision record is an architecture decision record (ADR) with a little more: it also lists the alternatives considered and when to revisit it.

Each record is one Markdown file, `records/<id>.md`, with flat YAML frontmatter:

- `id`: lowercase kebab-case, equal to the filename without `.md`, and never renamed, since links use it.
- `type`: `decision`, `pitfall`, `architecture`, `convention` or `knowledge`.
- `title` and `summary`: `summary` is one line of at most 200 characters, and is what readers use to decide whether to open the record.
- `aliases`: optional, a list holding the title and any other names to find and link the record by, since Obsidian lists records by id.
- `status`: `active`, `draft` (not yet decided or true, and not listed by default), `superseded` or `archived`.
- `priority`: `critical` means read it whenever it applies; `high`, `normal` and `low` set the order.
- `created`, `updated` and `last_verified`: dates as `YYYY-MM-DD`. `last_verified` stays empty until someone re-checks the record.
- `tags`: lowercase kebab-case.
- `applies_to`: repository path prefixes, such as `src/api`; empty means the whole project.
- `related`, `supersedes` and `superseded_by`: links to other records, quoted as `"[[id]]"`.

To replace a record, write a new one that lists the old one in `supersedes`, and set `status: superseded` and `superseded_by` on the old one. Never write a record that contradicts another.
<!-- role: architect|developer|reviewer|tester|product-owner|product-manager|writer|editor -->

New records start from `.memory/templates/memory-record.md`. `node .agents/scripts/shield-memory.mjs list` prints one line per active record (`--all`, `--status`, `--type`, `--tag` and `--path` filter it), `get <id> ...` prints records in full, and `check` checks every record and the links between them.
<!-- /role -->
<!-- role: architect|developer|reviewer|tester|product-owner|product-manager|writer|editor -->

### Finding records

`node .agents/scripts/shield-memory.mjs recall --role <role> --run <run folder>` gives a role the records its task needs, and `search <words>` (with `--path`, `--type`, `--tag` or `--all`) finds more at any time. Both need only Node.

- **Words**: lowercase, split on anything that isn't a letter or digit, leaving out words under 3 characters, numbers and common words such as "the" and "with", with plurals folded ("queries" matches "query"). Tags are split on hyphens too. Main words are the 50 the task's run text uses most (all of them when it gives 50 or fewer), plus any given to `search` or `recall --query`. Key words are main words that few records hold, in the titles, summaries or tags of at most 1 in 20 active records (at least 2), and every word still matches.
- **Paths**: a record matches by path when an `applies_to` entry holds a task path or sits inside one, and by module when they share their first folders (the module depth: at 2, `src/api/users.ts` and `src/api/auth/token.ts` are both in `src/api`). Run-file names such as `brief.md` and `plan.md`, and paths under `.shield/`, don't count as task paths.
- **Where words match**: a record's title, summary and tags. Words given to `search` or `recall --query` match its body too.
- **Order**: path matches, then module, words and body matches. Within each, higher priority comes first, then more key words, then more matched words, the types the strategy puts first, the newest `updated` and the id. Each row says why it matched, with its key words under `key`.
- **Ignored words**: words given to `search` or `--query` that matching leaves out are named, so an empty answer isn't mistaken for no records.

`recall` first prints in full every active `critical` record that applies: unscoped, matching a task path or module, or any when no paths are known. So the whole output stays within the 25,000 bytes a shell tool returns in full, it prints only the critical records that fit beside the matched rows and the lines naming other records, at least one, and names the rest under Get these now, straight after the Must follow line. It names the critical records scoped elsewhere, lists the other matches up to the limit and budget, names those it cut under More matched, and names every active record that didn't match. Those ids are named as far as the 25,000 bytes allow once the critical records are printed, and the rest are counted, so nothing is hidden. Drafts, superseded and archived records appear only with `search --all`.

`--role` picks a strategy, which decides which run text gives the task's paths (written in backticks) and words, and which types come first in a tie. It never leaves records out.

| The role's work | Run text read | Types first |
|---|---|---|
| Planning | `brief.md`, `ticket.md` | decision, architecture, convention, pitfall, knowledge |
| Building | `ticket.md`; `plan.md` Outcome, Steps | pitfall, convention, architecture, decision, knowledge |
| Reviewing | `ticket.md`; `plan.md` Outcome, Acceptance criteria, Steps | convention, decision, pitfall, architecture, knowledge |
| Testing | `ticket.md`; `plan.md` Acceptance criteria, Steps, Verification | pitfall, knowledge, convention, architecture, decision |
| Product decisions | `brief.md`, `ticket.md`; `plan.md` Outcome, Acceptance criteria | decision, knowledge, convention, architecture, pitfall |
| None (the Dispatcher) | `brief.md`, `ticket.md`; `plan.md` Outcome | none |

`.memory/workflow.md` sets the limits under `## Memory`: `Memory limit` (1 to 200 matched rows, default 30), `Memory budget` (500 to 6,000 tokens of matched rows, default 3,000; critical records and the lines naming other records don't count) and `Module depth` (1 to 5 folders, default 2). `--limit` and `--budget` override them for one call.
<!-- /role -->

### Older logs

A `decisions.md` or `pitfalls.md` from an earlier version of shield is still read until its entries are moved into records. Nothing new is added to it.
<!-- role: architect|developer|reviewer|tester|product-owner|product-manager|writer|editor -->

`node .agents/scripts/shield-memory.mjs migrate` shows how its entries would move into records, and `migrate --write` moves them. The Dispatcher offers this, and runs it only with your approval. Entries it can't read stay in the log, and a log left with nothing in it is deleted. A log left with only text outside any entry is named as having nothing left to move, and the Dispatcher offers to delete it or write what matters as a record.

### Obsidian

`.memory/` opens as an Obsidian vault (on macOS, Cmd+Shift+. shows hidden folders in the open dialog). Obsidian keeps its settings in `.memory/.obsidian/`, which shield's `.gitignore` section ignores; if the project's `.gitignore` has no shield section, add that line yourself.

Once per copy of the project:

- Turn on the Templates core plugin and set Template folder location to `templates`.
- Under Files and links, set the default location for new notes to the `records` folder.

To add a record, make a note named with its id, insert the `memory-record` template, fill in the rest, delete the guidance comment, then run `node .agents/scripts/shield-memory.mjs check`. Keep frontmatter to plain values and lists, which `check` reads.
<!-- /role -->

## Writing rules

- Add only durable, verified knowledge. If it only matters to the current task, leave it out.
- Keep entries short. Prefer exact commands and file paths to prose.
- Date entries that may go stale. Dates in record frontmatter are `YYYY-MM-DD`; prose follows the project's conventions.
- Update or remove an entry that has become wrong rather than adding a contradicting one.
- **Never store secrets, credentials, tokens, private keys or personal data.**
- Don't paste raw logs, except a short excerpt that explains a pitfall.

During shield runs, roles propose memory updates in their reports and only the Dispatcher writes them here.
