# Roadmap

Shield's own work queue, top to bottom. Not installed into projects. Any item that changes an installed file bumps `VERSION`, adds a `CHANGELOG.md` entry and passes "Verify" in `AGENTS.md`. Claude Code comes first. Word counts were measured on an all-roles 0.8.0 install; savings are hypotheses until T1 measures them.

> **Stop point: the user asked for work to stop before T2.** T1 and S1 may go ahead; T2 onwards waits for the user.

## Queue

1. T1: Measure token use per run and per role
2. S1: Split the end-to-end tests into folders
3. **Stop here. T2 needs the user's go-ahead.**
4. T2: Each command carries only its own tool's steps
5. T3, T4, T5 (re-rank with T1's baseline)
6. T6: Each role's rules in its agent body
7. T7: Dispatcher procedures loaded on demand
8. T8: Benchmark the Architect and Reviewer on Sonnet
9. M1: Model scenarios
10. C1: Company roles (run 3)
11. M2: Escalation
12. Known issues (any can ride along with an item touching the same files)

## T1. Measure token use per run and per role

**Outcome:** a development script (not installed) reports what a run cost, by role and round, so later tickets can show their savings.

1. From a Claude Code session transcript and a run folder, a script in `scripts/` prints one row per dispatch (role, round, model, turns, uncached input, cache writes, cache reads, output), a total, and an estimated cost from a dated price table.
2. It shows fix rounds and blocker, major and minor finding counts.
3. Output never contains message or file content (unit test with a marker string).
4. A missing usage field prints `unknown`, never 0.
5. The transcript format is confirmed on a real session first; an unrecognised format is refused clearly.
6. A baseline from at least three runs is kept in a tracked file: numbers only, no transcript text, paths or names.
7. Fixes N1.

**Depends on:** nothing.

## S1. Split the end-to-end tests into folders

**Outcome:** `tests/test-install.sh` (over 1,000 lines, 986 checks) becomes small files grouped by behaviour.

1. Runner chosen and recorded in `AGENTS.md` with the reason: `node:test` (already runs `tests/unit/`, no new dependency) or Vitest (new development dependency, licence flagged). Recommended: `node:test`.
2. Folders by behaviour, for example `tests/e2e/` with `helpers/`, `install/`, `update/`, `migration/`, `uninstall/`, `roles/`, `docs-filtering/`, `generation/`, `structure/`; no file over about 300 lines.
3. Every existing check accounted for one for one: a committed list maps each old check to its new test, with a reason for any merged or dropped.
4. The installer still runs through `install.sh` under `TEST_SHELL`; passes under `sh` and `dash`.
5. `npm test` runs everything; one file or folder runs alone; `AGENTS.md` "Layout" and "Verify" updated.
6. The fate of `tests/parity.sh` decided and recorded: keep, port onto the new helpers, or retire with its scenarios covered elsewhere. Recommended: keep, as T2 to T7 still need byte-identical checks.
7. Nothing installed changes (parity against 0.8.0).

**Depends on:** lands before T2, which rewrites end-to-end checks.

## T2. Each command carries only its own tool's steps

**Outcome:** each command carries only its reader's steps (`/shield` in Claude Code is 1,486 words with all tools installed, 641 alone). Likely files: `src/skills.ts`, the three `shield-mechanics.md` files.

1. All tools installed: each `.claude/skills/<command>/SKILL.md` has only `## In Claude Code`; `/shield` at most 700 words.
2. One line sends Codex and Cursor to `.agents/skills/<command>/SKILL.md`, only when that copy is installed.
3. `.agents/skills/*` holds only the installed Codex and Cursor sections.
4. Single-tool installs byte-identical to the previous release.
5. The "no section for your tool" instruction stays; role-set checks pass.
6. The check that every command has a section per installed tool is replaced by checks for AC1 to AC3.

**Depends on:** S1.

## T3. Plans with the contract first, section-scoped reads

1. Plans put Outcome, Acceptance criteria, Steps, Test plan, Verification and Risks first; context and rejected options under a final `## Background`.
2. The Tester reads the plan up to Background, the review's "Notes for the Tester" and the develop report's "Concerns and gaps".
3. Fix-round Developers read the given findings and the sections they cite. The Reviewer reads the whole plan.
4. Ticket acceptance criteria stay word for word.
5. On a seeded change, T1 shows fewer plan words read downstream and no blocker or major finding lost.

**Depends on:** T1.

## T4. Save reports without the Dispatcher rewriting them (Claude Code)

1. Verify first: a Stop hook in a `shield-*` agent's frontmatter runs and receives `agent_type`, `agent_id` and `last_assistant_message`, and the Dispatcher sees the agent id. If not, record the version and result and close.
2. `.claude/hooks/shield-save-report.mjs` acts only on types `^shield-[a-z-]+$` and ids `^[A-Za-z0-9_-]+$`, writes the message byte for byte to `.shield/inbox/<agent_id>.md` only, treats it as data, always exits 0.
3. The Dispatcher moves the inbox file into the run folder, falls back to writing the report, and clears leftovers.
4. On a real run, saved reports equal final messages byte for byte; T1 shows Dispatcher output falls.
5. Without Node, or in an untrusted folder, the fallback saves every report.
6. `tools:` lines, Codex and Cursor unchanged.
7. The script is managed (added to `listManaged` in `src/managed.ts`) and removed by uninstall.

**Depends on:** T1.

## T5. Evidence outside the prompt; the Reviewer lists files first

1. The Developer and Tester send long output to `<run folder>/logs/<role>-<round>-<n>.log`; reports give command, exit code, pass and fail counts, up to 20 failure lines and the log path.
2. `handoffs.md` allows those writes under `<run folder>/logs/` only. The Tester's fresh-evidence rule is unchanged.
3. The Reviewer starts from `git diff --stat <base>` and untracked files, reads diffs in batches by area, notes lockfiles and generated files without reading them line by line (unless the plan touches them), and reviews every changed source file.
4. Tools, not agents, fill mechanical fields such as changed paths.

**Depends on:** T1.

## T6. Each role's rules in its agent body; the Architect reads by mode

1. The installer writes the parts of `handoffs.md` each role needs into its agent body, every tool: at most 600 words per role, all roles installed.
2. Agents no longer read `handoffs.md`; the Dispatcher still does. A test checks every status word in a role's report format appears in its body.
3. Plan mode reads project, decisions, pitfalls and commands memory, and `product.md` only for product behaviour. Ticket and init modes read `project.md` and what the task names.
4. `handoffs.md` and `README.md` say where each copy lives, and that an edit to an installed `handoffs.md` no longer reaches roles.

**Depends on:** T2, T1's baseline. Before C1.

## T7. Dispatcher procedures loaded on demand

1. `dispatcher.md` (2,389 words) keeps its rules and points to one file per procedure.
2. All roles, Claude Code only: `/shield-init` reads at most 1,800 words at start, `/shield-ticket` at most 3,000.
3. Every cross-reference resolves to a file the command reads; an edited `dispatcher.md` gets a `.shield-new`.

**Depends on:** T1 showing these commands matter (else drop), after T6.

## T8. Benchmark the Architect and Reviewer on Sonnet

1. At least three past runs replayed from their base commits, review findings as the answer key.
2. Opus at high effort against Sonnet at medium, nothing else different; T1 records cost, fix rounds, known blocker and major findings caught, and new valid findings.
3. Models in `catalogue.ts` change only if Sonnet catches every known blocker and major finding.
4. Decision recorded, including what it means for M1. No context ticket lands between paired runs.

**Depends on:** T1, after T3 to T7.

## M1. Model scenarios

**Outcome:** the Architect recommends a named scenario per plan, with a reason from its context, and the Dispatcher uses its models. A copy change might run on a small model at low effort; a change crossing service boundaries on a stronger model or higher effort.

1. `catalogue.ts` defines a few scenarios (for example `copy`, `standard`, `cross-cutting`, `high-risk`), each with a "use when" line and models and effort per role and tool, validated by Zod; `npm run catalogue` generates a table in `.agents/models.md`.
2. Plans gain a `## Scenario` section: name and one-sentence reason. Plan approval shows it and the user can change it.
3. The Dispatcher uses the scenario for the roles it covers and the normal table for the rest; with no scenario, nothing changes.
4. No scenario puts the Reviewer or Tester below the settings T8 found safe.
5. T1 reports cost per accepted ticket for at least one run per scenario.

**Depends on:** T8, T1. Replaces run 3's "developer seniorities as model levels": C1 maps seniorities onto scenarios.

## C1. Company roles (run 3)

**Outcome:** optional company roles advise on running a business, feed the ticket flow and, in Claude Code first, "hire" the roles they need. Likely split: C1a (advisers, ticket flow, context file), C1b (hiring).

1. A `company` group: CEO, CTO, CFO, CMO (a CPO only if it isn't the Product Manager by another name), installed and filtered like other roles.
2. `/shield-ask <role> <question>`: a read-only adviser returns a memo saved to the run folder, which can become ticket drafts through `/shield-ticket`.
3. Ticket flow: for example the CMO frames a need, the Product Manager breaks it down, the Product Owner refines it. In runs, a company role answers questions tagged for its area.
4. `.memory/company.md` holds business context: seeded once, never overwritten, even with `--force`.
5. Claude Code: company roles hire through nested subagents, limited in depth and number, using installed agents only, with the user's approval before any build. Every report reaches the Dispatcher.
6. Codex and Cursor: the Dispatcher hires one role at a time; nothing relies on nesting.
7. Developer seniorities (junior, mid-level, senior) map onto M1's scenarios, not new agents.
8. Company roles only propose; nothing reaches outside the repository.

**Decide at its start:** which roles; which ways of working; how far to relax "no role gets the `Agent` tool", kept since 0.3.0 (recommended: company roles in Claude Code only, with limits, noted in the changelog).

**Depends on:** T6, T8, M1.

## M2. Escalation

**Outcome:** a task that proves bigger or riskier than planned moves up a level: junior to mid-level developer, or straight to senior when it touches areas such as authentication or billing.

1. The Developer can report a new status (for example `ESCALATE`) with a reason and the scenario needed; the Dispatcher redispatches at that level, keeping the work on the branch.
2. Areas that escalate straight to the top are listed per project (authentication and billing as examples), and plans mark changes that touch them.
3. Escalation is limited per run, the user can refuse it, and the summary shows old and new settings.
4. Without scenarios, escalation is off and the Developer reports `DONE_WITH_CONCERNS` as today.

**Depends on:** M1, C1's seniority ladder.

## Known issues

Minor findings from the 0.6.0 review:

- **R8:** an edited `.agents/README.md` counts as still reading the old mechanics files, so they are kept with a misleading notice.
- **R9:** a carried file the user also edited says "the next update removes this one", but is kept (safely).
- **R10:** the notice for an edited `.agents/<id>.md` names only the first installed tool's agent file.
- **R11:** "Continuing a run" for review-only runs assumes the user fixed the findings, even when a Developer did.
- **R12:** stale "role files" wording in `handoffs.md`, `.skills/registry.md` and `.skills/principles.md`; `README.md` says "one Markdown file per tool", but Codex agents are TOML.
- **R13:** the Dispatcher and `models.md` say "your tool's section in the shield command" without naming the file.

Open notes from 0.8.0:

- **N1:** the parity command in `AGENTS.md` needs `--skip catalogue-sources,write-path-folders,agent-frontmatter` against 0.7.0 or earlier. Fixed by T1.
- **N2:** agent frontmatter with blank lines, comments or multi-line values is refused with a general message.
- **N3:** not run: Linux with GNU tools, Node 22.18, end-to-end and parity on Node 24.
- **N4:** not run: the generated agents and commands in real Codex and Cursor.

## Done

0.4.0 choose roles; 0.5.0 every role optional; 0.6.0 one file per role and per command; 0.7.0 installer in TypeScript; 0.8.0 role catalogue in `catalogue.ts`.
