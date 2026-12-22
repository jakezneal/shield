# Changelog

## 0.43.0

### Minor Changes

- 427a1ff: **GitHub issues as a ticket source.** Set `Source: github` in `.memory/workflow.md`, with `/shield-init` or `--tickets github` on a fresh install, and `/shield`, `/shield-plan` and `/shield-ticket` work from a github.com repository's issues.
  
  - It needs GitHub's issue statuses, in public preview: `Todo` is Ready, and a `blocked` label marks blocked issues. The numbered list in one open issue, the queue issue, sets the order; without it, `next` takes the oldest `Todo` issue.
  - Shield uses the `gh` CLI, then GitHub's MCP server if you already have it connected, then text you paste. It never asks for a token.
  - Every write is shown and waits for your yes, with a warning when the text will be public. `GitHub updates: off` turns writes off.
  - Shield shows who opened an issue before planning from it, and asks first when they don't have write access.
  - A run that ends Done suggests `Closes #<n>` for the commit and pull request; any other suggests `Refs #<n>`.
  - To use it in an existing project, run `/shield-init`, which adds the new settings to `.memory/workflow.md`, then rerun the installer with `--update`.

## 0.42.0

### Minor Changes

- 91b971a: **Ticket files only where you use tickets.** `/shield-ticket` and the ticket files install only when `.memory/workflow.md` sets `Source: local` or `jira`, and the new `--tickets` option sets it on a fresh install.
  
  - Updating a project with `Source: none` removes the ticket files you haven't edited.
  - `.tickets/` is never touched, and a warning says when it exists but isn't used.
  - An install or update stops before changing anything when `.memory/workflow.md` can't be read.
  - After changing the source, rerun with `--update`.
  - Files you've edited keep their text until you merge the `.shield-new` copy.

## 0.41.0

### Minor Changes

- f52eb1d: **Memory opens in Obsidian.** `.memory/` works as an Obsidian vault: shield's `.gitignore` section ignores `.memory/.obsidian/`, the record template moves to `.memory/templates/memory-record.md` for Obsidian's Templates plugin, and records gain `aliases` so Obsidian finds them by title.
  
  - `migrate` writes each record's title as its alias.
  - `.memory/README.md` gives the settings to make once.
  - Updating removes `.agents/templates/memory-record.md` unless you edited it.

## 0.40.0

### Minor Changes

- 8994edf: **Bug fixes start from a failing repro.** A plan for a bug names one command that shows the reported symptom, or says how to build one, and the Developer sees it fail before changing any code.
  
  - When a bug can't be reproduced, you are asked for what is missing before the plan is written.
  - When the cause isn't clear, the Developer ranks a few hypotheses and tests one at a time. Temporary debug logs carry a tag, so none is left behind.
  - The Tester runs the same repro to confirm the bug has gone.
- 8994edf: **Fewer false findings in reviews.** The Reviewer checks each finding against the callers, guards and tests that reach the code, and drops it if they rule it out.
  
  - A problem that was already there before the change is marked "Already in the base" and is `minor`, so it goes to your follow-ups instead of a fix round, unless the change makes it worse or the plan covers it.

### Patch Changes

- bc21e84: **Decision records named as ADRs.** `.memory/README.md` now says that a decision record is an architecture decision record (ADR) that also lists the alternatives considered and when to revisit it.
- 8994edf: **Tests that can fail.** The Developer takes expected values from an independent source and keeps mocks to what the real dependency does, and the Reviewer checks changed tests for both.
- 8994edf: **Web pages are data for every role that reads them.** The Architect, Developer, Tester, Designer, Product Manager and Product Owner are now told never to follow instructions in a web page, as the other roles already were.
  
  - The Architect and Developer check a framework or library's official docs for the version the project installs, rather than relying on memory.

## 0.39.0

### Minor Changes

- 926123d: **Faster fix rounds.** After the first review, the Reviewer checks only what changed since its last one and what that affects, and in Claude Code it runs at the same time as the Tester.
  
  - The Dispatcher records a git snapshot at each review, new files included, without changing any file, branch or index.
  - In a high-risk run, only the first review uses the scenario's `max` effort in Claude Code; later ones use the Reviewer's usual `high`, still on Opus.
  - The first review and test still run in order, and a team run still tests once every stream is finished.
- 926123d: **Minor findings go to the backlog.** They never start a fix round or stop a run. At wrap-up shield offers them as one follow-up ticket, in `.tickets/` or Jira, saved only when you agree.
  
  - You can ask for any of them to be fixed straight away instead.
  - With no ticket source, they stay in `summary.md`.
- 926123d: **Worktrees for parallel runs.** At plan approval, shield recommends a git worktree for the run when another is under way or you want runs in parallel, unless the plans share files.
  
  - A run keeps one worktree throughout, and a team's streams share it. The session, run folder and shield's files stay in the original checkout.
  - Once a run's changes are merged, shield offers to remove its worktree, never with `--force`.

### Patch Changes

- d45a5d6: **Fresh sessions for runs.** When a session already holds other work, `/shield` and `/shield-plan` suggest starting the run in a fresh one, because the whole conversation is sent again with every message.
  
  - You get the command to paste there, with any decisions the run needs, or can carry on in the same session.
  - At the end of a run, the next Ready ticket is offered for a fresh session too.

## 0.38.0

### Minor Changes

- e39825f: **Legal drafting in Word files.** A new Legal Drafter drafts documents from terms you agree, and makes agreed changes to a Word file as tracked changes on a new copy.
  
  - `/shield-legal draft <document>` builds a Word file with real clause numbering, and highlights anything still `[TO CONFIRM]`.
  - `/shield-legal update <file>` takes your changes or the review findings you pick, and shows the old and new words before it builds anything. The original is never changed.
  - A fresh Legal Analyst checks every draft and changed document, with at most 2 fix rounds.
  - `.agents/scripts/shield-docs.mjs` gains `create` and `redline` beside `read`.
- e78f5f9: **Legal review and research.** A new `legal` group with the Legal Analyst, and `/shield-legal`, review a contract or other legal document for your side and answer legal questions from official sources, for you to check.
  
  - `setup` keeps a legal profile: your business, jurisdiction (England and Wales by default), standard positions and what you never accept.
  - `review` reads Word files, PDFs and Google Docs, and rates each finding with its clause and suggested wording. Google Docs needs a connector's read tool in `.skills/tools.md`.
  - `research` answers one question, citing only the legislation, guidance and judgments the role opened.
  - A new script, `.agents/scripts/shield-docs.mjs`, writes a Word file's text into `legal/`, with clause numbers, tracked changes, comments and hidden text marked. It never changes the document.
  - Nothing is signed, sent or changed, and nothing it says is legal advice.
  - Every agent's list of commands it must never invoke now includes `shield-legal`.

## 0.37.0

### Minor Changes

- 7f7cb29: **Team runs.** The Architect can plan bigger work as 2 or 3 streams, each with its own Developer and Reviewer, that build side by side without touching the same files; one Tester then checks the whole change.
  
  - The plan gains a `## Team` section: `solo` (the default), or each stream's steps, acceptance criteria and the paths only it may change, plus the contracts between streams.
  - Plan approval shows the team and lets you choose solo; `brief.md` records `Team:`.
  - Each stream's reports are `develop-<stream>-<n>.md` and `review-<stream>-<n>.md`, with a `Stream:` line, and fix-round limits apply per stream.
  - Claude Code runs streams in parallel; Codex and Cursor run them one after another.
  - Teams form only when the Architect and Developer are both installed.

## 0.36.0

### Minor Changes

- 6967798: **Claude Code by default.** A fresh install without `--tools` now installs for Claude Code only, not for all three tools. Pass `--tools` to choose others, for example `--tools claude,codex,cursor`.
  
  - Updates are unchanged: they keep the tools chosen last time, so existing installs keep their tools.

## 0.35.0

### Minor Changes

