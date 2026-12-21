# Roadmap

Shield's own work queue, top to bottom. Not installed into projects. Any item that changes an installed file adds a changeset and passes "Verify" in `AGENTS.md`. Claude Code comes first. Word counts were measured on an all-roles 0.8.0 install; savings are hypotheses until measured against `scripts/token-baseline.md`.

> **A1 is built (0.12.0). T8 is done: Opus is kept for the Architect and the Reviewer. D1 is settled; D2 (0.13.0), G1 (0.14.0), C1a (0.15.0), M1 (0.16.0), M2 (0.17.0), J1 (0.18.0), DM1 (0.20.0), DM2 (0.21.0), S1 (0.22.0), S2 (0.23.0), S3 part 1 (0.24.0) and S3 part 2 (0.25.0) are built.** Nothing after it is. T6 is shelved.

## Goals

Set by the user on 04/12/2026, as soon as possible: choose which roles a project gets and add more later; use far fewer tokens than shield first did (micro-optimisations can wait); make roles beyond software installable; and describe what shield is to match.

Shield is mainly for its author for now: building new codebases and improving existing ones, then scoping business ideas, helping to run a business where possible, and more. Solo founders and teams may follow naturally; it is not a goal. Whether a role only advises or also produces things depends on the role.

## Queue

