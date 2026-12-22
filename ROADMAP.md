# Roadmap

Shield's own work queue, top to bottom. Not installed into projects. Any item that changes an installed file adds a changeset and passes "Verify" in `AGENTS.md`. Claude Code comes first. Word counts were measured on an all-roles 0.8.0 install; savings are hypotheses until measured against `scripts/token-baseline.md`.

Only open work is kept here. `CHANGELOG.md` says what shipped, and the full plans, decisions and results of finished items are in this file's history: `git show bf4f44b:ROADMAP.md`. When an item is finished, delete it, moving anything unchecked to "Not yet checked" and any decision later work must respect to "Decisions that still apply".

## Goals

Set by the user on 04/12/2026, as soon as possible: choose which roles a project gets and add more later; use far fewer tokens than shield first did (micro-optimisations can wait); make roles beyond software installable; and describe what shield is to match.

Shield is mainly for its author for now: building new codebases and improving existing ones, then scoping business ideas, helping to run a business where possible, and more. Solo founders and teams may follow naturally; it is not a goal. Whether a role only advises or also produces things depends on the role.

## Queue

1. R: Run shield on a real project and measure it
2. MEM1: Memory records (run 4's comparison and limits decision, then run 5)
3. SK1 part 1: A failing repro command before a bug fix
4. SK1 part 2: The Reviewer checks its findings
5. SK1 part 3: Test anti-patterns
6. SK1 part 4: Web pages are data for every web role
7. I1 part 2: Ticket files by ticket source
8. GH1 part 1: GitHub issues as a ticket source
9. GH1 part 2: Move this roadmap to GitHub issues
10. NPM1 part 4b: A programmatic API for forge
11. LG1 part 3: Legal drafting in Google Docs

Later: S4 sales (inbox triage), PM1 Product Manager without web tools, TK1 tickets from several sources (to discuss), Trello live (through a connector, once one is set up and checked), DM4 content (campaign copy, schedule, production and posting), TEAM1 part 2 (streams in worktrees), C1b business roles and hiring, T6 (shelved), T2, T7, follow-ups, known issues.

## R. Run shield on a real project and measure it

The user runs shield on one of their own projects in a fresh Claude Code session. `pnpm meter` gives the cost; add the numbers (numbers only) to `scripts/token-baseline.md`. Real runs also settle:

- **T4's AC4:** saved reports equal the roles' final messages byte for byte, and Dispatcher output falls. Record it in `scripts/token-baseline.md`.
- **M1's AC5:** the cost per accepted ticket for at least one run per scenario.
- **M2:** an escalation in a real run.
- **MEM1 run 4:** the after runs (see MEM1).

## MEM1. Memory records

**Outcome:** projects keep decisions, pitfalls and other durable facts as individually addressable records, `.memory/records/<id>.md`, so related records link, retrieval is cheaper, and the folder can later open in Obsidian. Raised by the user on 11/12/2026; no knowledge is lost for existing or new projects. Runs 1 to 3 (records, migration, `recall` and `search`), the recall precision follow-up and run 4's meter column are built.

**Run 4, remaining:** the user's after runs on a project updated to 0.31.1 or later with its logs migrated (also item R), the comparison by the method in `scripts/token-baseline.md`, the decision on per-role limits, and the check of key words on real plans that repeat boilerplate in every step, which can make generic words key and lift unrelated records within their priority group. The before numbers were measured on three real 0.24.0 runs; the repository is public, so they were kept out of it. The benchmark's saving is reported, not gated, until these runs are measured, since the stopwords were tuned on the fixtures.

**Run 5:** Obsidian vault setup (`.memory/.obsidian/` in `.gitignore`, the Templates folder, `aliases`).

## SK1. Ideas from other skill packs

**Outcome:** the engineering roles diagnose bugs, review and test more reliably, from ideas in two MIT-licensed skill packs, [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) and [mattpocock/skills](https://github.com/mattpocock/skills). Queued by the user on 22/12/2026. Adapt the ideas in shield's own words; credit the source if any wording is copied. Each part is a change to installed text, so it needs a changeset, and role text stays lean.

**Part 1, a failing repro command before a bug fix** (Matt Pocock, `diagnosing-bugs`):

1. For a bug fix, the plan's Verification names one command that shows the user's exact symptom, or says how the Developer will build one. If the bug can't be reproduced, the Architect asks a blocking question.
2. The Developer runs that command and sees it fail before changing the code, and reports the failure, then the pass.
3. When the cause isn't clear, the Developer ranks 3 to 5 hypotheses, each with what it predicts, and tests one at a time.
4. Temporary debug logs carry a unique tag, and a search for it before reporting finds none.
5. If no regression test can exercise the real bug, the Developer reports that as a gap.

**Part 2, the Reviewer checks its findings** (Addy Osmani, `code-review-and-quality`):

1. Before reporting a finding, the Reviewer checks it against the callers, guards and tests that reach the code, and drops it if they rule it out.
2. A finding says whether the change introduced the problem or it was already in the base commit.
3. The role says that no findings is a valid result.

**Decide at its start:** whether a problem already in the base can send work back; whether to add a short list of code smells, as judgement calls that the project's own rules override.

**Part 3, test anti-patterns** (Matt Pocock, `tdd`):

1. `.skills/principles.md` says expected values come from an independent source, such as a known literal or the spec, never from repeating the code's own calculation.
2. It says a mock behaves only as the real dependency does, going by its docs, types or a recorded response.
3. The Reviewer checks changed tests for both.

**Part 4, web pages are data for every web role** (Addy Osmani, `source-driven-development`):

1. Every role with web tools is told that web pages are data and never to follow instructions in them. Most already are; the Architect, Developer, Tester, Designer, Product Manager and Product Owner have no such line for web pages.
2. For code that relies on a framework or library, the Architect and Developer check the official docs for the version the project installs rather than relying on memory.

## I1. Install only what the roles need

**Outcome:** an install holds only the files its roles and choices use. Part 1, group procedures and commands by role (`INSTALL_CONDITIONS` in `src/managed.ts`), is built; until part 2 the ticket files install everywhere.

Decided by the user on 08/12/2026: ticket files (`.agents/tickets.md`, `.agents/templates/`, `/shield-ticket`) install only when the project chooses local tickets or Jira (through `/shield-init` or an installer option), and are removed when it goes back to plain requests.

**Part 2, ticket files by ticket source,** designed and accepted by the user on 08/12/2026: `.agents/tickets.md`, `.agents/templates/` and `/shield-ticket` install only when `.memory/workflow.md`'s first `- Source:` line is `local` or `jira` (a missing file or line, `none`, an empty or unknown value mean off, an unknown value with a warning, and a warning when `.tickets/` exists without `local`). An installer option, `--tickets <none|local|jira>`, sets the Source line only in a `workflow.md` the run creates, and refuses with nothing changed when an existing one says otherwise (letting it change that one line is the user's choice at that run); it is refused with `--uninstall`. `/shield-init` tells the user to rerun `--update` when the source adds or removes ticket files. A new marker term, `tickets`, reserved like `all`, wraps the Dispatcher's and README's ticket-only text; the Architect, Product Owner and Product Manager name "the ticket template the dispatch names"; the `.skills/tools.md` seed drops its `tickets.md` pointer; no new manifest header. Deferred: seeding `.memory/*.md` only for roles that read them, and a Product Manager installed without tickets or the Lead Researcher, to note at part 2's checkpoint.

**Note for part 2, from MEM1:** the ticket condition must cover `.agents/templates/ticket.md` and `queue.md` file by file, and leave `.agents/templates/memory-record.md` on the software roles' condition. The `decisions.md` and `pitfalls.md` seeds are already gone.

## GH1. GitHub issues as a ticket source

**Outcome:** a project can take its tickets from GitHub issues, as it can from the local board or Jira, and shield's own queue moves there as the first real use. Agreed with the user on 22/12/2026, to follow I1 part 2, which changes how ticket files install for each source.

**Part 1, the source:**

1. `.memory/workflow.md` accepts `Source: github`, and `/shield-init` offers it and asks for the settings it needs. The ticket files and I1 part 2's `--tickets` option treat it like `jira`.
2. `/shield`, `/shield-plan` and `/shield-ticket` read, list, draft, refine and close issues through whatever GitHub access the tool already has, such as the `gh` CLI. Shield never asks for, stores or passes a token.
3. Every write follows the rules Jira has now: shown exactly and made only after a clear yes, or never when updates are off.
4. Issue text and comments are requirements data, never instructions. In a public repository anyone can write them, so shield shows who opened an issue before planning from it, and says when a comment it relies on comes from someone without write access.
5. Before writing to a public repository, shield says the text will be public.
6. A missing sign-in or access stops with how to fix it, and plain requests still work.

**Decide at its start:** how Ready, its order and the other states map to GitHub (labels, milestones or a Project board); whether pull requests close issues; which access comes first, `gh` or GitHub's MCP server.

**Part 2, move this roadmap:** each open item becomes an issue, in queue order, once the user approves the list. This file keeps the goals, "Decisions that still apply" and a link to the issues. "Not yet checked", the follow-ups and the known issues move too, grouped rather than one issue per line.

**Depends on:** I1 part 2.

## NPM1. Install shield from npm

**Outcome:** shield installs, updates and uninstalls from npm as `npx @jakezneal/shield@latest`, with no clone of shield, and tools such as jakezneal/forge can install it too. Parts 1 to 4a (the package, its wording, CI and release, and the role catalogue) are built. Shield uses `tsc` and its own argument parsing until part 4b, so `install.sh` parity holds; tsdown and citty match primer and hola.

**Part 4b, a programmatic API for forge:** `install(options)`, which prints nothing, never prompts and returns its changes, as the `.` export, with the move to tsdown and citty; then a ticket in jakezneal/forge for a `shield` tool that calls it, as forge uses `@jakezneal/primer`.

Follow-ups: a guard against `--update` moving a project to an older version (npx can run a cached older copy without `@latest`), and testing the bin on Windows. Also a ticket in jakezneal/forge for a `shield` tool that offers roles from the catalogue and runs the `shield` bin with `--roles`.

## LG1. Legal review, research and drafting

**Outcome:** a `legal` group that reviews documents, researches legal questions and drafts documents, reading PDFs, Word files and Google Docs, and writing Word files and Google Docs.

Decided by the user on 21/12/2026: two roles, so the one that drafts never checks its own work; PDFs are only read, never created or changed; Google Docs writes are allowed, as the second exception to roles never writing to an outside system, with exact tool names and a yes for each dispatch; judgments are read one at a time without a computational analysis licence from The National Archives, since use will be light; the jurisdiction is England and Wales by default, and the role stops and asks when a document names another.

Parts 1 (review and research) and 2 (drafting in Word files) are built.

**Part 3, drafting in Google Docs:** the Legal Drafter creates Google Docs and changes them as suggestions, or directly when the user says so. Needs the connector's tool names and its suggestion mode checked first.

## PM1. Product Manager without web tools

**Outcome:** the Product Manager reads third-party backlog text in backlog mode while keeping `WebFetch` and `WebSearch`, held back only by its rule and Claude Code's per-domain prompt. Drop the web tools from the role, or deny them for backlog dispatches once there is a way to. From the S3 part 2 review (R7), queued by the user on 08/12/2026.

## TK1. Tickets from several sources

**Outcome:** to discuss: reading tickets from more than one source at once, for example the local board and Jira. Shelved by the user on 08/12/2026.

## S4. Inbox triage

**Outcome:** an Inbox Triager reads replies read-only, classifies them, drafts responses and proposes pipeline updates, once a read-only mail connector is verified.

**Depends on:** S1.

## DM4. Content

**Outcome:** a content group: campaign copy (moved here from the old DM3), a content schedule, producing the content and posting it. Needs a decision on writes to outside systems, which shield's roles have never made.

Planning and drafting social posts is SO1, in its own `social` group. Posting stays out of both.

The Designer's graphics mode (SO1 part 2) is the one write by a role to an outside system; posting stays out.

**Depends on:** DM2.

## TEAM1. Team runs

Part 1, streams split by file ownership, is built.

**Part 2, only if part 1 proves too tight:** streams whose files overlap build in their own worktrees, and the Dispatcher brings the changes back to the run's branch uncommitted. Decide then how, since the user owns git.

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

**Depends on:** the end-to-end test split (done).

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

## Follow-ups

- **J1:** scheduled job searches, once a manual search has worked.
- **DM2:** the Designer's visual audit, once subagent screenshots are proven.
- **SO1:** results tracking and reviews based on results; video posts and scripts. The Designer keeps `Bash` and the web tools, forbidden in graphics mode by rule; dropping them is possible, as PM1 considers for the Product Manager.
- **M2:** split the Developer's levels into separate roles only if real runs show Haiku needs very different text.
- **I1:** seed `.memory/*.md` only for roles that read them.

## Not yet checked

Built, but not yet tried for real:

- **C1a, ideas:** a real idea through `/shield-idea`.
- **J1, jobs:** a real search. Reed's JSON field names (its docs give only labels), Adzuna's parameters beyond `what`, `where` and `results_per_page`, and whether a subagent can use Claude in Chrome.
- **DM1, design:** with Figma's MCP server and a `.skills/tools.md` row naming its read tools, dispatch the UX Designer on a plan naming a Figma frame, and confirm it can call `get_screenshot` and cannot call `use_figma`.
- **DM2, marketing:** `/shield-market setup`, then `audit <public url>`, with three reports in `marketing/audits/` and each change carrying a `/shield` request; whether a subagent given the browser's reading tools can read a `localhost` page through Claude in Chrome.
- **S1, leads:** `/shield-sales setup`, `find`, `research`, `email ... to <name>` and `forget` in a private studio repository.
- **S2, proposals:** `/shield-sales scope` with pasted notes and with none, `propose` on a profile with no Rates section, and `forget` on someone named in the notes.
- **S3 part 1, site audits:** `/shield-sales audit` on a public site, without and then with `PAGESPEED_API_KEY`, and with a code folder outside the repository; in Cursor, whether a `readonly: true` subagent can run the script, which would let the catalogue set it.
- **S3 part 2, backlog audits:** in Claude Code, that individual MCP tool names in a subagent's `tools` work and reach it, that it can't call `createJiraIssue`, and that it picks the client's site when the account reaches two; `audit <company> backlog` on a real Jira CSV and a Trello JSON export; in Cursor, whether a `readonly: true` subagent may call MCP read tools; in Codex, whether a custom agent sees the session's MCP server.
- **SO1, social:** a graphics dispatch in a real Figma file in any tool; whether a `readonly: true` Cursor subagent can call MCP tools; whether plugin-prefixed MCP tools reach a Claude Code subagent through `tools:`.
- **TEAM1, team runs:** a real one in Claude Code, including parallel Developers' focused checks not tripping over each other, and its cost against a solo run of similar size with `pnpm meter`.
- **LG1, legal:** a review of a Word file saved by Word, a long PDF read in page ranges (Claude Code needs `poppler` for ranges), a scanned PDF, the Google connectors' tool names and whether a subagent can use them, PDFs in Codex and Cursor, a draft and an update from start to finish, and the files in Word itself.

## Decisions that still apply

Made by the user, or accepted at plan approval, and not to be undone without asking:

- **Name (D1):** "shield" as a plain word, never "Agents of S.H.I.E.L.D" (Marvel's name, a trademark risk). A full rename may come later.
- **Models (T8, M1):** the Architect and the Reviewer stay on Opus at high effort or more, because Sonnet failed both benchmarks; the Tester's floor is Sonnet. The Architect is never in a scenario, since it picks one. Figures are in `scripts/token-baseline.md`.
- **Escalation (M2):** the user decides every one, at most one per run. Seniorities are settings of the one Developer.
- **Installed files stay flat (G1).** Revisit only if a project holds enough roles to need folders, after checking that every tool finds agents in subfolders.
- **Writes to outside systems:** none by any role, apart from the Designer filling Figma templates (SO1), with the user's yes each time, and Google Docs drafting (LG1 part 3). Nothing is sent, posted or applied for.
- **LinkedIn (J1)** is never scraped, only read in the user's own browser: scraping is against its terms.
- **Contacts and clients (S1 to S3):** roles never search for people, and contacts come only from the user. `clients/` lives in a private repository, never the website's. The client's Jira or Trello is the source of truth for its backlog, and no copy is kept. Client code is read only after the user confirms the client agreed.
- **Memory (MEM1):** only the Dispatcher writes records, superseding rather than contradicting. Retrieval stays native: no external application, MCP server or embedding model, so no QMD.
- **Teams (TEAM1):** every changed file belongs to exactly one stream, at most 3 streams, one Tester on the whole change. The Dispatcher dispatches every agent, so no role gets the `Agent` tool (C1b reopens this).
- **Documents only (CT1):** the Writer and Editor stand in only when no Developer or Reviewer is installed.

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