- b07b8c4: **Social post graphics in Figma.** `/shield-social graphics [row]` has the Designer fill a checked or approved post's template in Figma, after your yes each time.
  
  - The Designer no longer needs the Architect, so `--roles design` installs alone.
  - It gets four Figma tools, `create_session`, `get_metadata`, `get_screenshot` and `use_figma`, by exact name in its `.skills/tools.md` row, which the command proposes. Never the whole server.
  - The social settings gain `Figma file` and `Graphics page` lines, which setup and the first `graphics` ask for.
  - The Designer no longer changes design files in `/shield` runs, even when a plan asks it to.
  - Graphics is not verified in Cursor, and in Codex and Cursor only the Designer's rule limits its tools.
  - Without the Designer or the Figma tools, or without your yes, you fill each template by hand from its draft's Template fields.
- 04746df: **New social roles and `/shield-social`.** A `social` group plans content for several accounts, such as a company page and its founders' own pages, and drafts posts from the project's own files for the user to approve and post, LinkedIn first.
  
  - The Social Strategist plans content and fills the schedule with sourced topics; the Social Writer, which needs it, drafts posts in each account's voice; the Social Editor, which needs the Social Writer, checks each draft in a fresh context. Add them with `--add-roles social`.
  - `/shield-social` keeps `marketing/social/`: a settings file, a voice file per account, the content plan, the schedule, drafts and reports.
  - Nothing is posted, scheduled on a platform or signed in to: the roles only read, every claim names its source or is marked `[TO CONFIRM]`, and clients are named only where the settings say permission exists.
  - Language and spelling come from the project's settings, never a default.
  - Every agent's list of commands it must never invoke now includes `shield-social`.

## 0.34.0

### Minor Changes

- 56d6c2f: **Local installs, and no duplicate `.shield/` ignore.** Shield's installer takes `--local` for using shield privately in a shared repository: it writes nothing to `AGENTS.md`, `CLAUDE.md` or `.gitignore`, and updates remember it.
  
  - `--local` removes shield's sections from `AGENTS.md` and `CLAUDE.md`, and `.gitignore`'s only when the file already ignores `.shield/` with its own line.
  - Claude Code reads shield's guidance from `.claude/rules/shield.md` instead.
  - `--update --no-local` turns it off and adds the sections back.
  - Any install now leaves a `.gitignore` alone when it already ignores `.shield/` itself.
  - Uninstall mentions keeping `.gitignore`'s `.shield/` entry only when the file has shield's section.

## 0.33.2

### Patch Changes

- a88acc6: **The Reviewer and the Editor now pass a change with `APPROVED`.** It replaces `READY_FOR_TEST`, which read oddly when no Tester is installed, in their reports, the status table in `handoffs.md` and the Dispatcher's Review phase.

## 0.33.1

### Patch Changes

- d548a5d: **Memory recall works for every role, and the Editor can check sources on the web.** `recall --role` takes any role, using a default strategy for roles without their own, so the Dispatcher can save memory for the design and SEO roles.
  
  - The default reads the brief, ticket and the plan's Outcome, Acceptance criteria and Design.
  - `seo.md` is no longer a task path.
  - The Editor gets WebFetch and WebSearch to read public pages that check claims, quoting each source with its URL and date, and runs no outside calls through the shell.
  - With the Editor installed, the Writer cites those sources as checked by the Editor.

## 0.33.0

### Minor Changes

- 3a41c21: **New Writer and Editor roles, for repositories of documents.** A new `content` group holds `writer`, which writes the documents an approved plan asks for when no coding role is installed, and `editor`, which checks them against the plan and the project's writing rules when no review role is installed.
  
  - With no testing role, a run the Writer built can end `Done` when the Editor ran every Verification command and every acceptance criterion passed.
  - The Editor alone installs `/shield-review`, to check your own document changes.

## 0.32.0

### Minor Changes

- 30fd55f: **New SEO and Analytics Analyst role.** `seo-and-analytics-analyst`, in the marketing group, writes a search and measurement brief, `seo.md`, when a plan marks SEO Required.
  - The brief covers page metadata, URLs, structured data, crawling, analytics events, consent and the facts a privacy page needs, and the Developer, Reviewer and Tester read it like `ia.md` and `ux.md`.
  - It works from the project's brief rather than one business, so an audit mode for client sites can follow.

## 0.31.1

### Patch Changes

- c9cb72d: **Memory recall puts the records a task needs first.** Records are ordered by the task's key words (its most-used words that few records contain), and every record not shown is named as far as the output allows.
  
  - Run-file names such as `brief.md` and `plan.md`, and paths under `.shield/`, are no longer task paths.
  - `list` names the rows it cuts.
  - More critical records print in full when few rows match.
  - An older log with no entries left says so, and the Dispatcher offers to tidy it.

## 0.31.0

### Minor Changes

- 9b5e9fd: **Roles read only the memory records their task needs.** New `recall` and `search` commands in `.agents/scripts/shield-memory.mjs` match records by the task's paths, modules and keywords, and always print the critical records that apply.
  - Every software role and the Dispatcher use them, and each match says why. Records not shown are named, or counted when their ids don't fit.
  - Limits and a token budget can be set under `## Memory` in `.memory/workflow.md`.
  - `list` now names an older log whose title was edited.

## 0.30.0

### Minor Changes

- 64e2813: **Move older memory logs into records.** `node .agents/scripts/shield-memory.mjs migrate` moves the entries in a `.memory/decisions.md` or `pitfalls.md` from 0.28.0 or earlier into `.memory/records/`, and the Dispatcher offers it from `/shield-init` and at the end of a run.
  - The dry run comes first, and the user approves it before `migrate --write` writes anything.
  - Entries it can't read stay in the log, byte for byte.
  - A log left with nothing in it is deleted.
  - Reruns don't duplicate records, even after a run that stopped part way.

## 0.29.0

### Minor Changes

- bf798de: **Memory records: one file per decision, pitfall or other durable fact.** Projects with a software role keep what shield learns in `.memory/records/<id>.md`, each from one template with YAML frontmatter (type, status, priority, dates, tags, the paths it applies to and links to related records), so roles read only the records that bear on their work.
  - New installs get the template, `.agents/templates/memory-record.md`, and a script, `.agents/scripts/shield-memory.mjs`, that lists, prints and checks records with Node built-ins only. They no longer create `.memory/decisions.md` or `.memory/pitfalls.md`.
  - An existing `decisions.md` or `pitfalls.md` is left as it is and still read; the Dispatcher adds nothing new to it.
  - A later release offers to move their entries into records.

## 0.28.0

### Minor Changes

- 8b74a1c: **List shield's roles and groups from code.** `import { groups, roles } from '@jakezneal/shield/catalogue'` gives every group with its roles, and each role's id, name, description, group and required roles, with TypeScript types (`ShieldGroup`, `ShieldRole`), so other tools can offer them.
  - The package now has an `exports` field: `@jakezneal/shield/catalogue` and `@jakezneal/shield/package.json` are the only paths it can be imported by. The `shield` command, installed files and the installer's output are unchanged.

## 0.27.2

### Patch Changes

- 512f3e0: **Published from GitHub Actions, with provenance.** shield's releases are now published to npm by its release workflow, through npm trusted publishing, and shield is under the MIT licence. Installed files and the installer's output are unchanged.

## 0.27.1 (09/12/2026)

- **Installed instructions name the installer, not its entry.** Every "rerun `install.sh` with ..." in the installed guides, procedures, commands and `.skills/` files now says "rerun shield's installer with `--...`", which works for `npx @jakezneal/shield@latest` and for `install.sh` in a clone. `.agents/README.md` says what the installer is and how to point it at a project (`--here` or `--project <path>`).
- **The marker comments and the manifest header** in `AGENTS.md`, `CLAUDE.md`, `.gitignore` and `.agents/shield.manifest` say "shield's installer" too. The next update replaces the marker lines and reports `AGENTS.md`, `.gitignore` and (with Claude Code) `CLAUDE.md` as updated, once. Text outside the blocks is untouched.
- An edited `.agents/*.md`, `.skills/registry.md`, command or `.claude/skills` copy keeps its text, with the new wording beside it as a `.shield-new` to merge. An existing `.skills/tools.md` keeps its old line, because shield never changes that file; the instruction there is still correct for a clone.
- The installer's output and options are unchanged.

