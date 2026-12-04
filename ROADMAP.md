# Roadmap

Shield's own work queue, top to bottom. Not installed into projects. Any item that changes an installed file bumps `VERSION`, adds a `CHANGELOG.md` entry and passes "Verify" in `AGENTS.md`. Claude Code comes first. Word counts were measured on an all-roles 0.8.0 install; savings are hypotheses until measured against `scripts/token-baseline.md`.

> **A1 is built (0.12.0). T8 is done: Opus is kept for the Architect and the Reviewer.** Nothing after it is. T6 is shelved.

## Goals

Set by the user on 04/12/2026, as soon as possible: choose which roles a project gets and add more later; use far fewer tokens than shield first did (micro-optimisations can wait); make roles beyond software installable; and describe what shield is to match.

Shield is mainly for its author for now: building new codebases and improving existing ones, then scoping business ideas, helping to run a business where possible, and more. Solo founders and teams may follow naturally; it is not a goal. Whether a role only advises or also produces things depends on the role.

## Queue

1. R: Run shield on a real project and measure it
2. A1: Add roles to an installed project
3. T8: Benchmark the Architect and Reviewer on Sonnet (done, no change)
4. D1: Roles and messaging (can run alongside)
5. C1a: Research advisers

Later: M1 model scenarios, M2 developer seniorities and escalation, C1b business roles and hiring, T6, T2, T7, known issues.

## R. Run shield on a real project and measure it

The user runs shield on one of their own projects in a fresh Claude Code session. `pnpm meter` gives the cost; add the numbers (numbers only) to `scripts/token-baseline.md`. The run also settles T4's AC4.

## A1. Add roles to an installed project

**Status:** built in 0.12.0.

**Outcome:** the user adds roles to a project that already has shield without restating the roles it has (`--add-roles`). Today `--update --roles <list>` replaces the whole list.

## D1. Roles and messaging

A discussion, not a build. Settle the research advisers (what each is asked, what it hands back, what it may reach, such as the web), then rewrite how shield describes itself, including what "S.H.I.E.L.D" stands for.

Proposed, not yet agreed: "A team you assemble for your project. Pick the roles you need. Each has a clear job, hands you something you can check, and nothing important happens without your approval."

"Agents of S.H.I.E.L.D" is also Marvel's name: a trademark risk if shield is ever promoted publicly.

## T4. Save reports without the Dispatcher rewriting them (Claude Code)

1. Verify first: a Stop hook in a `shield-*` agent's frontmatter runs and receives `agent_type`, `agent_id` and `last_assistant_message`, and the Dispatcher sees the agent id. If not, record the version and result and close.
2. `.claude/hooks/shield-save-report.mjs` acts only on types `^shield-[a-z-]+$` and ids `^[A-Za-z0-9_-]+$`, writes the message byte for byte to `.shield/inbox/<agent_id>.md` only, treats it as data, always exits 0.
3. The Dispatcher moves the inbox file into the run folder, falls back to writing the report, and clears leftovers.
4. On a real run, saved reports equal final messages byte for byte; T1 shows Dispatcher output falls.
5. Without Node, or in an untrusted folder, the fallback saves every report.
6. `tools:` lines, Codex and Cursor unchanged.
7. The script is managed (added to `listManaged` in `src/managed.ts`) and removed by uninstall.

**Depends on:** T1 (done).

**Status:** built in 0.9.0. AC4 is pending a real run in a fresh Claude Code session; record it in `scripts/token-baseline.md`, then close T4.

**Probe** (04/12/2026, Claude Code 2.1.331, a throwaway agent covering default and auto mode):

```
C1 PASS  6 SubagentStop records
C2 FAIL  9 records
C3 PASS  4 agents, 4 agent ids in main transcripts
C4 PASS  2 hand-back agents, 3 hand-back records
C5 PASS  2 text agents
C6 PASS  modes seen: default, auto
C7 PASS  first capture before first receipt, per agent
C8 PASS  resume captured: hand-back true, text true
C9 PASS  CLAUDE_PROJECT_DIR is the probe folder
GATE FAIL
```

C1 to C9 check, in order: the frontmatter Stop hook runs as `SubagentStop`; `agent_type`, `agent_id` and `last_assistant_message` are present and well formed; the main session sees the same agent id; the hand-back capture is byte-equal; the final-text capture is byte-equal; `permission_mode` is `auto` exactly when the hand-back is used; capture comes before receipt; a resumed agent is captured again; `CLAUDE_PROJECT_DIR` is correct.

**Gate overridden by the user:** counted as passed, and T4 built. C2 failed only because the three auto-mode `SubagentStop` inputs had no `last_assistant_message`; `agent_type` and `agent_id` were well formed on all nine records. The check was stricter than the design, which never reads that field in auto mode, where the report comes from the hand-back.