1. R: Run shield on a real project and measure it
2. A1: Add roles to an installed project
3. T8: Benchmark the Architect and Reviewer on Sonnet (done, no change)
4. D1: Roles and messaging (settled)
5. D2: Describe shield as agreed (done)
6. G1: Role groups (done)
7. C1a: Research advisers (done; not yet tried on a real idea)
8. M1: Model scenarios (done; AC5 waits for real runs)
9. M2: Developer seniorities and escalation (done; not yet seen in a real run)
10. J1: Job search (done; not yet tried on a real search)
11. DM1: Design disciplines (done; Figma review not yet tried in a real project)
12. DM2: Marketing website audit (done; not yet tried on a real site)
13. S1: Lead research and outreach (done; not yet tried on a real search)
14. S2: Scoping and proposals (done; not yet tried on a real call)
15. S3 part 1: Client site audits (done; not yet tried on a real client's site)
16. S3 part 2: Client backlog audit (done; not yet tried on a real client's backlog)
17. I1 part 1: Group procedures and commands by role (done)
18. NPM1 part 1: The npm package and its bin (done)
19. MEM1: Memory records (runs 1 to 3, the recall precision follow-up and run 4's meter column built; the after runs, comparison and limits decision, and run 5 to come)
20. I1 part 2: Ticket files by ticket source
21. NPM1 part 2: Installer wording for npm and clones (done)
22. NPM1 part 3: CI, release and the first publish (built; the owner publishes after the merge)
23. NPM1 part 4a: The role catalogue for forge (built)
24. NPM1 part 4b: A programmatic API for forge
25. CT1: Writer and Editor for documents-only repositories (built)
26. DOC1: Role group docs (built)
27. SO1 part 1: Social planning and drafting (built)
28. SO1 part 2: Social graphics in Figma (built; not yet tried in a real Figma file)
29. TEAM1 part 1: Team runs by file ownership (built; not yet tried in a real run)
30. LG1 part 1: Legal review and research (built; not yet tried on a real document)
31. LG1 part 2: Legal drafting in Word files (built; not yet tried on a real document)
32. LG1 part 3: Legal drafting in Google Docs

Later: S4 sales (inbox triage), PM1 Product Manager without web tools, TK1 tickets from several sources (to discuss), Trello live (through a connector, once one is set up and checked), DM4 content (campaign copy, schedule, production and posting), C1b business roles and hiring, T6, T2, T7, known issues.

## R. Run shield on a real project and measure it

The user runs shield on one of their own projects in a fresh Claude Code session. `pnpm meter` gives the cost; add the numbers (numbers only) to `scripts/token-baseline.md`. The run also settles T4's AC4.

## A1. Add roles to an installed project

**Status:** built in 0.12.0.

**Outcome:** the user adds roles to a project that already has shield without restating the roles it has (`--add-roles`). Today `--update --roles <list>` replaces the whole list.

## D1. Roles and messaging

**Status:** settled on 04/12/2026, a discussion with no build. Its decisions are carried into D2, G1 and C1a below.

- **Brief:** each idea sets its own limits: money the user will put in, hours a week, skills, target income and timeline (the stop line), what's ruled out, risk tolerance, solo or with partners, exit or lifestyle.
- **Folders:** an `ideas/` folder with one shield install (venture roles only) and a subfolder per idea. A business that goes ahead gets its own folder, seeded from the business plan.
- **Name:** "shield" as a plain word, in prose too. "Agents of S.H.I.E.L.D" (Marvel's name, a trademark risk) and the software-only expansion are dropped. A full rename may come later, not now.

## D2. Describe shield as agreed

**Status:** built in 0.13.0. The README mentions venture roles as on the way, not as installable.

**Outcome:** shield describes itself in the wording agreed in D1, and no longer as "Agents of S.H.I.E.L.D" or "Software Heuristic Intelligence & Engineering Logistics Dispatcher".

1. `README.md` opens with:

   > **shield** is a team of AI roles you assemble for each project. Pick the roles you need and add more later. Each has a clear job and hands you something you can check, and nothing important happens without your approval.
   >
   > Roles come in groups: engineering roles plan, build, review and test code; venture roles research a business idea, check the evidence and tell you whether it's worth pursuing. More groups are on the way.

2. `.agents/README.md` is headed "shield", and `templates/AGENTS.block.md`'s heading becomes "shield agent team". Prose elsewhere says "shield", not "S.H.I.E.L.D".
3. Commands, `shield-*` prefixes and the installer are unchanged. Updating an installed project replaces its unedited block and files as usual.

**Depends on:** D1. Venture roles are mentioned before C1a ships them; drop that clause if D2 lands well ahead of C1a.

## G1. Role groups

**Status:** built in 0.14.0. AC3 was already true: `--roles` and `--add-roles` (0.12.0) already took group names. AC5: installed files change only in `.agents/roles.md`'s group column; parity against 0.13.0, with its group renamed, differs only in error messages that name a source's folder.

**Outcome:** roles are grouped so the catalogue can grow to many groups (engineering, venture, c-suite, marketing, product, social, content), and a project can take a whole group.

1. `delivery` becomes `engineering` in `catalogue.ts`, and groups are added as their roles arrive.
2. Agent sources move into a folder per group (for example `.claude/agents/engineering/shield-architect.md`). The catalogue and the folder can't disagree: either the group comes from the folder, or a test fails when they differ.
3. `--roles` and `--add-roles` accept a group name as well as role ids.
4. Installed files stay flat in every tool. Revisit only if a project ever holds enough roles to need it, after checking that Claude Code, Codex and Cursor find agents in subfolders.
5. Existing installs update with no change to their installed files beyond the version, shown with `tests/parity.sh`.

**Depends on:** nothing. C1a adds the `venture` group.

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

**Status:** built in 0.15.0, driven by `/shield-idea` (`new`, a question, `review`, `verdict`, `plan`). Decided while building: the Market Researcher writes its memos and tables itself (the reviewer and planner stay read-only); the researcher is needed by the reviewer and the reviewer by the planner; the brief is written per idea by the Dispatcher, not seeded by the installer; outputs live in the idea folder. Not yet tried on a real idea.

**Outcome:** optional roles that help research viable business opportunities: a market researcher, an evidence reviewer and a venture planner. The user's first roles beyond software.

1. They are installed and filtered like other roles, in the `venture` group (display name "Venture").
2. **Market researcher:** asked one focused question at a time, for quick back-and-forth while the user soundboards (for example `/shield-ask <role> <question>`). Hands back a short memo, answer first, then each claim with its source and the date read, then what it couldn't find; numbers carry their method. Produces supporting tables (CSV, a source per row) where they strengthen the evidence. Answers are marked unreviewed.
3. **Evidence reviewer:** runs at a checkpoint, when the user asks and automatically before the venture planner. With a fresh context it re-reads sources for everything since its last run and marks each claim supported, weak or unsupported, saying why, with a follow-up question for each weak or unsupported one. The user decides whether to ask again or drop the claim. It writes only its report and never edits memos or tables or finds evidence itself.
4. **Venture planner:** on request, after a reviewer checkpoint, one page: the opportunity in a sentence, fit with each of the brief's limits (met, at risk or broken), main risks, assumptions still to test (weak claims included), the cheapest next test with its money and hours, and a verdict: continue, change course or stop. Uses supported claims only; weak ones become assumptions. As a separate, later step it writes the business plan (customer, offer, pricing, channels, costs, milestones, remaining assumptions, handover) that seeds a business's own folder.
5. **Brief:** the main session asks for the idea in a sentence and the limits listed in D1 ("don't know yet" allowed) and saves a brief the user approves to the idea's `.memory/`. While soundboarding it proposes brief changes in one line and saves them on a yes. The brief is seeded once and never overwritten, even with `--force`.
6. **Reach:** the market researcher and evidence reviewer read the web; the planner does not. Nothing else reaches outside the folder, and no role uses accounts, signs up or contacts anyone. Each role's file says what it produces.
7. **Folders:** one install in `ideas/`, each idea in `ideas/<idea>/` with its brief, memos, tables and reports. With only venture roles installed, nothing asks for test commands, branches or a code diff, and `/shield-init` skips its commands step.
8. The user accepts every verdict and plan.

**Depends on:** D1 (settled), G1. Not on M1, T6 or T8.

## M1. Model scenarios

**Outcome:** the Architect recommends a named scenario per plan, with a reason from its context, and the Dispatcher uses its models. A copy change might run on a small model at low effort; a change crossing service boundaries on a stronger model or higher effort.

1. `catalogue.ts` defines a few scenarios (for example `copy`, `standard`, `cross-cutting`, `high-risk`), each with a "use when" line and models and effort per role and tool, validated by Zod; `pnpm catalogue` generates a table in `.agents/models.md`.
2. Plans gain a `## Scenario` section: name and one-sentence reason. Plan approval shows it and the user can change it.
3. The Dispatcher uses the scenario for the roles it covers and the normal table for the rest; with no scenario, nothing changes.
4. No scenario puts the Reviewer or Architect below Opus at high effort, the lowest settings T8 found safe. The Tester is not covered by T8; its floor is decided here.
5. T1 reports cost per accepted ticket for at least one run per scenario.

**Depends on:** T8 (done), T1 (done). Developer seniorities (M2) map onto these scenarios.

**Status:** built on 05/12/2026 as 0.16.0; AC1 to AC4 met, AC5 open. Scenarios `copy` (Developer on Haiku), `standard` (no change), `cross-cutting` (Developer on Opus) and `high-risk` (Developer on Opus at high effort, Reviewer on Opus at max, Tester on Opus), chosen by the user. The Architect is never in a scenario, since it picks one; the Tester's floor is Sonnet (user's decision). Codex and Cursor get only values the catalogue already uses, so the high-risk Reviewer keeps its usual row there. A user's change of scenario is recorded in `brief.md` without a revised plan. `pnpm meter` now prices Haiku 5.5 and prints the scenario, so AC5 needs only one real run per scenario.

## M2. Developer seniorities and escalation

**Outcome:** junior, mid-level and senior developers, mapped onto M1's scenarios, and a task that proves bigger or riskier than planned moves up a level, straight to senior when it touches areas such as authentication or billing.

1. Whether seniorities are separate roles or settings of the Developer is decided at its start.
2. The Developer can report a new status (for example `ESCALATE`) with a reason and the scenario needed; the Dispatcher redispatches at that level, keeping the work on the branch.
3. Areas that escalate straight to the top are listed per project, and plans mark changes that touch them.
4. Escalation is limited per run, the user can refuse it, and the summary shows old and new settings.
5. Without scenarios, escalation is off and the Developer reports `DONE_WITH_CONCERNS` as today.

**Depends on:** M1.

**Status:** built on 05/12/2026 as 0.17.0. Seniorities are settings of the one Developer, not separate roles: the user had leaned towards separate roles for targeted instructions, and accepted settings with a short level section in the Developer's agent file instead (split later if real runs show Haiku needs very different text). Levels: `copy` junior, `standard` mid-level, `cross-cutting` and `high-risk` senior. The user decides every escalation (escalate, continue or stop), at most one per run; high-risk areas live in `.memory/project.md` (user's choices). No real run has escalated yet.

## J1. Job search

**Outcome:** optional roles that find contract or permanent jobs and check each one against what the user does and wants, so the user reads a short, ranked list instead of every advert. Raised by the user on 05/12/2026: they are a contract web developer who job hunts on LinkedIn Jobs and Reed whenever a contract ends or nears its end, and reading descriptions to judge a match takes much of their time.

1. **Roles:** one that searches and one that reviews (names decided at the start), in a new group, installed and filtered like other roles. Neither knows anything about web development or contracting: what to look for comes only from the user's profile.
2. **Profile:** a seeded template in the job folder's `.memory/` that the user fills in and owns, never overwritten even with `--force`: what they do (skills, experience, a CV path or summary), what they want (contract or permanent, day rate or salary, IR35 status, location, remote or hybrid, start date, length), deal-breakers, and the sources to search, each with how it is reached (see 4). The main session can propose changes in one line and saves them on a yes, as with C1a's brief.
3. **Searcher:** runs the configured sources for the profile's searches and writes each advert it finds to the job folder (source, URL, date found, the advert text or the fields the source gives), skipping ones already seen. It says which sources it couldn't reach and why. It doesn't judge fit.
4. **Sources:** one way of reaching each site, chosen per source in the profile:
   - **API**, where one exists. Reed has a jobseeker API with a free key; Adzuna has a free API (App ID and key) that aggregates many UK boards. Keys come from environment variables and never appear in files or reports.
   - **Web search and fetch**, for boards and pages that allow it.
   - **The user's own browser** (Claude in Chrome, Claude Code only), for sites with no API that need a sign-in, such as LinkedIn. The user opts in per source and it reads search results only.
   - **Job alert emails** through a mail connector, if one is set up: LinkedIn and most boards can email saved searches.
   - **Pasted links or text**, always available.
   LinkedIn has no job search API for individuals, and scraping it is against its terms, so it is never scraped: the browser and the alert emails are its routes. Each source's steps live in a skill so new sites can be added without changing the roles.
5. **Reviewer:** with a fresh context, reads each new advert against the profile and marks it strong, possible or no, quoting the advert for every reason (rate, IR35, location, stack, dates), listing anything the advert leaves unsaid, and flagging signs of a duplicate or agency repost. It never changes the profile or the adverts.
6. **Shortlist:** each search ends with a short, ranked list in the job folder: strong matches first, each with a line on why, its link and its open questions, then the possibles, with the rejected ones counted. Nothing is applied for: no role signs up, applies, messages a recruiter or changes an account.
7. **Command:** a command (for example `/shield-jobs`) to set up the profile, run a search, review, and show the shortlist. A repeated search can run on a schedule (Claude Code routines or `/loop`) once the manual one works.
8. **Folders:** like C1a's ideas, one install in a jobs folder with its profile, adverts, reviews and shortlists. With only these roles installed, nothing asks for test commands, branches or a code diff.

**Decide at its start:** role names and group; which sources ship with a skill first (recommended: Reed and Adzuna by API, LinkedIn by alert email or browser, pasted links); whether the Evidence Reviewer's approach is reused or the reviewer is its own role; how long adverts are kept and how "already seen" is matched.

**Depends on:** C1a (the folder, brief and reviewer pattern). Not on C1b.

**Status:** built on 05/12/2026 as 0.18.0. Decided at its start (user's choices): roles Job Scout and Job Matcher in a `career` group; a shipped Node script calls the APIs and saves adverts, so the Scout needs only Bash and never sees raw API JSON; first sources Reed and Adzuna by API and LinkedIn in the user's browser (alert emails and pasted links left out); adverts kept for good, matched by ID, then by title, company and location within 60 days. Decided while building: the profile is written by the Dispatcher with the user's approval, as C1a's brief is, rather than seeded by the installer; the Matcher is its own role, at Sonnet, as it reads many adverts; scheduled searches (AC7) are left until a manual search has worked. Not yet checked against a live API: Reed's JSON field names (its docs give only labels) and Adzuna's parameters beyond `what`, `where` and `results_per_page`; nor whether a subagent can use Claude in Chrome.

## DM1. Design disciplines

**Outcome:** run 1 of 4 on design and marketing roles, raised by the user on 07/12/2026 for launching their studio website. Optional Information Architect and UX Designer roles join the Designer (kept as the UI designer) in a new `design` group. They write in-run briefs only (`ia.md`, `ux.md`), and either can review Figma designs, read-only.

**Status:** built on 07/12/2026 as 0.20.0. Decided by the user: four runs (this one, then DM2, DM3 and later DM4); keep `designer` as the UI designer; in-run briefs only, with Figma review; a new `design` group holding all three. Both new roles require the Architect, use Sonnet and have no shell. Not yet checked in a real project: with Figma's MCP server and a `.skills/tools.md` row naming its read tools, dispatch the UX Designer on a plan naming a Figma frame, and confirm it can call `get_screenshot` and cannot call `use_figma`.

## DM2. Marketing website audit

**Outcome:** marketing roles, part a: audit the user's current website, in tandem with design, for what would make their services more marketable. Adds an audit mode for the UX Designer and Information Architect outside runs, and relaxes their `requires` so a design and marketing install works without engineering.

**Status:** built on 07/12/2026 as 0.21.0. Decided by the user: one role, the Marketing Strategist, in a new `marketing` group (Q5); the public web, plus optional read-only browser and analytics tools listed in `.skills/tools.md`, with guidance only (Q6); `/shield-market` with `setup` and `audit [url]`, one `marketing/` folder per install, the brief in `marketing/.memory/brief.md` and reports in `marketing/audits/` (Q7); only the Information Architect and UX Designer audit alongside it (Q8). Not yet checked: a real audit (`/shield-market setup`, then `/shield-market audit <public url>`, with three reports in `marketing/audits/` and each change carrying a `/shield` request), and whether a subagent given the browser's reading tools in `.skills/tools.md` can read a `localhost` page through Claude in Chrome.

**Follow-up:** the Designer's visual audit, once subagent screenshots are proven.

**Depends on:** DM1.

## S1. Lead research and outreach

**Outcome:** sales roles, step 1, for the user's development studio: find companies that fit the ideal client profile, write a one-page company brief before a call, and draft outreach in the user's voice for the user to send. Replaces DM3's planned Copywriter and Lead Researcher; campaign copy moves to DM4.

**Status:** built on 07/12/2026 as 0.22.0. Decided by the user: a new `sales` group with the Lead Researcher and the Outreach Writer (Q1); a new `/shield-sales` command (`setup`, `find`, `research <company>`, `email <company>`, `pipeline`, `forget <name>`), with "Set up shield" rewritten so new commands don't multiply marker blocks (Q2); contacts only as the user gives them (work name, job title, work email, source and date) in `clients/<company>/.memory/contacts.md`, roles never searching for people, drafts naming the sender with an opt-out and flagging sole traders and partnerships under PECR (Q3); `clients/` committed in a private studio repository both partners clone, never the website's, with a warning at setup (Q4); a folder per company from its first lead, with stages in `clients/pipeline.md` (Q5); a sales profile in `clients/.memory/profile.md`, with setup offering to copy lines from the marketing brief (Q6). Assumptions accepted: public web only; `find` returns at most 10 companies from at most 30 pages and `research` reads at most 15; both roles read-only, the Lead Researcher on Sonnet and the Outreach Writer on Opus with no web tools; first emails at most 120 words and follow-ups at most 80, two by default; the Dispatcher writes `clients/` on the user's yes. Not yet checked: a real `/shield-sales setup`, `find`, `research`, `email ... to <name>` and `forget` in a private studio repository.

**Depends on:** DM2.

## S2. Scoping and proposals

**Outcome:** a Solutions Consultant turns discovery notes into scope and an effort range, and a Proposal Writer writes the proposal and statement of work, in `clients/<company>/discovery/` and `proposals/`.

**Depends on:** S1.

**Status:** built on 07/12/2026 as 0.23.0. Decided by the user: notes pasted or given as a text file (`.txt`, `.md`, `.vtt`), with discovery questions when there are none, saved unchanged as `discovery/<nnn>-notes.md` (Q1); notes kept as given and committed, scopes and proposals using job titles, and `forget` redacting names in notes (Q2); the Solutions Consultant estimates effort in person-days only and the Proposal Writer prices from the profile's rates (Q3); `## Rates`, `## Terms` and `## Case studies` in the sales profile, asked for when missing (Q4); the Markdown report plus client-only copies in `<nnn>-proposal.md` and `<nnn>-sow.md` (Q5); no Architect and no reading of client code, with unknown technical areas as risks or a paid spike option (Q6); `scope <company>` and `propose <company> [options]` in `/shield-sales` (Q7); the Solutions Consultant needs the Lead Researcher, and the Proposal Writer needs the Solutions Consultant (Q8). Assumptions accepted: both roles read-only on Opus with no web tools, reporting `SCOPE_READY` and `PROPOSAL_READY`; a notes file and its scope share a number; the row moves to `proposal` only when the user says it was sent, with a follow-up due a week later by default. Not yet checked: a real `/shield-sales scope` with pasted notes and with none, `propose` on a profile with no Rates section, and `forget` on someone named in the notes, in a private studio repository.

## S3. Client audits

**Outcome:** audits of a client's own site and backlog. The Information Architect, UX Designer and Marketing Strategist audit against the client's brief in `clients/<company>/.memory/brief.md`, writing to `clients/<company>/audits/`, with a new Technical Auditor and a backlog audit mode for the Product Manager.

**Depends on:** S1.

**Status:** part 1, the site audits, built on 08/12/2026 as 0.24.0. Decided by the user: `/shield-sales audit <company>`, with the Technical Auditor in the `sales` group (Q1); two runs, site audits first and the backlog audit later (Q2); a shipped site-check script using Node built-ins only, the role's Bash used only to run it, unit-tested against a local server (Q3); client code read read-only, at a folder the user gives outside the studio repository, after the user confirms the client agreed (Q4); each report split into For the client and For you, with the client parts copied unchanged into `audits/<nnn>-client.md` (Q6). Assumptions accepted: the client brief is the marketing brief's shape plus `## Access`; any company except `do not contact` may be audited, the stage doesn't change and `propose` is offered next; the order IA, UX, Strategist, Technical Auditor, with only the Technical Auditor reading code; the Technical Auditor on Opus, editing nothing and reporting `AUDIT_READY`, with `readonly: false` in Cursor until it is checked whether a read-only subagent may run the script. Not yet checked: a real `/shield-sales audit` on a public site, without and then with `PAGESPEED_API_KEY`, and with a code folder outside the repository; and, in Cursor, whether a `readonly: true` subagent can run the script, which would let the catalogue set it.

**Part 2, the backlog audit,** built on 08/12/2026 as 0.25.0. Decided by the user: the client's Jira or Trello is the single source of truth and no copy of a backlog is kept in `clients/`; the Product Manager reads the client's Jira live, read-only, for this audit only, with writes excluded in Claude Code by its tools list (the three Atlassian read tools in `.skills/tools.md`, and no shell), and by rule in Codex and Cursor; the client invites the user's Atlassian account, and the site and JQL come from the client brief, never this project's Jira settings (Q1, Q2); exports are read where the user keeps them, through a new backlog script, and never copied, and pasted text is passed inline and never saved; after review, the script's output is capped at about 25 KB (in UTF-8 bytes), 100 items and 300-character descriptions so it reaches the role whole, a filtered export (one epic, or the top of the backlog) is asked for when items are left out, and pastes are limited to 25,000 characters; `@name` masking also hides decorators and package names, which the user accepted; before reading live, the Dispatcher also checks the installed agent for a shell, a whole server or an unmerged `.shield-new`; Trello through its JSON or CSV export for now, live Trello later (Q1); `/shield-sales audit <company> backlog` runs only the Product Manager, writing `audits/<nnn>-backlog.md` and the client copy `audits/<nnn>-client.md`, with plain `audit` unchanged (Q3); the Product Manager only, with suggested acceptance criteria for at most 5 high-priority items (Q4). Assumptions accepted: the backlog mode appears when the Lead Researcher and the Product Manager are both installed, with no new `requires`; `workflow.md`'s Product Manager setting governs only this project's own work; finding IDs `B1`, `B2`; `forget` unchanged, since no backlog is kept. Not yet checked: in Claude Code, that individual MCP tool names in a subagent's `tools` work and reach it, that it can't call `createJiraIssue`, and that it picks the client's site when the account reaches two; `audit <company> backlog` on a real Jira CSV and a Trello JSON export; in Cursor, whether a `readonly: true` subagent may call MCP read tools; in Codex, whether a custom agent sees the session's MCP server.

## I1. Install only what the roles need

**Outcome:** an install holds only the files its roles and choices use. Today `install.sh --roles engineering` also installs every group's procedures (`.agents/ideas.md`, `jobs.md`, `job-sources.md`, `marketing.md`, `sales.md`), every command (`/shield-idea`, `/shield-jobs`, `/shield-market`, `/shield-sales`, `/shield-ticket`) and the ticket files, because `listManaged` in `src/managed.ts` takes all of `.agents/` and `.claude/skills/shield*`. Each group's procedures and commands install only with the roles that use them; `--add-roles` brings them in later and removing a role takes them out on update (unless edited). The report hook stays, since every agent's `hooks:` line uses it.

Decided by the user on 08/12/2026: ticket files (`.agents/tickets.md`, `.agents/templates/`, `/shield-ticket`) install only when the project chooses local tickets or Jira (through `/shield-init` or an installer option), and are removed when it goes back to plain requests.

**Depends on:** S3 part 2. Reported by the user on 08/12/2026 from a new project.

**Status:** part 1, group procedures and commands by role, built on 08/12/2026 as 0.26.0. Decided by the user: two runs, part 1 first. A table in `src/managed.ts`, `INSTALL_CONDITIONS`, gives each procedure, script and command only some roles use a condition in role marker syntax: `ideas.md` and `/shield-idea` with the Market Researcher, `jobs.md`, `job-sources.md` and `/shield-jobs` with the Job Scout, `marketing.md` and `/shield-market` with the Marketing Strategist, `sales.md` and `/shield-sales` with the Lead Researcher, `/shield` with the Architect, Reviewer or Tester, `/shield-plan` with the Architect and `/shield-review` with the Reviewer or Tester. The report hook, `/shield-init`, `.skills/principles.md`, `.skills/registry.md` and, until part 2, the ticket files install everywhere. A new docs-filtering check makes sure no installed file names a shield file or command that isn't installed.

**Part 2, ticket files by ticket source** (next, as the minor after NPM1 part 4a), designed and accepted by the user on 08/12/2026: `.agents/tickets.md`, `.agents/templates/` and `/shield-ticket` install only when `.memory/workflow.md`'s first `- Source:` line is `local` or `jira` (a missing file or line, `none`, an empty or unknown value mean off, an unknown value with a warning, and a warning when `.tickets/` exists without `local`). An installer option, `--tickets <none|local|jira>`, sets the Source line only in a `workflow.md` the run creates, and refuses with nothing changed when an existing one says otherwise (letting it change that one line is the user's choice at that run); it is refused with `--uninstall`. `/shield-init` tells the user to rerun `--update` when the source adds or removes ticket files. A new marker term, `tickets`, reserved like `all`, wraps the Dispatcher's and README's ticket-only text; the Architect, Product Owner and Product Manager name "the ticket template the dispatch names"; the `.skills/tools.md` seed drops its `tickets.md` pointer; no new manifest header. Deferred: seeding `.memory/*.md` only for roles that read them, and a Product Manager installed without tickets or the Lead Researcher, to note at part 2's checkpoint.

**Note for part 2, from MEM1:** the ticket condition must cover `.agents/templates/ticket.md` and `queue.md` file by file, and leave `.agents/templates/memory-record.md` on the software roles' condition. The `decisions.md` and `pitfalls.md` seeds are already gone.

## MEM1. Memory records

**Outcome:** projects keep decisions, pitfalls and other durable facts as individually addressable records, `.memory/records/<id>.md`, each from one universal template with YAML frontmatter (`schema_version`, `id`, `type`, `title`, `summary`, `status`, `priority`, `created`, `updated`, `last_verified`, `tags`, `applies_to`, `related`, `supersedes`, `superseded_by`), so related records link, retrieval is cheaper, and the folder can later open in Obsidian. Raised by the user on 11/12/2026; no knowledge is lost for existing or new projects.

**Status:** run 1 built on 11/12/2026. Decided by the user: a shipped Node built-ins script, `.agents/scripts/shield-memory.mjs`, with `list`, `get` and `check`, and QMD later as optional search (Q1); types `decision`, `pitfall`, `architecture`, `convention` and `knowledge`, with `requirement` and `feature` dropped (Q2); three runs: run 1 is records only (template, script, the Dispatcher writes records, roles read records and any older log, new installs stop seeding `decisions.md` and `pitfalls.md`), run 2 migrates old entries, run 3 adds QMD search and Obsidian setup (Q3); migration led by the Dispatcher with the user's approval, a dry run first, and entries it can't parse left in the old file (Q4). Assumptions accepted: records flat in `.memory/records/`, the id equal to the filename; the template in `.agents/templates/`, managed by shield; both installed with the six software roles; flat YAML, ISO dates and quoted `"[[id]]"` links; `list` shows active records by default, by priority then most recently updated; only the Dispatcher writes records, superseding rather than contradicting.

**Run 2:** built on 11/12/2026. A `migrate` command, offered by `/shield-init` and at wrap-up, that moves `decisions.md` and `pitfalls.md` entries into records after a dry run and the user's approval. Assumptions accepted: a fully moved log is deleted, not left as a pointer, and so is a blank one; a heading with no date moves with today's date, flagged in the dry run, and a date that isn't real or is in US order stays in the log; summaries come from Decision for decisions and How to avoid it, then Symptom, for pitfalls; migrated records are `active` and `normal`, with no tags; at wrap-up the offer comes after the user commits the run, so the migration is a commit of its own; `--write` moves, and the command is a dry run without it.

**Run 3:** built on 11/12/2026: native memory retrieval, in place of QMD, which MEM1 drops because the request ruled out an external application, MCP server or embedding model. New `recall` and `search` commands match records by the task's paths, modules and keywords, say why each matched, always print the critical records that apply in full, and name or count every active record not shown. Each software role runs `recall` with its own strategy; the Dispatcher runs it at Intake, uses `search` at wrap-up and saves `recall` output for a role without a shell. Limits, a token budget and the module depth are set in `.memory/workflow.md`. A fixture benchmark (`pnpm bench:memory`) asserts in `pnpm test` that every expected record is shown or named, every applicable critical record is printed in full, and `recall` costs no more tokens than `list` and `get`; the saving is reported, not gated, until run 4 measures real runs, since the stopwords were tuned on the fixtures. After review the user decided this in place of the planned 50% threshold, and asked for records cut by the limit to be named, high priority first within each match group, Must follow sized so the whole output stays within 25,000 bytes, with the rest named first, and ignored search words named. Decided by the user: the first plan, with weighted ranking, was too complex for a first pass given the risk of missed records, and the user's scope list replaced it. Assumptions accepted: both commands in the existing script; mandatory context is the active critical records that apply, with the others named; matching in four groups (path, module, words, body) instead of weighted scores; modules are folder prefixes, 2 deep by default; defaults of 30 rows, 3,000 tokens and depth 2 under `## Memory` in `workflow.md`, with per-call flags; role strategies fixed in the script, choosing only the run text read and the order of types; the Product Manager reads a `memory-product-manager.md` the Dispatcher saves instead of getting a shell; benchmarks on fixtures, asserted in `pnpm test`; QMD dropped and Obsidian moved later. Run 2's open minor finding is fixed: `list` names an older log whose only change is its title.

**Run 3 follow-up:** recall precision, built on 11/12/2026, after a check on a real project's migrated records showed long plans matching nearly every record by words alone. Records are ordered by the task's key words: the 50 words its run text uses most, and any `--query` words, that appear in the titles, summaries or tags of at most 1 in 20 active records (at least 2), with matching unchanged and the key words shown in each row's why. Records cut by the limit or budget, unmatched records and the rows `list` cuts are named as far as the 25,000 bytes allow, then counted; run-file names and `.shield/` paths are no longer task paths; and an older log with only text outside entries says so, with the Dispatcher offering to delete it or write it as a record. Run 3's open minor finding R8 is fixed: Must follow is sized from the lines that print, not the whole budget, so more critical records print in full when few rows match. Assumptions accepted: ordering by key words rather than a stricter match rule, named constants rather than settings, and a `patch` release. A fixture case shaped like the real failure (a 28 KB plan over migrated-style records) asserts its key record reaches the first 10 rows.

**Run 4:** memory tokens in real runs. Built on 11/12/2026: `pnpm meter` reports bytes of memory reads per dispatch and role (a `memory bytes` column, and a memory table by kind: `shield-memory.mjs` output, `.memory/records/` reads, the older `decisions.md` and `pitfalls.md`, a run's saved `memory-<role>.md` copy and other `.memory/` reads, with a carried estimate and its share of prompt tokens), so 0.24.0 and later runs compare; run names with upper-case letters (ticket IDs) now match. The before numbers were measured on three real 0.24.0 runs; the repository is public, so they were kept out of it, and `scripts/token-baseline.md` holds only the comparison method. Remaining: the user's after runs on a project updated to 0.31.1 or later with its logs migrated (also item R), the comparison by that method, the decision on per-role limits, and the check of key words on real plans that repeat boilerplate in every step, which can make generic words key and lift unrelated records within their priority group.

**Run 5:** Obsidian vault setup (`.memory/.obsidian/` in `.gitignore`, the Templates folder, `aliases`).

**Depends on:** nothing. Queued ahead of I1 part 2 at the user's request.

## NPM1. Install shield from npm

**Outcome:** shield installs, updates and uninstalls from npm as `npx @jakezneal/shield@latest`, with no clone of shield, and tools such as jakezneal/forge can install it too.

**Status:** planned on 09/12/2026 as four runs, each leaving shield working, with part 4 split in two on 10/12/2026. Decided by the user: `tsc` rather than tsdown, and shield's own argument parsing rather than citty, for now, so `install.sh` parity holds; the move to tsdown and citty comes with part 4b, matching primer and hola.

1. **Part 1, the package and its bin,** built on 09/12/2026 as 0.27.0. `package.json` is the `@jakezneal/shield` package; its `shield` bin is `src/cli.ts`, compiled with the catalogue into `dist/` by `tsc` when packed, since Node won't strip types under `node_modules`. `install.sh` is unchanged and never reads `dist/`. A packed test compares the package's installs with `install.sh`'s byte for byte. Nothing is published.
2. **Part 2, installer wording,** built on 09/12/2026 as 0.27.1: installed files stop telling users to rerun `install.sh` (34 lines in `.agents/*.md`, `.skills/*.md`, every command's `SKILL.md`, `.claude/shield-mechanics.md` and the `templates/` marker lines, and the manifest's header comment) and name the installer in a way that works for the package and a clone.
3. **Part 3, CI and release,** built on 09/12/2026, to publish as 0.27.2. Decided by the user: the MIT licence, and Changesets as the release process, as forge and packages use it, with `VERSION` kept and written from `package.json` by `scripts/version.ts`. Built: `LICENSE`; `.github/workflows/ci.yml` (on pull requests and `main`: `pnpm test` under bash and `pnpm test:e2e:dash` on Ubuntu, and the unit and end-to-end tests on Node 22.18) and `release.yml` (the Version Packages pull request, then the publish through npm trusted publishing with provenance), with every action pinned to a commit SHA and a test that enforces it, and every checkout keeping no token (`persist-credentials: false`, which the release job adds to forge's file, since changesets/action pushes through the GitHub API with its own token) with a test that enforces it too; `.changeset/` with this part's changeset; `.node-version`; `AGENTS.md`'s changeset rule in place of the `VERSION` and `CHANGELOG.md` one. New changelog entries take Changesets' undated format, and the history stays as it is. The README's "Not on npm yet" line is gone. Left to the owner after the merge: allow GitHub Actions to create pull requests in the repository's settings, publish 0.27.1 by hand from a clean `main`, add `release.yml` as the package's trusted publisher on npmjs.com, then merge the Version Packages pull request to publish 0.27.2 with provenance.
4. **Part 4a, the role catalogue for forge,** built on 10/12/2026 as the `./catalogue` export, for the next minor. Decided by the user: on its own now, ahead of the API, since forge lists the roles and groups to offer. `import { groups, roles } from '@jakezneal/shield/catalogue'` gives frozen `ShieldGroup` and `ShieldRole` objects (each role's id, name, description, group and required roles, never its models), from `src/public-catalogue.ts`. `package.json` gains an `exports` field (`./catalogue` and `./package.json` only), and `tsconfig.build.json` emits `.d.ts` files. Follow-up: a ticket in jakezneal/forge for a `shield` tool that offers roles from the catalogue and runs the `shield` bin with `--roles`.
5. **Part 4b, a programmatic API for forge:** `install(options)`, which prints nothing, never prompts and returns its changes, as the `.` export, with the move to tsdown and citty; then a ticket in jakezneal/forge for a `shield` tool that calls it, as forge uses `@jakezneal/primer`.

Follow-ups: a guard against `--update` moving a project to an older version (npx can run a cached older copy without `@latest`), and testing the bin on Windows.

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

## CT1. Writer and Editor for documents-only repositories

**Outcome:** a `content` group with two roles for repositories that hold documents and no code. The Writer writes the documents an approved plan asks for, and the Editor checks them against the plan and the project's writing rules and runs the plan's checks. A `/shield` run in such a repository then builds and checks the change with a single routine stop.

**Status:** built on 12/12/2026. Decided by the user:
- the roles stand in only: the Writer builds when no Developer is installed, and the Editor checks when no Reviewer is installed;
- with no Tester, a run the Writer built can end `Done` only when the Editor ran every Verification command and every acceptance criterion maps to a passing check;
- the Writer's shell is limited to the plan's Verification commands, read-only git, the memory script's `recall`, `search` and `get`, and other read-only commands;
- the group is `content`, which DM4's roles may join.

## DOC1. Role group docs

**Status:** built on 13/12/2026, no release needed. Decided by the user: it goes ahead now, with today's groups, so the "Depends on" line below was set aside; a page per group plus topic pages for models, tools and permissions, the catalogue and contributing; `README.md` links the pages by absolute GitHub URLs on `main`; `docs/` isn't in the npm package, so no changeset; and `tests/unit/docs.test.ts` keeps the pages in step with `catalogue.ts`.

**Outcome:** a `docs/` folder with one Markdown file per role group (engineering, design, product, venture, career, marketing, sales and any later groups), holding each group's commands, steps and notes now in `README.md`. `README.md` keeps the overview, installing and updating, and links to each group's file.

**Depends on:** S3 part 2, S4 and DM4, so the docs are written once the new roles exist. Requested by the user on 08/12/2026 because `README.md` is getting long. Neither file is installed, so it needs no version bump or parity run.

## SO1. Social planning and drafting

**Outcome:** a `social` group and `/shield-social`, so a project can plan content for several accounts (for example a company page and its founders' own pages, LinkedIn first) and draft posts from its own files. The Social Strategist plans and fills the schedule with sourced topics, the Social Writer drafts posts in each account's voice, and the Social Editor checks them in a fresh context against the guidelines, the account's voice file and their sources. The command keeps `marketing/social/`: settings, a voice file per account, the plan, the schedule, drafts and reports. Nothing is posted, scheduled on a platform or signed in to: the user approves, posts and records every post.

**Status:** part 1 built on 14/12/2026. Decided by the user:
- two runs: part 1 is the group, the command (`setup`, `plan`, `draft`, `approve`, `posted` and a schedule view), docs and tests; part 2 adds graphics;
- the Social Editor is a role of its own, and the content group's Editor stays generic;
- the roles are read-only and the Dispatcher saves every file, as in sales; the folder is fixed at `marketing/social/`, with paths in its settings file; language and spelling come only from those settings;
- `posted` records the date and the post's address only: results tracking and reviews based on results come later;
- video posts and scripts are out of the first version: text, image and carousel posts only.

**Part 2, graphics in Figma.** Decided by the user on 14/12/2026, to build in its own run at the `high-risk` scenario, since it is shield's first write by a role to an outside system:
- the existing Designer fills templates, in a graphics mode, and writes to Figma only when the social command's graphics mode dispatches it, with the user's yes each time;
- only four Figma tools, named exactly in the Designer's `.skills/tools.md` row: `create_session`, `get_metadata`, `get_screenshot` and `use_figma`, never the whole server;
- it duplicates the row's template frame, sets only the editable text layers the guidelines name, checks with a screenshot that the text fits, and changes nothing else; it returns the frame's link, and the user exports the image;
- the Designer no longer requires the Architect, so `--add-roles designer` works in a project without it;
- without a Designer or Figma tools, or when the user declines, the user fills the template by hand from the draft's Template fields.

Whether a `readonly: true` Cursor subagent can call MCP tools is unconfirmed, so part 2 must record graphics in Cursor as not verified.

**Part 2 status:** built on 15/12/2026, at the `high-risk` scenario, as `/shield-social graphics [row]`. Not yet tried in a real Figma file in any tool: a live dispatch in Claude Code, Codex or Cursor, whether a `readonly: true` Cursor subagent can call MCP tools, and whether plugin-prefixed MCP tools reach a Claude Code subagent through `tools:` are all unverified. Assumed in the plan, which the user approved on 15/12/2026:
- the template frame and each field's text layer come from the social guidelines file; a field with no layer named uses the one text layer named exactly as the field;
- the Figma file and graphics page are two new settings lines, and the graphics page must already exist;
- a frame is named after its draft file and reused on a rerun, and a component template gets an instance;
- the frame link is stored under `### Graphic` in the draft, and the schedule's columns and statuses stay as they are; a redraft drops the link;
- by default graphics takes the checked and approved image and carousel rows that have a template and no graphic, at most 7;
- the argument hint lists `graphics [row]` in every social install;
- the Designer keeps `Bash` and the web tools, forbidden in graphics mode by rule; dropping them is a possible follow-up, as PM1 considers for the Product Manager;
- the fallback says "No graphics role is installed", and points to `--add-roles design`.

**Depends on:** G1, DM2.

## TEAM1. Team runs

**Outcome:** bigger pieces of work run as a team: the Architect decides whether one Developer builds a change or several streams build it side by side, each with its own Developer and Reviewer, so work finishes sooner. Agreed with the user on 19/12/2026; to start when they say.

**Agreed:**

- The Architect decides, and the user approves at plan approval. The plan gains a `Team:` line: `solo` (today's run, the default) or a list of streams. A stream has its own steps, the paths it alone may change and its own acceptance criteria. The checkpoint shows the streams, how many agents run and the expected cost; the user can approve, merge streams or go solo.
- Part 1 splits by file ownership: streams share the run's branch and never touch each other's paths, for example front end (`components/` and the like) and back end. The plan defines the contracts between streams (an API's shape, shared types) before anyone builds. A Developer that needs a path outside its stream reports `BLOCKED`.
- Each stream gets its own Developer and Reviewer, run in parallel, with its own fix loop. When every stream is approved, one Tester checks the whole change; a failure goes back to the stream owning the files.
- The Dispatcher dispatches every agent itself, so no role gets the `Agent` tool (C1b's question stays separate) and every report reaches the run folder. Reports become `develop-<stream>-<n>.md` and `review-<stream>-<n>.md`.
- At most 3 streams. In Claude Code, streams run in parallel; in Codex and Cursor they run one after another.

**Part 1 status:** built on 20/12/2026. Decided at its start (user's choices): every file a plan changes, shared ones included, belongs to exactly one stream, and an unowned path is off-limits; one scenario per run, an accepted escalation applying to every later dispatch; one Tester on the whole change, with the contracts between streams as acceptance criteria and no whole-change review; teams only when the Developer builds, never the Writer. Also decided while building: the Architect's sizing step chooses the team; `Team: solo` or `Team: <ids>` in `brief.md`; stream logs `developer-<stream>-<round>-<n>.log`; a Tester finding goes to the stream owning its file, and the user decides one no single stream owns. Not yet checked: a real team run in Claude Code, including parallel Developers' focused checks not tripping over each other, and its cost against a solo run with `pnpm meter`.

**Part 2, only if part 1 proves too tight:** streams whose files overlap build in their own worktrees, and the Dispatcher brings the changes back to the run's branch uncommitted. Decide then how, since the user owns git.

**Decide at its start:** the plan and report formats for streams; how the scenario and escalation apply per stream; whether a short whole-change review checks the contracts after the streams; how a team run is measured (`pnpm meter`) against a solo run of similar size, since a team is faster but not expected to use fewer tokens.

## LG1. Legal review, research and drafting

**Outcome:** a `legal` group that reviews documents, researches legal questions and drafts documents, reading PDFs, Word files and Google Docs, and writing Word files and Google Docs.

Decided by the user on 21/12/2026: two roles, so the one that drafts never checks its own work; PDFs are only read, never created or changed; Google Docs writes are allowed, as the second exception to roles never writing to an outside system, with exact tool names and a yes for each dispatch; judgments are read one at a time without a computational analysis licence from The National Archives, since use will be light; the jurisdiction is England and Wales by default, and the role stops and asks when a document names another.

**Part 1, review and research,** built on 21/12/2026: the Legal Analyst (Opus, high effort, read-only, no shell), `/shield-legal` with `setup`, `review` and `research`, `legal/` with a folder per matter, and a documents script that writes a Word file's text with its clause numbers, tracked changes, comments and hidden text. The Dispatcher runs the script, so the role that reads the other side's documents has no shell. Not yet checked: a real review of a Word file saved by Word, a long PDF read in page ranges (Claude Code needs `poppler` for ranges), a scanned PDF, the Google connectors' tool names and whether a subagent can use them, and PDFs in Codex and Cursor.

**Part 2, drafting in Word files,** built on 21/12/2026: the Legal Drafter (Opus, high effort, no web or shell, needs the Legal Analyst) writes a draft or a list of edits in `legal/<matter>/drafts/`, and the Dispatcher has the documents script build the Word file: a new document with real clause numbering, or a new copy of the user's with the edits as tracked changes and comments. The user approves every edit before it is built. A fresh Legal Analyst checks each result, with at most 2 fix rounds. Not yet checked: a real draft and update from start to finish, and the files in Word itself.

**Part 3, drafting in Google Docs:** the Legal Drafter creates Google Docs and changes them as suggestions, or directly when the user says so. Needs the connector's tool names and its suggestion mode checked first.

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

0.4.0 choose roles; 0.5.0 every role optional; 0.6.0 one file per role and per command; 0.7.0 installer in TypeScript; 0.8.0 role catalogue in `catalogue.ts`; 0.9.0 and 0.9.1 reports saved by a hook (T4, still open until R); 0.10.0 plans with the contract first (T3); 0.11.0 command output in logs and the Reviewer listing files first (T5); 0.12.0 add roles to an installed project (A1); T8 model benchmark, Opus kept for the Architect and Reviewer (no version); D1 roles and messaging settled (no version); 0.13.0 shield described as agreed (D2); 0.14.0 role groups (G1); 0.15.0 venture roles and `/shield-idea` (C1a); 0.16.0 model scenarios (M1, AC5 open); 0.17.0 developer levels and escalation (M2); 0.20.0 design disciplines (DM1); 0.21.0 marketing website audit (DM2); 0.22.0 lead research and outreach (S1); 0.23.0 scoping and proposals (S2); 0.24.0 client site audits (S3 part 1); 0.25.0 client backlog audits (S3 part 2).

T3's paired measurement was dropped on 04/12/2026 in favour of real-project figures (R), so its saving is never shown on its own. Its protocol is in this file's history at f52065a.

Development only, no version: T1 token meter (`pnpm meter`) with its baseline in `scripts/token-baseline.md`, and the parity command in `AGENTS.md` fixed (N1).