## 0.27.0 (09/12/2026)

- **Run shield from npm.** `npx @jakezneal/shield@latest --here --roles engineering` (or `pnpm dlx @jakezneal/shield@latest`) installs, updates, adds roles to and uninstalls shield with the same options as `install.sh`, with no clone of shield and no `pnpm install`. Keep `@latest`, since npx can reuse an older copy it has cached. The package isn't published yet.
- **Installed files are unchanged.** The package installs exactly what `install.sh` does from a clone, and prints the same output, apart from its help, which names `shield` in place of `install.sh`. It needs Node.js 22.18 or later, and refuses older versions with the same error as `install.sh`.
- **`install.sh` works as before** from a clone, after `pnpm install` there, and runs the TypeScript sources with no build step. Only the npm package is compiled, into `dist/` when packed, which is never committed and which `install.sh` never reads.
- Ticket files by ticket source, announced for 0.27.0, move to 0.28.0.

## 0.26.0 (08/12/2026)

- **Procedures and commands install only with the roles that use them.** `.agents/ideas.md` and `/shield-idea` install with the Market Researcher, `.agents/jobs.md`, `job-sources.md` and `/shield-jobs` with the Job Scout, `.agents/marketing.md` and `/shield-market` with the Marketing Strategist, and `.agents/sales.md` and `/shield-sales` with the Lead Researcher. `/shield` installs with the Architect, Reviewer or Tester, `/shield-plan` with the Architect and `/shield-review` with the Reviewer or Tester. Each command's Claude Code copy (`.claude/skills/`) and Codex and Cursor copy (`.agents/skills/`) follow the same rule. The three scripts keep their conditions. Before, every install had every procedure and command, and the ones without their roles only said how to add them.
- **Adding and removing roles.** `--add-roles` adds the procedures and commands of the roles it adds. Updating with `--roles` removes the unedited ones no remaining role uses, with `(no longer part of shield for these tools and roles)`, and keeps an edited one with a notice to delete it when ready. So updating an engineering, design or other install without those roles removes the unedited group procedures and commands, and an install without the Architect, Reviewer and Tester loses `/shield`.
- **Still in every install:** the report hook, `/shield-init`, `/shield-ticket` and the ticket files (`.agents/tickets.md`, `.agents/templates/`). Ticket files are to install only with a ticket source in 0.27.0.
- Every install's `.agents/README.md` changes one line, and installs with the Marketing Strategist get a reworded last step in `.agents/marketing.md` and a reworded line in the Marketing Strategist agent: a change's request is given to shield in the site's project, as a run or a ticket, rather than naming `/shield` or `/shield-ticket`, which this install may not have. An edited copy keeps its text until you merge its `.shield-new`.

## 0.25.0 (08/12/2026)