## T8. Benchmark the Architect and Reviewer on Sonnet

1. At least three past runs replayed from their base commits, review findings as the answer key.
2. Opus at high effort against Sonnet at medium, nothing else different; T1 records cost, fix rounds, known blocker and major findings caught, and new valid findings.
3. Models in `catalogue.ts` change only if Sonnet catches every known blocker and major finding.
4. Decision recorded, including what it means for M1. No context ticket lands between paired runs.

**Depends on:** T1, T3, T5 (done).

**Status:** done on 04/12/2026, no version change. Both roles benchmarked; each Sonnet plan was judged against what the Opus plan anticipated. Benchmark cost about $5.86 (estimate was $40 to $80).

**Decision:** keep Opus at high effort for both roles.
- Reviewer: Sonnet at medium missed the known finding on the t3 base (0 of 1; it reported it as minor, which counts as missed) and approved with one known finding unresolved.
- Architect: Sonnet at medium anticipated 0 of 1, as Opus did, but its plan could not meet a ticket AC (a confirmed likely-major defect that the Opus plan avoids), so it failed the gate.

**Method:** each role's first Sonnet replay failed its gate on the first base run (t3), so the remaining replays were skipped. That leaves one replay per role and no Opus Reviewer replay, and one confirmed miss is enough to keep Opus. Figures are in `scripts/token-baseline.md`. The meter and roles base runs were seeded but not replayed.

**For M1:** the floor for both the Reviewer and the Architect is Opus at high effort, the lowest settings T8 found safe. Sonnet was not shown safe for either role.

## C1a. Research advisers

**Outcome:** optional roles that help research viable business opportunities: a market researcher, an evidence reviewer and a venture planner. The user's first roles beyond software.

1. They are installed and filtered like other roles, in their own group.
2. The user can ask one a question (for example `/shield-ask <role> <question>`) and get a memo saved to the run folder, which can become ticket drafts through `/shield-ticket`.
3. Each role's file says whether it only advises or also produces documents.
4. Business context lives in a `.memory/` file that is seeded once and never overwritten, even with `--force`.
5. Nothing reaches outside the repository; reading the web, where a role needs it, is decided in D1.

**Depends on:** D1. Not on M1, T6 or T8.

## M1. Model scenarios

**Outcome:** the Architect recommends a named scenario per plan, with a reason from its context, and the Dispatcher uses its models. A copy change might run on a small model at low effort; a change crossing service boundaries on a stronger model or higher effort.

1. `catalogue.ts` defines a few scenarios (for example `copy`, `standard`, `cross-cutting`, `high-risk`), each with a "use when" line and models and effort per role and tool, validated by Zod; `pnpm catalogue` generates a table in `.agents/models.md`.
2. Plans gain a `## Scenario` section: name and one-sentence reason. Plan approval shows it and the user can change it.
3. The Dispatcher uses the scenario for the roles it covers and the normal table for the rest; with no scenario, nothing changes.
4. No scenario puts the Reviewer or Architect below Opus at high effort, the lowest settings T8 found safe. The Tester is not covered by T8; its floor is decided here.
5. T1 reports cost per accepted ticket for at least one run per scenario.

**Depends on:** T8 (done), T1 (done). Developer seniorities (M2) map onto these scenarios.

## M2. Developer seniorities and escalation

**Outcome:** junior, mid-level and senior developers, mapped onto M1's scenarios, and a task that proves bigger or riskier than planned moves up a level, straight to senior when it touches areas such as authentication or billing.

1. Whether seniorities are separate roles or settings of the Developer is decided at its start.
2. The Developer can report a new status (for example `ESCALATE`) with a reason and the scenario needed; the Dispatcher redispatches at that level, keeping the work on the branch.
3. Areas that escalate straight to the top are listed per project, and plans mark changes that touch them.
4. Escalation is limited per run, the user can refuse it, and the summary shows old and new settings.
5. Without scenarios, escalation is off and the Developer reports `DONE_WITH_CONCERNS` as today.

**Depends on:** M1.

## C1b. Business roles and hiring