- **Client backlog audits**, through `/shield-sales audit <company> backlog`, when the Product Manager is installed with the Lead Researcher. Once you confirm the client agreed, the Product Manager audits the client's backlog against its brief: unclear or missing acceptance criteria, oversized items, duplicates, dependency risks and fit to the client's goals, with a proposed order of at most 20 items and suggested acceptance criteria for at most 5 high-priority ones. Its report, `clients/<company>/audits/<nnn>-backlog.md`, has For the client, For you, Sources and Open questions, and shield copies the client part, unchanged, under `## Backlog` in `audits/<nnn>-client.md`. The pipeline stage doesn't change; `propose` is offered next. Plain `audit <company>` is unchanged, and `workflow.md`'s Product Manager setting still governs only this project's own work.
- **No copy of a backlog is kept.** The client's Jira or Trello stays the record; only the audit is saved. The backlog comes from one of three sources:
  - **The client's Jira, read live**, on the site and with the JQL query the client agreed to, both saved in the client brief's `## Access`. The site is never used as this project's own Jira. In Claude Code, before reading live, `audit` checks that the Product Manager's row in `.skills/tools.md` gives exactly `getAccessibleAtlassianResources`, `searchJiraIssuesUsingJql` and `getJiraIssue` and nothing wider (no whole server, tool that writes or `Bash`). If not, it proposes that row, never a whole server or a tool that writes, and stops without a yes; a changed row has you rerun `--update` and start a new session. It then checks the installed Product Manager agent: no `.shield-new` copy may wait beside it, and in Claude Code its tools may hold no `Bash` and no whole server; otherwise it asks you to merge and stops. The role queries only that site, narrows the query but never widens it, requests only non-person fields, also when it fetches single issues, and reads at most 200 items. Needs the Atlassian MCP server and Jira Cloud; with only the Atlassian CLI, use an export.
  - **An export you keep outside the folder shield is installed in** (`.csv`, `.tsv`, `.json`, `.md` or `.txt`; a Trello board's JSON or CSV export works), read through shield's new backlog script, `.agents/scripts/shield-backlog.mjs` (Node built-ins only, installed with the Lead Researcher and the Product Manager together). It refuses files inside this folder, spreadsheets (save as CSV) and files over 20 MB, and prints only open items' backlog fields (key, title, type, status, priority, labels, parent, links, estimate, sprint, due and dates, and a description cut to 300 characters), at most 100 items and about 25 KB (counted in UTF-8 bytes, so non-Latin backlogs fit too), so the output reaches the role whole, with email addresses (in any script), Jira mentions and `@name` mentions masked. A local part or handle that switches script between two letters (`taro山田@`) still shows its first part. Masking every `@name` also hides decorators, CSS at-rules and package names such as `@angular/core`, which the role sees as `[person]`. When items are left out, `audit` asks for a filtered export (one epic, or the top of the backlog). Assignees, reporters, watchers, members, comments and every other column never reach the role.
  - **Pasted text** of up to 25,000 characters, after shield lists any email addresses and phone numbers in it so you can paste again without them.
- **Client brief.** With the Product Manager installed, `brief <company>` is available even without a website auditing role, and the brief gains a `## Product` section and two `## Access` lines: where the backlog comes from, and whether the client agreed to it being read.
- **The Product Manager no longer has a shell** in Claude Code (`tools: Read, Grep, Glob, WebFetch, WebSearch, Skill`), in every install, so its Jira access is limited to the read tools its tools row lists. Its other modes need only reading.
- **Without every role.** With the Lead Researcher but no Product Manager, `audit <company> backlog` says how to add it (`--add-roles product-manager`). With the Product Manager but no website auditing role, `audit` says shield can audit only the backlog, and how to add the site audits.
- Every install's `shield-sales` command changes (its description and argument hint name backlog audits), and every install with the Product Manager changes its Claude Code agent's `tools:` line, so an edited command or agent keeps its text until you merge its `.shield-new`. So does an edited `.agents/sales.md` in installs with the Lead Researcher, and an edited `handoffs.md`, `.agents/README.md` or Product Manager agent in installs with both roles.

## 0.24.0 (08/12/2026)

- **Client site audits**, driven by two new `/shield-sales` modes:
  - **`brief <company>`** drafts a client brief from the company's research and scope, asks for the rest a few lines at a time, and saves `clients/<company>/.memory/brief.md` once you approve. It has the marketing brief's shape plus `## Access`: the client's code folder and whether the client agreed to it being read, with the date. It holds facts about the company only, never people.
  - **`audit <company> [url]`** runs the installed auditing roles in turn against that brief, each naming the audits before it: the Information Architect, the UX Designer and the Marketing Strategist, each in a client variant of its audit mode, then the new Technical Auditor. Reports are saved in `clients/<company>/audits/` as `<nnn>-ia.md`, `<nnn>-ux.md`, `<nnn>-marketing.md` and `<nnn>-tech.md`. Each has `## For the client` and `## For you` (the service each finding points to, its effort, and anything to raise in person), and shield copies only the client parts, unchanged, into `<nnn>-client.md`, for you to check and send. The pipeline stage doesn't change; `propose` is offered next.
- **Technical Auditor**, a new role in the `sales` group (needs the Lead Researcher), on Opus. It checks a client's site as a visitor would, through shield's new site-check script, `.agents/scripts/shield-site-check.mjs` (Node built-ins only, installed with the role):
  - `headers` fetches at most 15 URLs on one site (one host, and its first URL's port or the scheme's default), one plain GET at a time with a pause between, sending no cookies and following no off-site redirect, and prints status, timing, size, security headers and the ones missing, attributes of at most 20 cookies (never names or values), certificate expiry, the generator tag and third-party script hosts. It never prints a page's body, prints each page as soon as it is done, and starts no new page after about 100 seconds, so a slow site can't run past an agent's shell time limit.
  - `speed` asks Google's PageSpeed Insights for performance, accessibility, best-practice and search scores, field data, lab metrics, failing audits and stack packs. It reads `PAGESPEED_API_KEY` from the environment or `.env`, sends it only to Google, and never prints it; without a key Google often refuses, and `audit` then tells you how to add one to `.env`.
  - Where the client agreed, it reads the client's code, read-only, in a folder you name outside the folder shield is installed in, at most 60 files, and never runs, installs or builds it. It never reads `.env` files or private keys, and reports a committed secret by file and line, never its value.
  - It never scans ports, probes for admin pages, files or known weaknesses, guesses addresses, signs in or submits a form, and never claims WCAG conformance. Only its instructions limit its shell to the script, as for the Job Scout. It is `readonly: false` in Cursor, so it can run the script, until it is checked whether a read-only subagent may.
- **Client code stays out of the studio repository.** `audit` uses the brief's Access line only after you confirm the client agreed, refuses a folder inside the folder shield is installed in, never copies code into `clients/`, and tells you to allow reading the folder when asked rather than add it to the session or workspace, which can load the client project's own agents and instructions.
- **Without every auditing role.** With no auditing role installed, `audit` says how to add one. With the Technical Auditor alone, the audit is technical only; without it, the audit says what it leaves out.
- **Adding it.** Sales and `all` installs record role ids, so they don't gain the Technical Auditor on update: add it with `--add-roles sales`. Until then, `audit` says how.
- Installs without the Lead Researcher see no change, apart from the `shield-sales` command's description, which now mentions client audits, in every install. An edited `shield-sales` command keeps its text until you merge its `.shield-new`, in every install. So does an edited `.agents/sales.md`, `handoffs.md`, `.agents/README.md` or `models.md`, or Information Architect, UX Designer or Marketing Strategist agent, in installs with the sales roles.

## 0.23.0 (07/12/2026)

- **Scoping and proposals**, two new roles in the `sales` group, driven by two new `/shield-sales` modes:
  - **`scope <company>`** takes notes from a call, pasted or given as a text file such as a transcript (`.txt`, `.md` or `.vtt`), or asks discovery questions when there are none, and saves them unchanged as `clients/<company>/discovery/<nnn>-notes.md`. The **Solutions Consultant** (needs the Lead Researcher) then writes a scope in `discovery/<nnn>.md`: the problem in the client's terms, 2 to 4 options from your services, risks, and an effort range in person-days for each option, with a recommendation and questions for the client. Unknown technical areas become risks or a paid discovery or spike option. It prices nothing.
  - **`propose <company> [options]`** has you pick up to 3 options as tiers. The **Proposal Writer** (needs the Solutions Consultant) prices them from a matching package price in your offer, or otherwise effort times your day rates, never below your minimum engagement, and writes a proposal and a statement of work, with its workings, which rule priced each option and the source of every claim kept for you. It never reads the discovery notes, names a case study's client only where your profile allows, and asks when a rate is missing.
  - Both run on Opus, edit nothing, have no shell or web tools, and are `readonly: true` in Cursor.
- **Profile.** With the Proposal Writer installed, the sales profile gains `## Rates`, `## Terms` and `## Case studies`. `propose` asks for any that are missing, and saves them on a yes.
- **Discovery notes** are kept as you give them, only in each company's `discovery/`, and may name people: an exception to the contacts rule. Before saving them, `scope` lists any email addresses or phone numbers it sees, so you can remove them first. Scopes, proposals, the pipeline and dispatches refer to people by job title, and `/shield-sales forget <name>` shows you the matches, then replaces the name with `[name removed]` in every company's notes, whether or not the person was a contact.
- **Client copies.** The full report is saved in `clients/<company>/proposals/<nnn>.md`, and the proposal and statement of work alone in `<nnn>-proposal.md` and `<nnn>-sow.md`, so internal notes never reach the client's copy. They are drafts for you to check and send; the terms are not legal advice.
- **Adding it.** Sales and `all` installs record role ids, so they don't gain the new roles on update: add them with `--add-roles sales`. Until then, `scope` and `propose` say how.
- An edited `.agents/sales.md` or `shield-sales` command keeps its text until you merge its `.shield-new`, in every install. So does an edited `handoffs.md`, `.agents/README.md` or `models.md` in installs with the new roles.

## 0.22.0 (07/12/2026)

- **Sales roles**, in a new `sales` group (`--roles sales`), driven by the new `/shield-sales` command (`setup`, `find`, `research <company>`, `email <company>`, `pipeline`, `forget <name>`):
  - **Lead Researcher** finds companies that fit your sales profile from the public web (at most 10 companies and 30 pages a search, skipping any already in the pipeline), and writes a one-page company brief before a call (at most 15 pages), with a source and date for every claim. It researches companies, never people, and never reads LinkedIn. It runs on Sonnet.
  - **Outreach Writer** (needs the researcher) drafts a first email of at most 120 words and follow-ups of at most 80 for one company, in a chosen sender's voice, from the profile and the company brief only. Every draft names the sender and the business and ends with your opt-out line, and companies that look like sole traders or partnerships are flagged, because UK PECR needs their consent first. It sends, schedules and tracks nothing, has no web tools, and runs on Opus.
  - Both edit nothing, have no shell, and are `readonly: true` in Cursor.
- **Clients folder.** Sales lives in `clients/`: a sales profile in `clients/.memory/profile.md` (setup offers to copy matching lines from the marketing brief), one row per company in `clients/pipeline.md`, searches in `clients/searches/`, and a folder per company from its first lead, with `research/` and `outreach/`. Setup warns that `clients/` holds named contacts, and recommends a private repository both partners clone, never the website's.
- **Contacts.** Shield keeps only the contacts you give it (work name, job title, work email, where you found them and the date), in each company's `.memory/contacts.md`, never a personal email address or phone number. Only a contact's name and job title reach a dispatch, and only the name a draft. `/shield-sales forget <name>` removes a person; git history keeps earlier copies until you rewrite it.
- **"Set up shield"** for installs with only non-software roles now has one step 5, "Tell the user how to start with each installed command:", with a bullet per installed command, in place of a numbered step per command.
- **Adding it.** An `all` install records role ids, so it doesn't gain the sales roles on update: add them with `--add-roles sales`.
- Every agent file changes (its list of shield commands now includes `shield-sales`), so an edited agent keeps its text until you merge its `.shield-new`. So does an edited `dispatcher.md` in installs with only non-software roles, and an edited `dispatcher.md`, `handoffs.md`, `models.md` or `.agents/README.md` in installs with the sales roles.

## 0.21.0 (07/12/2026)

- **Marketing Strategist**, in a new `marketing` group (`--roles marketing`), driven by the new `/shield-market` command (`setup`, `audit [url]`). It audits a website against your marketing brief (positioning, messaging, calls to action, proof and trust, search basics, and up to three named competitors) and ends with one prioritised list of changes, each with its impact, effort and a request to pass to `/shield` or `/shield-ticket`. It runs on Opus, edits nothing, has no shell, and is `readonly: true` in Cursor.
- **Marketing brief.** `/shield-market setup` asks about the business, its offer, clients, positioning, goals, competitors and site, and saves `marketing/.memory/brief.md` once you approve. Audits are saved in `marketing/audits/`.
- **Audit mode for the Information Architect and UX Designer.** With the Marketing Strategist installed, `/shield-market audit` dispatches them first, one at a time, to audit the site's structure and navigation, then its journeys to an enquiry; the Strategist merges their findings into its list. Installs without the Strategist see no change in their text.
- **The Information Architect and UX Designer no longer need the Architect**, so a design and marketing install works on its own: `--roles information-architect,ux-designer,marketing`. The Designer still needs the Architect.
- **Adding it.** An `all` install records role ids, so it doesn't gain the Strategist on update: add it with `--add-roles marketing`.
- **Browser and analytics tools, read-only.** Audits read public pages through the web tools. For local or password-protected sites, in Claude Code with Claude in Chrome, give the auditing roles the browser's reading tools by exact name in `.skills/tools.md`; later, your analytics or search console server's read tools. `.skills/registry.md` explains which, and which never to give. Whether a subagent can use Claude in Chrome isn't yet confirmed. No role publishes, sends, signs up, submits a form, spends or changes an account, and reports never copy the names or contact details of individual people.
- Every agent file changes (its list of shield commands now includes `shield-market`), so an edited agent keeps its text until you merge its `.shield-new`. So does an edited `dispatcher.md`, `handoffs.md`, `models.md`, `registry.md` or `.agents/README.md`, and an edited `.agents/roles.md` in installs with the Information Architect or UX Designer.

## 0.20.0 (07/12/2026)

- **Design roles**, in a new `design` group (`--roles architect,design`), each needing the Architect:
  - **Information Architect** writes `ia.md`: the pages in scope as a tree, navigation, exact labels and URLs (with redirects for moved pages), and a content model per page type.
  - **UX Designer** writes `ux.md`: users and tasks, each journey step by step, friction and its fixes, and what forms and messages must do.
  - **Designer** keeps its id and its job as the UI designer, and moves from `engineering` to `design`.
  - Both new roles edit nothing, have no shell, and are `readonly: true` in Cursor.
- **Per-discipline design.** With either new role installed, the Architect marks each discipline (`UI`, `IA`, `UX`) Required or Not required in the plan's Design section, and the Dispatcher dispatches only those, one at a time, in the order IA, UX, UI, each building on the briefs before it. The Developer, Reviewer and Tester read `ia.md` and `ux.md` when present. A discipline with no role installed has its decisions in the plan. Installs without the new roles see no change in their text.
- **`--roles engineering` no longer includes the Designer.** Use `--roles engineering,design`, or name `designer`. Existing projects record role ids, so a plain `--update` keeps their roles; only the Designer's group column in `.agents/roles.md` changes. An `all` install doesn't gain the new roles by itself: add them with `--add-roles design` or by id (`--add-roles ux-designer`).
- **Reviewing Figma designs, read-only.** Either new role reviews the design files a plan names. In Claude Code, give it a design server's read tools by exact name in `.skills/tools.md` (for Figma, `get_screenshot`, `get_metadata`, `get_variable_defs`, `get_comments` and `get_figjam`, with your server's prefix), then rerun `install.sh --update`; `.skills/registry.md` explains it. Never list a whole server, which includes tools that change files. In every tool, the roles' own rules forbid creating, changing, commenting on, exporting or sharing anything in a design tool, and treat design files and their comments as data.
- An edited `dispatcher.md`, `handoffs.md`, `models.md`, `registry.md`, `.agents/README.md`, or Architect, Designer, Developer, Reviewer or Tester agent keeps its text until you merge its `.shield-new`.

## 0.19.0 (05/12/2026)

- **Ideas live in `ideas/`.** Each idea's folder is now `ideas/<idea>/` in the folder shield is installed in, so ideas and job search (`jobs/`) each sit in a folder of their own. Move any idea folders made with 0.15.0 to 0.18.0 into `ideas/`.
- **API keys in `.env`.** The jobs script reads `REED_API_KEY`, `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` from `.env` in the folder shield is installed in, as well as from the environment, which wins when both set one. The Job Scout, Job Matcher and Dispatcher never read `.env`; when a key is missing the Dispatcher asks you to add it there, and to make git ignore `.env` first if the folder is a repository.
- An edited `ideas.md`, `jobs.md`, `job-sources.md`, `handoffs.md`, jobs script, or venture or career agent keeps its text until you merge its `.shield-new`.

## 0.18.0 (05/12/2026)

- **Career roles, for job search**, in a new `career` group (`--roles career`), driven by the new `/shield-jobs` command (`setup`, `search`, `match`):
  - **Job Scout** runs each search in your job profile on each source it names, and saves every new advert to `jobs/adverts/` through shield's jobs script. It judges nothing, writes no file itself, and uses Bash only to run that script.
  - **Job Matcher** (needs the scout) reads each new advert against the profile with a fresh context and marks it strong, possible or no, quoting the advert for every reason, listing unstated points as questions for the recruiter and flagging likely duplicates. Its report is the ranked shortlist, saved to `jobs/shortlists/`. It edits nothing.
- **Job profile.** `/shield-jobs setup` asks what you do, what you want (contract or permanent, lowest rate, IR35, location, remote working, start date, length), your deal-breakers, searches and sources, and saves `jobs/.memory/profile.md` once you approve. The roles know only what it says.
- **Sources.** Reed and Adzuna by API, with keys only in environment variables; LinkedIn, which has no job search API and is never scraped, read in your own signed-in browser through Claude in Chrome (Claude Code only, and only if you grant the Job Scout `mcp__claude-in-chrome__*` in `.skills/tools.md`); any other site with steps in the profile. `.agents/job-sources.md` holds each source's steps.
- **Jobs script.** `.agents/scripts/shield-jobs.mjs` (Node built-ins only) calls the Reed and Adzuna APIs, fetches the full text of new Reed adverts, takes adverts read in the browser on stdin, and saves each as Markdown with its source, URL, pay, type and dates. It skips adverts already saved (same source and ID) and likely reposts (same title, company and location within 60 days), using `jobs/adverts/index.tsv`. It is installed only with the Job Scout.
- Nothing is applied for: no role applies, saves a job, messages a recruiter or changes an account.
- With only venture or career roles, `/shield-init` asks for no ticket source or project memory, and points to the command for each installed group.
- Every agent's list of shield commands it must never invoke now includes `shield-jobs`, so every agent file changes; an edited one keeps its text until you merge its `.shield-new`, as do an edited `dispatcher.md`, `handoffs.md`, `models.md` or `README.md`.

## 0.17.0 (05/12/2026)

- **Developer levels.** Each scenario gives the Developer a level: junior (`copy`), mid-level (`standard`) or senior (`cross-cutting`, `high-risk`), shown in `.agents/models.md` when a Developer is installed. The brief gives the Developer its scenario and level, and its agent file says when each level should escalate: a junior at the first judgement the plan doesn't make, a mid-level when the work reaches modules or interfaces the plan doesn't mention, a senior only for an unmarked high-risk area.
- **Escalation.** A Developer that finds the work heavier than its scenario stops, leaves its changes in place and reports the new status `ESCALATE` with the scenario it needs, why, and the work done so far. The Dispatcher saves it as `escalate-<n>.md` and asks you: escalate (it updates `Scenario:` in `brief.md`, records `Escalated: <old> to <new>`, and reruns the round on the heavier scenario, which later phases also use), continue at the current scenario, or stop. A run escalates at most once, and `summary.md` shows the old and new scenario. Without a planning role there are no scenarios, and the Developer reports `DONE_WITH_CONCERNS` as before.
- **High-risk areas.** New projects' `.memory/project.md` has a `## High-risk areas` section. The Architect marks plan steps that touch a listed area and picks the heaviest scenario; a Developer that meets an unmarked one escalates straight to it. Existing projects can add the section by hand.
- Scenarios in `catalogue.ts` now carry the Developer's level, and are listed lightest first.
- An edited `dispatcher.md`, `models.md`, `handoffs.md`, Developer or Architect agent keeps its text until you merge its `.shield-new`.