**Outcome:** roles for running a business (CEO, CTO, CFO, CMO; a CPO only if it isn't the Product Manager by another name) advise, feed the ticket flow and, in Claude Code first, "hire" the roles they need.

1. Ticket flow: for example the CMO frames a need, the Product Manager breaks it down, the Product Owner refines it. In runs, a company role answers questions tagged for its area.
2. Claude Code: these roles hire through nested subagents, limited in depth and number, using installed agents only, with the user's approval before any build. Every report reaches the Dispatcher.
3. Codex and Cursor: the Dispatcher hires one role at a time; nothing relies on nesting.

**Decide at its start:** which roles; which ways of working; how far to relax "no role gets the `Agent` tool", kept since 0.3.0 (recommended: these roles in Claude Code only, with limits, noted in the changelog).

**Depends on:** C1a, M1.

## T2. Each command carries only its own tool's steps

**Outcome:** each command carries only its reader's steps (`/shield` in Claude Code is 1,486 words with all tools installed, 641 alone). Likely files: `src/skills.ts`, the three `shield-mechanics.md` files.

1. All tools installed: each `.claude/skills/<command>/SKILL.md` has only `## In Claude Code`; `/shield` at most 700 words.
2. One line sends Codex and Cursor to `.agents/skills/<command>/SKILL.md`, only when that copy is installed.
3. `.agents/skills/*` holds only the installed Codex and Cursor sections.
4. Single-tool installs byte-identical to the previous release.
5. The "no section for your tool" instruction stays; role-set checks pass.
6. The check that every command has a section per installed tool is replaced by checks for AC1 to AC3.

**Depends on:** S1 (done).

## T7. Dispatcher procedures loaded on demand

1. `dispatcher.md` (2,389 words) keeps its rules and points to one file per procedure.
2. All roles, Claude Code only: `/shield-init` reads at most 1,800 words at start, `/shield-ticket` at most 3,000.
3. Every cross-reference resolves to a file the command reads; an edited `dispatcher.md` gets a `.shield-new`.

**Depends on:** T1 (done) showing these commands matter (else drop). Not before the new roles.

## T6. Each role's rules in its agent body; the Architect reads by mode

1. The installer writes the parts of `handoffs.md` each role needs into its agent body, every tool: at most 600 words per role, all roles installed.
2. Agents no longer read `handoffs.md`; the Dispatcher still does. A test checks every status word in a role's report format appears in its body.
3. Plan mode reads project, decisions, pitfalls and commands memory, and `product.md` only for product behaviour. Ticket and init modes read `project.md` and what the task names.
4. `handoffs.md` and `README.md` say where each copy lives, and that an edit to an installed `handoffs.md` no longer reaches roles.

**Depends on:** T1's baseline (done).

**Status:** shelved on 04/12/2026. Its plan measured the saving at about 750 to 850 words per dispatch, roughly 1% of a run's cached tokens.

## Known issues

Minor findings from the 0.6.0 review:

- **R8:** an edited `.agents/README.md` counts as still reading the old mechanics files, so they are kept with a misleading notice.
- **R9:** a carried file the user also edited says "the next update removes this one", but is kept (safely).
- **R10:** the notice for an edited `.agents/<id>.md` names only the first installed tool's agent file.
- **R11:** "Continuing a run" for review-only runs assumes the user fixed the findings, even when a Developer did.
- **R12:** stale "role files" wording in `handoffs.md`, `.skills/registry.md` and `.skills/principles.md`; `README.md` says "one Markdown file per tool", but Codex agents are TOML.
- **R13:** the Dispatcher and `models.md` say "your tool's section in the shield command" without naming the file.

Open notes from 0.8.0:

- **N2:** agent frontmatter with blank lines, comments or multi-line values is refused with a general message.
- **N3:** not run: Linux with GNU tools, Node 22.18, end-to-end and parity on Node 24.
- **N4:** not run: the generated agents and commands in real Codex and Cursor.

Open minor findings from 0.9.1 to 0.11.0:

- The log command in the Developer and Tester redirects only the last command of a chain; tell them to wrap it in `( )`.
- `pnpm meter` counts every word of a call that mentions `plan.md`, so combined reads overcount.
- The report hook's `isObject` excludes arrays; `src/guards.ts`'s includes them.

## Done

0.4.0 choose roles; 0.5.0 every role optional; 0.6.0 one file per role and per command; 0.7.0 installer in TypeScript; 0.8.0 role catalogue in `catalogue.ts`; 0.9.0 and 0.9.1 reports saved by a hook (T4, still open until R); 0.10.0 plans with the contract first (T3); 0.11.0 command output in logs and the Reviewer listing files first (T5); 0.12.0 add roles to an installed project (A1); T8 model benchmark, Opus kept for the Architect and Reviewer (no version).

T3's paired measurement was dropped on 04/12/2026 in favour of real-project figures (R), so its saving is never shown on its own. Its protocol is in this file's history at f52065a.

Development only, no version: T1 token meter (`pnpm meter`) with its baseline in `scripts/token-baseline.md`, and the parity command in `AGENTS.md` fixed (N1).