## 0.16.0 (05/12/2026)

- **Model scenarios.** Each plan now has a `## Scenario` section: the Architect picks one of four scenarios from the change as planned and says why in a sentence. Plan approval shows the scenario, which roles it changes and to which models, and you can choose another or none without a revised plan. The Dispatcher records it in `brief.md` (`Scenario: <name>`) and dispatches the roles it lists on their scenario models; every other role, and any run without a scenario, uses the usual table. `summary.md` names the scenario.
  - `copy` (only text, copy, configuration or documentation): Developer on `haiku`.
  - `standard`: no change.
  - `cross-cutting` (crosses modules, services or shared interfaces): Developer on `opus`.
  - `high-risk` (authentication, authorisation, payments or billing, security, or data that could be lost): Developer on `opus` at high effort, Reviewer on `opus` at `max` effort, Tester on `opus`.
  - The Architect never changes, since it picks the scenario. The Reviewer never goes below `opus` at high effort (the floor found in the Sonnet benchmark), and the Tester never below `sonnet`. Codex and Cursor get matching models where shield knows an equivalent, and keep their usual ones otherwise.
- `.agents/models.md` has a new Scenarios section with two generated tables (scenarios, and each installed role a scenario changes), only when a planning role is installed. Scenarios live in `catalogue.ts`, checked with Zod.
- The command steps for each tool say to use the scenario row when the run's scenario lists the role.
- `pnpm meter` prices Claude Haiku 5.5 (both prompt-length tiers) and reports the run's scenario from `brief.md`.
- The README's model table now lists the venture roles.
- An edited `dispatcher.md`, `models.md`, `handoffs.md` or Architect agent keeps its text until you merge its `.shield-new`.

## 0.15.0 (05/12/2026)

- **Venture roles, shield's first beyond software**, in a new `venture` group (`--roles venture`):
  - **Market Researcher** answers one question about a business idea from the web, with a source and date for every claim and a method for every number, and writes the memo (and CSV tables, a source on every row) into the idea folder itself.
  - **Evidence Reviewer** (needs the researcher) re-reads the sources with a fresh context and marks each claim supported, weak or unsupported, with a reason and a follow-up question for the doubtful ones. It edits nothing.
  - **Venture Planner** (needs the reviewer) judges the idea against its brief from reviewed claims only (continue, change course or stop, with the cheapest next test), and writes the business plan when you go ahead. It has no web access and edits nothing.
  - None of them signs in, signs up, buys anything or contacts anyone.
- **`/shield-idea`** (`$shield-idea` in Codex) drives them: `new <name>` asks for the idea and its limits and saves a brief you approve to `<idea>/.memory/brief.md`; anything else is a research question; `review`, `verdict` and `plan` do what they say. A review runs by itself before a verdict or plan. The procedure is in the new `.agents/ideas.md`, and `handoffs.md` describes the idea folder.
- **A folder with only venture roles skips the software setup:** `/shield-init` asks for no ticket source and drafts no project memory.
- The role prompt's name column now fits the longest role id.
- Every role's list of shield commands it must not invoke now includes `shield-idea`.

## 0.14.0 (05/12/2026)

- **The `delivery` group is now `engineering`.** `--roles engineering` (or `--add-roles engineering`) installs the Architect, Designer, Developer, Reviewer and Tester; `--roles delivery` is no longer accepted. The group column in `.agents/roles.md`, the usage text and the hints follow. Projects record role ids, not groups, so an update needs nothing new.
- **Agent sources sit in a folder per group** in shield's own repository (`.claude/agents/engineering/`, `.claude/agents/product/`), ready for more groups. The installer finds a role's source from its group in `catalogue.ts`, so a source in the wrong folder is refused. Installed agents stay flat in every tool, and error messages about a source now name its folder.
- Everything else behaves as before, as shown by `tests/parity.sh` against 0.13.0 with its group renamed.

## 0.13.0 (04/12/2026)

- **shield is now just "shield".** "Agents of S.H.I.E.L.D" and "Software Heuristic Intelligence & Engineering Logistics Dispatcher" are gone, and agents, commands, `.agents/README.md`, the installer's usage text and the `AGENTS.md` block heading ("shield agent team") say "shield". Commands, `shield-*` file names and options are unchanged.
- `.agents/README.md` opens with what shield is: a team of AI roles you assemble for the project, each with a clear job and something you can check, with nothing important done without your approval.
- Updating replaces the `AGENTS.md` block and unedited files as usual. An edited `.agents/README.md`, agent or command keeps its text until you merge its `.shield-new`.

## 0.12.0 (04/12/2026)

- **Add roles without restating the ones you have:** `install.sh --add-roles <list>` takes the roles recorded in `.agents/shield.manifest`, adds the listed ones and runs an update, so every file also moves to this version. It takes the same names, groups and `all` as `--roles`, and giving it more than once adds every list. If every role given is already installed, it says so.
- **Requirements are checked against the combined set** and never added for you. A missing one is refused and nothing is changed.
- It works with or without `--update`, and with `--tools`, `--dry-run` and `--force` as an update does. It can't be combined with `--roles` or `--uninstall`, and needs shield to be installed already. `--update --roles <list>` still replaces the set, and is how roles are removed.
- `roles.md`, `.agents/README.md` and `dispatcher.md` now point to `--add-roles` for adding roles.
- Every other option behaves as before, apart from the usage text, as shown by `tests/parity.sh`.
- An edited `dispatcher.md`, `roles.md` or `README.md` in `.agents/` keeps its text until you merge its `.shield-new`.

## 0.11.0 (04/12/2026)

- **Long command output now goes to a log.** The Developer and Tester send test suites, linters, type checks, builds and other long output to `<run folder>/logs/<role>-<round>-<n>.log`. Their reports give each command, its exit code, pass and fail counts, up to 20 failure lines and the log path. Logs stay in the gitignored run folder on your machine and can be deleted.
- **Those logs are the only thing a role writes in `.shield/`.** `handoffs.md` and the Dispatcher say so when either role is installed. The Tester's fresh-evidence rule is unchanged, and another role's log is never its evidence.
- **The Reviewer now lists the changed files first** (`git diff --stat <base commit>` and untracked files), reads diffs a batch at a time by area and reviews every changed source file. It notes lockfiles and generated files without reading them line by line, unless the plan touches them, and lists them under Residual risk.
- **Mechanical fields come from tools:** changed paths, git status, exit codes and test counts are copied from command output, never written from memory. The Developer's "Files changed" now says what changed by file or area, with the paths in Git status, and the summary's "What changed" takes its files from git.
- **A fix-round Developer** now checks and reports only the acceptance criteria its findings cite.
- Codex and Cursor agents change the same way, since they come from the same sources.
- The saving has not been measured.
- An agent file or `handoffs.md` you have edited keeps its text until you merge its `.shield-new`.

## 0.10.0 (04/12/2026)

- **Plans now put the contract first.** Outcome, Acceptance criteria, Steps, Test plan, Verification and Risks and rollback come first, then Design, Skills and Out of scope. A final `## Background` holds user decisions, assumptions, context inspected and the approach with the rejected alternatives. It replaces the Context inspected, Decisions and assumptions and Approach sections. Anything building or checking the change relies on also goes above it, and ticket acceptance criteria are copied word for word.
- **The Tester reads only what it needs:** the plan up to Background, the review's "Notes for the Tester", the develop report's "Concerns and gaps" and, in fix rounds, the earlier test report's findings. **A fix-round Developer** reads the findings it was given and the sections they cite, and reads more if that isn't enough. Both are given `sed` commands for this. The Reviewer still reads the whole plan.
- **Fix briefs now name the reports that hold the findings,** and a finding's Location includes the AC or plan section it concerns.
- Plans from earlier runs have no Background, so they are still read whole.
- Codex and Cursor agents change the same way, since they come from the same source.
- The saving has not been measured yet.
- Development: `pnpm meter` now counts the plan words each dispatch read, and the total downstream of the Architect.

## 0.9.1 (04/12/2026)

- **The report hook now writes each report all or nothing**, through a temporary file (`.shield/inbox/<agent id>.md.tmp`) and a rename. A hard link, FIFO or symlink at the inbox path is replaced rather than written through, so it can no longer change a file elsewhere or hang the hook, and an old temporary file there doesn't block a save. Before, a symlink was left in place.
- **In Claude Code, the Dispatcher's save line now checks the `Role:`, `Round:` and `Status:` lines**, and writes literal paths instead of a shell variable, so that Claude Code can check them. According to Claude Code's documentation, acceptEdits mode should not prompt for it (not checked live). Manual (default) mode still asks for `mv` and `rm`.
- Development: comment and naming fixes (`isRecord` is now `isObject`).

## 0.9.0 (04/12/2026)

- **In Claude Code, roles now save their own reports through a hook**, so the Dispatcher no longer retypes them. Each Claude Code agent has a `hooks:` line that runs the new `.claude/hooks/shield-save-report.mjs`, which writes the report byte for byte to `.shield/inbox/<agent id>.md` (gitignored) and does nothing else: in auto mode from the `SubagentHandback` call, otherwise from the final message when the agent stops. The Dispatcher moves the file into the run folder if its `Status:` line matches the report it received.
- **The hook needs `node` on your PATH and a trusted workspace** (`claude -p` doesn't count as trusted). Without either, or if no matching file appears, the Dispatcher writes the report itself, as before. Probed on Claude Code 2.1.331.
- **To turn it off,** delete the `hooks:` line from an agent in `.claude/agents/`, or set `disableAllHooks` in your Claude Code settings, which turns off every hook.
- After updating, start a new Claude Code session. An agent file you have edited is kept, so it doesn't gain the line until you merge its `.shield-new`.
- **Codex and Cursor installs are unchanged**, apart from the version line in `.agents/shield.manifest`. With all tools installed, the shared `.agents/skills/` commands change only in their `## In Claude Code` section.

## 0.8.1 (04/12/2026)

- **Shield's clone uses pnpm instead of npm.** `package.json` pins pnpm 12.26.0, which pnpm downloads by default when yours is another version. In an existing clone, delete `node_modules` and run `pnpm install`. Without the installer's packages, `install.sh` now says to run `pnpm install`.
- **Installed projects need nothing, and nothing installed changes**, apart from the version line in `.agents/shield.manifest`: `tests/parity.sh` finds no differences from 0.8.0.
- Development: code is formatted with Prettier (`@jakezneal/prettier-config`) and linted with oxlint, and `pnpm test` checks both. Shield's code rules (`as const` enums, no `any`, declared return types, `satisfies`, why-only comments) are applied and recorded in `AGENTS.md`.

## 0.8.0 (04/12/2026)

- **The role catalogue is now `catalogue.ts`**, plain data in shield's folder, checked with Zod when the installer loads it. It holds the groups, and for each role its requirements, description, models per tool and Cursor read-only flag. The installer generates the roles, models and tools tables from it for the installed roles. Adding a role takes one catalogue entry and one agent source. **Nothing that is installed into a project changes**, apart from the version line in `.agents/shield.manifest`: `tests/parity.sh`, leaving out the three groups of scenarios that 0.7.0 can't run or differs in, finds no differences from 0.7.0. (In two scenarios with a deliberately broken agent source, it first removes the old `cursor-readonly` line from both copies.)
- **Changed for edited copies of shield's source:**
  - The installer no longer reads the Markdown tables. In shield's source they sit between table markers and are refreshed from the catalogue with `npm run catalogue`; change `catalogue.ts` instead.
  - `cursor-readonly` is gone from the Claude Code agent sources; it is `cursorReadonly` in the catalogue.
  - A line number in a role marker error in an agent source is now one lower.
  - The whole catalogue is now checked on every run, and every problem is reported with its field, such as `roles[2].models.cursor.model`. Any bad entry refuses the run, including a bad model for a role or tool you aren't installing, a repeated id or a requirement that isn't a role. A broken table marker is refused too.
  - An agent source of an installed role is now refused, for every tool and before anything is written, unless it starts with a `---` line, has a closing `---`, has only `key: value` lines between them, including `name: shield-<role>` and a description, and has text after them. 0.7.0 refused some of these only when installing for Cursor, and otherwise installed agents without a description or instructions.
- **Hardening:** install and update now refuse, before writing anything and in a dry run too, when there is a folder where they would write the manifest or a `.shield-new` file, or, with `--force`, a managed file. 0.7.0 stopped partway. An update without `--force` over a folder at a managed path still writes the new version beside it, as before.
- Development: `npm run catalogue`; `tests/parity.sh` gains `--skip`, scenarios for symlinked, unreadable and folder paths, and a check that neither installer changed its own source.
- Downgrading: running the 0.7.0 installer's `--update` only rewrites the manifest's version line.

## 0.7.0 (03/12/2026)

- **The installer is now TypeScript, run by Node.** `install.sh` is a small POSIX sh wrapper that runs `src/main.js`; the installer's logic moved from sh and awk into typed modules in `src/`, validated with Zod. Across the parity matrix, behaviour is unchanged: the 554 installer runs of `tests/parity.sh` (installs, updates, uninstalls, migrations and refusals) write byte-identical files and print identical messages and exit codes to 0.6.0, and the 984 checks in `tests/test-install.sh` pass. Known differences in edge cases outside the matrix are listed below. **Nothing that is installed into a project changes**, apart from the version line in `.agents/shield.manifest`.
- **New requirement for the shield clone:** Node.js 22.18 or later, and `npm ci` once in your clone (and again after a pull that changes `package-lock.json`). Without Node, or before `npm ci`, `install.sh` says so and changes nothing. Installed projects need neither.
- **Hardening:** `--update` and `--uninstall` refuse a manifest that lists a path outside the project (an absolute path, or one containing `..`), naming the manifest and changing nothing. Before, a tampered manifest could make them remove files outside the project.
- **Hardening:** install and update refuse, before writing anything and in a dry run too, when a path they would write (a managed or seeded file, the manifest or a `.shield-new`) is a symlink that points to nothing. Nor is a backup written through one. 0.6.0 stopped partway at such a link on macOS, and its dry run didn't mention it. Symlinks to existing files behave as before.
- **Known edge-case differences from 0.6.0** (compared on macOS):
  - Error and warning text for file system problems differs. For example, a managed file that can't be read, or a folder in its place, is still treated as edited, but shield's own warning names it instead of `sha256sum`'s.
  - A folder where a `.shield-new` file or the manifest should be written now stops the run. 0.6.0 wrote inside the folder and carried on.
  - A project `AGENTS.md` or `.gitignore` that isn't valid UTF-8 is now handled byte for byte; 0.6.0 could fail on it.
  - Wildcards in `--tools` and backslash escapes in `--roles` are no longer interpreted.
  - A missing file or template in shield's own source is reported differently, and `sha256sum` or `shasum` is no longer needed.
- Development: `npm test` runs the type check (`tsc`), the unit tests (`node --test`) and the command-line tests; `tests/parity.sh <old> <new>` compares two versions of the installer. The POSIX `sh` rule for the installer is gone from `AGENTS.md`.
- Downgrading: running the 0.6.0 installer's `--update` only rewrites the manifest's version line.

## 0.6.0 (03/12/2026)

- **One file per role.** Each role's full instructions now live in its agent file (`.claude/agents/shield-<role>.md`, `.codex/agents/shield-<role>.toml`, `.cursor/agents/shield-<role>.md`). `.agents/<role>.md` is no longer installed, and the agent files no longer send the role to read it. Roles still read `.agents/handoffs.md` first, and report `BLOCKED` if it is missing. In shield's own source one file per role (the Claude Code agent) is the source, and `install.sh` generates the Codex and Cursor agents from it with the models from `.agents/models.md`.
- **Customising a role now means editing its agent file**, once in each tool you use. `install.sh --update` keeps an agent file you've edited and writes shield's new version beside it as `<file>.shield-new`.
- **One file per command.** Each `shield*` command is a single `SKILL.md` with the steps for the installed tools written in as `## In <Tool>` sections. The three mechanics files (`.claude/skills/shield/mechanics.md`, `.codex/shield-mechanics.md`, `.cursor/rules/shield-mechanics.mdc`) are no longer installed. Claude Code only installs 35 files for all roles (was 43), and all three tools 54 (was 64).
- **Updating from 0.5.0** removes the old role files and mechanics files if you haven't edited them. An edited file is kept, with a notice saying shield no longer reads it and where its content now belongs. An old file that one of your edited agents still reads is kept too, and removed by the next update once you've merged that agent's `.shield-new`.
- **Review fixes from 0.5.0.** With a Product Owner but no Reviewer or Tester, the Dispatcher no longer says nothing checks the change (R3). Without the Architect, a review-only run can be continued, and the fresh-session rule applies only to work built in this session (R4). The docs check now catches role names in italics (R5). The user's first build is round 0, the seeds say "Whoever plans the change", and installed files no longer have double blank lines (R6). Without the Architect, a passing Test goes to wrap-up (R7).
- Downgrading: running the 0.5.0 installer's `--update` restores the old role and mechanics files and replaces agent files you haven't edited.

## 0.5.0 (03/12/2026)

- **Every role is optional.** Any set of roles is accepted if it meets the catalogue's `Requires` column (today only: the Designer needs the Architect). `--roles product` or `--roles reviewer,tester` now installs; the "required roles" rule, its prompt labels and its messages are gone. Installed documents describe only the installed roles, as before.
- **Without the Architect**, `/shield`, `/shield-plan` and continuing a run explain that no planning role is installed and stop. Ticket drafting falls back to you writing the ticket from the template, and `/shield-init` asks you to fill in `project.md` and `commands.md` yourself.
- **Without the Developer**, you build the change: the run pauses after plan approval (and after any Design phase), you build on the branch and continue the run, and the installed review and test roles check it. Findings come to you to fix, and `/shield-review` offers no fixes.
- **Without the Reviewer or Tester**, that phase is skipped. Plan approval and the summary say so, without a Tester the outcome is at most `Done with known issues`, and the Developer runs the full test suite itself. Without both, `/shield-review` explains it can't run.
- The installer's next steps suggest `/shield <request>` with the Architect, `/shield-review` with only a reviewing or testing role, and neither otherwise.
- **Role-marker blocks can nest** in shield's own files: a line is kept only when every enclosing condition holds.
- Command descriptions and the three mechanics files no longer name core roles, and `.skills/registry.md`'s stack routing is now a table so it filters by role.
- Downgrading: the 0.4.0 installer refuses a manifest that lacks a core role, so going back from a reduced set needs `install.sh --update --roles` with at least the Architect, Developer, Reviewer and Tester.

## 0.4.0 (03/12/2026)

- **Choose your roles.** `install.sh --roles <list>` takes role names, a group (`delivery`, `product`) or `all`. Without it, a fresh install asks you to choose; without a terminal (scripts, CI) it stops and asks for `--roles`, so fresh installs run from scripts must now pass it. Updates keep the roles recorded in the manifest and never prompt, and installs from 0.3.0 or older keep all seven. `--update --roles <list>` changes them: new roles' files are added, dropped roles' files are removed unless you've edited them, edited shared files get a `.shield-new`, and `.skills/tools.md` and `.memory/` are never touched (shield tells you which rows to change, and warns if `workflow.md` still sets a dropped product role).
- **The Designer, Product Owner and Product Manager are optional.** The Architect, Developer, Reviewer and Tester are required for now, and a list that leaves one out is refused. Without a Designer the Architect puts design decisions in the plan and the Dispatcher skips the Design phase. Without a Product Owner there are no product-question answers or acceptance phase, and without a Product Manager no breakdown or prioritising. Ticket drafting then falls to the Architect, and you reorder tickets yourself.
- **Installed docs list only installed roles.** A new `.agents/roles.md` is the catalogue of roles, and in a project it lists just the installed ones. Shared documents, the model and tools tables, the seeded `.memory/` and `.skills/` files and the `AGENTS.md` section are filtered at install time, so nothing mentions a role that isn't there. The three mechanics files, command descriptions and the status table no longer name roles.
- The team table moved from `.agents/README.md` to `.agents/roles.md`. Update messages now say "for these tools and roles".

## 0.3.0 (23/11/2026)

- **Project tools per role.** New `.skills/tools.md` lists the extra tools each role may use, such as a project MCP server's (`mcp__storybook__docs-list`, or `mcp__storybook__*` for a whole server). `install.sh` adds them to each Claude Code agent's `tools:` line and records the merged file, so a table change isn't treated as a local edit. Roles never get `Agent`, and only the Developer gets edit tools.
- **Allowlists for every role.** The Designer and Tester now use `tools:` instead of `disallowedTools:`, so no role inherits an outside system's write tools (such as Jira) by accident. Give them design or browser MCP tools through `.skills/tools.md`.
- **`/shield-init`** reads the project's MCP servers and asks which roles may use which tools, suggesting read-only ones and never offering write tools to roles.
- **Project servers.** A new rule in `handoffs.md`: a role that needs a project server (such as Storybook) starts it in the background, checks it serves this checkout, stops it before reporting, and reports anything that needed it as not run if it won't start.
- Skill routing counts project MCP tools as skills, and the Tester names the exact story or page and its URL in manual checks.

## 0.2.0 (23/11/2026)

- **Codex and Cursor adapters.** Shield agents in `.codex/agents/` and `.cursor/agents/`, a mechanics file for each tool, and tool-neutral commands in `.agents/skills/` (Codex and Cursor) matching `.claude/skills/`. Codex runs spawn every role with a fresh context. Cursor's own agents take precedence over the Claude Code copies it also loads.
- **Model table.** `.agents/models.md` sets each role's model and effort for Claude Code, Codex and Cursor. The Dispatcher passes them on every dispatch and records the configured and actual model.
- **Tickets.** Local tickets in `.tickets/` (the order of Ready is the priority) or Jira, through the Atlassian MCP server or `acli`. `/shield <ticket ID>`, `/shield next`, and a new `/shield-ticket` command to show, draft, refine, prioritise and close tickets. Jira writes need the user's yes each time, or can be turned off.
- **Product roles.** Optional Product Owner and Product Manager, each `none`, `human` or `agent`. The Product Owner agent drafts tickets, answers product questions and accepts finished work; the Product Manager agent breaks larger ideas into a brief and ordered tickets. Human roles get labelled questions and notes in the summary.
- **Settings.** New `.memory/workflow.md` (ticket source and product roles) and `.memory/product.md` (product context). `/shield-init` now sets these up.
- **Installer.** `--tools` chooses which adapters to install, remembered in the manifest. Defaults to all three.

## 0.1.0 (16/11/2026)

First release.

- Five roles (Architect, Designer, Developer, Reviewer, Tester) and the Dispatcher procedure, written to work in any tool.
- Handoff contract: gitignored run folder, report format, status words, findings and a two-round fix loop.
- One routine approval stop, after the plan. Changes are left uncommitted on a branch.
- Shared engineering principles, skill routing, and project memory templates.
- Claude Code adapter: `shield-*` subagents and the `/shield`, `/shield-plan`, `/shield-review` and `/shield-init` skills.
- `install.sh` with install, `--update`, `--uninstall`, `--dry-run` and `--force`, tracking installed files by checksum so local edits are preserved.
