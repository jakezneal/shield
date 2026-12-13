# shield

**shield** is a team of AI roles you assemble for each project. Pick the roles you need and add more later. Each has a clear job and hands you something you can check, and nothing important happens without your approval.

Roles come in groups: engineering roles plan, build, review and test code; design roles shape a change's structure, journeys and interface before it's built; venture roles research a business idea, check the evidence and tell you whether it's worth pursuing; career roles search job sites for you and rank what they find against what you want; marketing roles audit your website against a marketing brief and list the changes that would make your services more marketable; sales roles find companies that fit your ideal client, research them before a call, draft outreach for you to send, scope work from your call notes, draft proposals for you to check, and audit a client's website or backlog against its brief. More groups are on the way.

You install shield into new or existing projects, and your main assistant session coordinates the roles as the **Dispatcher**. Every role is optional: leave out the Developer to build changes yourself, or the Reviewer or Tester to do without that check.

Each role is one Markdown file per tool, and each command is one `SKILL.md`. Shield ships adapters for **Claude Code**, **Codex** and **Cursor**: the same agents and commands in each, with the model for every role set in one table. Claude Code comes first; the other tools are generated from the same source.

## How a run works

```
/shield add CSV export to the reports page     (or /shield T-4, /shield ABC-123, /shield next)
  |
  |  Architect   investigates the code, asks you blocking questions, writes a plan
  |  >> you approve the plan                                <- the only routine stop
  |  Information Architect  briefs structure and navigation (when needed)
  |  UX Designer briefs journeys and flows (when needed)
  |  SEO and Analytics Analyst briefs search and measurement (when needed)
  |  Designer    writes a design brief (UI work only)
  |  Developer   builds it on a branch, test-first
  |  Writer      writes documents (when no Developer is installed)
  |  Reviewer    checks it against the plan, then for quality  --+
  |  Editor      checks documents (when no Reviewer is installed) --+
  |  Tester      verifies it with fresh test runs               --+-> fixes, at most 2 rounds
  |  Product Owner accepts it against the ticket (agent only) --+
  v
summary: what changed, evidence, open issues, suggested commit message
```

- Every role runs in its own fresh context. The Developer never reviews or tests its own work.
- The diagram shows every role. With fewer roles installed, the run skips the missing steps, and says so at plan approval and in the summary.
- The Writer and Editor stand in for the Developer and Reviewer in repositories of documents only. With both kinds installed, the engineering roles handle every plan.
- Changes are left **uncommitted** on a branch for you to review and commit. Shield never commits, pushes or opens pull requests.
- Plans, reports and long command output (in `logs/`) are saved to `.shield/runs/<date>-<slug>/` (gitignored), so you can see exactly what each role did.
- Durable knowledge (working commands, decisions, pitfalls) builds up in `.memory/`, which is committed and shared with your team.

## Commands

Type these as shown in Claude Code and Cursor. In Codex, use `$` instead of `/` (for example `$shield next`).

| Command | What it does |
|---|---|
| `/shield <request>` | Full run on a request |
| `/shield <ticket ID>`, `/shield next` | Full run on a ticket, or on the top Ready ticket |
| `/shield continue <run folder>` | Pick up a stopped, paused or plan-only run |
| `/shield-plan <request or ticket ID>` | Plan only |
| `/shield-review [what the changes do]` | Review and test your own uncommitted changes |
| `/shield-ticket [idea, refine <ID>, prioritise, done <ID>]` | Show the board, or draft, refine, reorder or close tickets |
| `/shield-init` | Choose tickets and product roles, and draft `.memory/` from the codebase |
| `/shield-idea [new <name>, <question>, review, verdict, plan]` | Start a business idea, ask research questions, check the evidence, get a verdict or business plan |
| `/shield-jobs [setup, search, match]` | Set up a job profile, search job sites for new adverts and rank them against it |
| `/shield-market [setup, audit <url>]` | Write a marketing brief, and audit your website for changes that make your services more marketable |
| `/shield-sales [setup, find, research <company>, email <company>, scope <company>, propose <company>, brief <company>, audit <company> [backlog], pipeline, forget <name>]` | Set up a sales profile, find companies that fit, research one before a call, draft outreach for you to send, scope work from your call notes, draft proposals for you to check, and audit a client's website or backlog against its brief |

In other tools, ask the assistant to "use shield to …". It finds `.agents/dispatcher.md` through `AGENTS.md`.

## Business ideas

Install the venture roles once in a folder for your own work (it can hold the career roles too: `--roles venture,career`). Each idea gets a folder of its own in its `ideas/` folder:

```bash
npx @jakezneal/shield@latest --project ~/hq --roles venture
```

Then, from Claude Code in that folder:

1. `/shield-idea new pet-care` asks for the idea in a sentence and your limits (money, hours, skills, target income and timeline, what's ruled out, risk tolerance, solo or partners, exit or lifestyle), and saves a brief you approve to `ideas/pet-care/.memory/brief.md`.
2. `/shield-idea <question>` sends one question to the Market Researcher, which writes a memo with a source and date for every claim, plus CSV tables where they help, to `ideas/pet-care/research/`. Answers stay unreviewed while you soundboard.
3. `/shield-idea review` has the Evidence Reviewer re-read the sources and mark each claim supported, weak or unsupported, with a follow-up question for the doubtful ones. It also runs by itself before a verdict.
4. `/shield-idea verdict` has the Venture Planner judge the idea against your brief from reviewed claims only: continue, change course or stop, with the cheapest next test.
5. `/shield-idea plan`, once you decide to go ahead, writes the business plan that seeds the business's own folder.

The roles only read the web: they never sign up, buy anything or contact anyone, and nothing important happens without your approval. A folder with only venture roles skips the software setup (no ticket source, test commands or branches).

## Job search

Install the career roles once in a folder for your own work, alongside the venture roles if you like. Job search lives in its `jobs/` folder:

```bash
npx @jakezneal/shield@latest --project ~/hq --roles career
```

Then, from Claude Code in that folder:

1. `/shield-jobs setup` asks what you do (skills, level, a CV summary), what you want (contract or permanent, lowest rate, IR35, location, remote working, start date, length), your deal-breakers, your searches and which sources to use, and saves a profile you approve to `jobs/.memory/profile.md`. The roles know nothing about you beyond it.
2. `/shield-jobs search` has the Job Scout run each search on each source and save every advert it hasn't seen before to `jobs/adverts/`. It skips repeats by ID, and likely reposts (the same title, company and location within 60 days). The Job Matcher then marks each new advert strong, possible or no against your profile, quoting the advert for every reason and listing what it leaves unsaid as questions for the recruiter, and you get a ranked shortlist in `jobs/shortlists/`.
3. `/shield-jobs match` matches any adverts no shortlist covers yet.

Sources:

- **Reed** and **Adzuna**, by API. Each needs a free key ([Reed](https://www.reed.co.uk/developers/jobseeker), [Adzuna](https://developer.adzuna.com)), as `REED_API_KEY`, `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` in a `.env` file in the folder shield is installed in, or in your environment, which wins. Keep `.env` out of git. The roles are told never to read it. Adzuna collects adverts from many UK boards. Shield's jobs script (`.agents/scripts/shield-jobs.mjs`, Node built-ins only) calls the APIs and saves the adverts, so the roles never see a key.
- **LinkedIn**, in your own browser. LinkedIn has no job search API and shield never scrapes it: in Claude Code with Claude in Chrome, and only if you agree during setup, the Job Scout reads search results in your signed-in browser, at most 25 adverts a search. LinkedIn may still limit an account that browses a lot.
- Any other site, with steps you write into the profile.

Nothing is applied for: no role applies, saves a job, messages a recruiter or changes an account.

## Marketing

Install the marketing role in your website's repository alongside the engineering roles, so audits read the site's code and each change can go straight to `/shield`. Or install it in a folder of its own with the design roles that audit too:

```bash
npx @jakezneal/shield@latest --project ~/studio --roles information-architect,ux-designer,marketing
```

Marketing lives in a `marketing/` folder in the folder shield is installed in. From Claude Code:

1. `/shield-market setup` asks about the business (its offer and prices, ideal clients and their problem, positioning, voice and proof, goals, budget, competitors, and the site's address, code and analytics), and saves a brief you approve to `marketing/.memory/brief.md`.
2. `/shield-market audit [url]` audits the site at the address given, or the brief's. The Information Architect audits its structure and navigation, the UX Designer the journeys from first page to enquiry, and the Marketing Strategist positioning, messaging, calls to action, proof, search basics and up to three competitors. Each reads at most 15 pages. Their reports land in `marketing/audits/`, and the Strategist's ends with one prioritised list of changes, each with its impact, effort and a request to pass to `/shield` or `/shield-ticket` in the site's project.

The roles read public pages with the web tools, which see text only: no layout, images, local dev servers or password-protected previews. For those, in Claude Code with Claude in Chrome, you can give the auditing roles the browser's reading tools in `.skills/tools.md` (`.skills/registry.md` lists them). Once the site has data, give the Strategist your analytics or search console server's read tools the same way.

Nothing is published, sent or bought: no role contacts anyone, signs up, submits a form, spends money or changes an account, and in a browser they only read. Reports never copy the names or contact details of the people in your testimonials or case studies.

## Sales

Install the sales roles into a private repository for your studio that you and any partners clone, never your website's repository, which may be public:

```bash
npx @jakezneal/shield@latest --project ~/studio --roles sales
```

Or `--add-roles sales` where shield is already installed. Add `--roles sales,product` (or `--add-roles product-manager`) to audit clients' backlogs too.

Sales lives in a `clients/` folder in the folder shield is installed in, committed so partners share it: a sales profile, a pipeline with one row per company, and a folder per company from its first lead. From Claude Code:

1. `/shield-sales setup` asks about your offer, proof, ideal clients, who isn't a fit, your searches, each sender's voice with a sample email, follow-up timing and an opt-out line, and saves a profile you approve to `clients/.memory/profile.md`. If you have a marketing brief, it offers to copy the matching lines.
2. `/shield-sales find` has the Lead Researcher run your searches and check each company's own site, at most 10 companies and 30 pages a search, skipping any already in the pipeline. You pick which to add.
3. `/shield-sales research <company>` has the Lead Researcher write a one-page company brief before a call: what they do, dated signals, fit, roles to approach, and questions for the call, with a source for every claim, from at most 15 pages.
4. `/shield-sales email <company> [to <name>]` has the Outreach Writer draft a first email of at most 120 words and follow-ups of at most 80, in the sender's voice, from the brief and your profile only. Tell shield when you send one, and it updates the pipeline.
5. `/shield-sales scope <company>` takes notes from a call, pasted or given as a text file such as a transcript, or asks you discovery questions when there are none, and saves them unchanged in the company's `discovery/`. The Solutions Consultant gives 2 to 4 options from your services, risks and effort ranges in person-days, with a recommendation and questions for the client, and prices nothing.
6. `/shield-sales propose <company>` has you pick up to 3 options as tiers, and fill in any rates, terms or case studies missing from your profile. The Proposal Writer prices them from a matching package price in your offer, or otherwise from your day rates, and never below your minimum engagement. The report with its workings is saved in `proposals/<nnn>.md`, and the client-facing text alone in `<nnn>-proposal.md` and `<nnn>-sow.md`, for you to check and send. Tell shield when you send it, and it updates the pipeline.
7. `/shield-sales audit <company> [url]` audits a client's website against a client brief, `clients/<company>/.memory/brief.md`, which `/shield-sales brief <company>` drafts from the company's research and scope for you to approve. The installed auditing roles run in turn: the Information Architect, UX Designer and Marketing Strategist if installed, then the Technical Auditor. Each report keeps what is for the client apart from notes for you, such as the service each finding points to, and shield copies only the client parts, unchanged, into `audits/<nnn>-client.md` for you to check and send.
8. `/shield-sales audit <company> backlog` has the Product Manager audit a client's backlog against the same brief, once you confirm the client agreed: unclear or missing acceptance criteria, oversized items, duplicates, dependency risks and fit to the client's goals, with a proposed order and suggested acceptance criteria for at most 5 high-priority items. It reads the client's Jira live, read-only, or an export or pasted text, and saves only `audits/<nnn>-backlog.md` and the client copy, `audits/<nnn>-client.md`.
9. `/shield-sales pipeline` shows what is due, and records replies, calls, wins and losses when you report them.

Roles research companies, never people. Shield keeps only the contacts you give it: work name, job title, work email, where you found them and the date, in each company's `.memory/contacts.md`. Only a contact's name reaches a draft. `/shield-sales forget <name>` removes a person; git history keeps earlier copies until you rewrite it.

Discovery notes are kept as you give them, and may name people. Before saving them, shield lists any email addresses or phone numbers it sees, so you can remove them first. Scopes and proposals refer to people by job title, and `forget` shows you the matches, then removes the name from every company's notes, whether or not the person was a contact. The statement of work is a draft, not legal advice.

Every draft names the sender and the business and ends with your opt-out line. In the UK, PECR lets you email limited companies with an opt-out, but sole traders and partnerships need consent first, so the drafts flag companies that look like either. This is not legal advice.

Nothing is sent: no role sends, schedules or queues email, sends a proposal, adds tracking or contacts anyone. You send every email and proposal yourself.

The Technical Auditor checks the site as a visitor would, through shield's site-check script: security headers, cookies, certificate expiry, what the site is built with and the scripts it loads, on at most 15 pages of one site, one plain request at a time, and speed, accessibility and search scores from Google's PageSpeed Insights. It never scans ports, probes for admin pages or weaknesses, guesses addresses, signs in or submits a form. Where the client agrees, it reads their code, read-only, in a folder outside this repository that you name; it never runs it, and reports a committed secret by file and line, never its value. PageSpeed Insights often refuses requests without a key: put a free `PAGESPEED_API_KEY` in `.env` in the folder shield is installed in (make git ignore `.env` first); the role never reads it.

The client's Jira or Trello stays the record: shield keeps no copy of a backlog. For Jira, the client invites your Atlassian account to their site, and the brief holds the site's address and the JQL query the client agreed to; the site is never used as this project's own Jira. In Claude Code, before reading live, `audit` checks that the Product Manager's row in `.skills/tools.md` gives exactly three Atlassian read tools (`getAccessibleAtlassianResources`, `searchJiraIssuesUsingJql` and `getJiraIssue`) and nothing wider (no whole server, tool that writes or shell), and proposes that row if not, or stops. It also checks the installed agent: no shell and no whole server in its tools, and no `.shield-new` copy waiting to be merged beside it, or it asks you to merge and stops. Together these keep the role from writing to the client's Jira in Claude Code; in Codex and Cursor only its instructions forbid it. Reading Jira live needs the Atlassian MCP server, and Jira Cloud. Otherwise, export the backlog as CSV, TSV, JSON (a Trello board export works), Markdown or text and keep the file outside this repository: shield's backlog script (`.agents/scripts/shield-backlog.mjs`, Node built-ins only) prints only its open items' backlog fields, at most 100 items and about 25 KB so they can be passed to the role whole, leaving out people's columns and masking email addresses and mentions. Masking every `@name` also hides decorators, CSS at-rules and package names such as `@angular/core`, which the role then sees as `[person]`. For a bigger backlog, export a filtered view (one epic, or the top of the backlog). Pasted text of up to 25,000 characters works too. Neither the export nor the paste is saved. Reports refer to people by role.

A 0.22.0 sales install records its role ids, so it adds the Solutions Consultant and Proposal Writer with `--add-roles sales`, and a 0.23.0 sales install adds the Technical Auditor the same way.

## Ways of working

Run `/shield-init` to choose, or edit `.memory/workflow.md`.

| Situation | Settings | How you work |
|---|---|---|
| No tickets, no product roles | Defaults | `/shield <request>`; you answer every question |
| Tickets written ahead of time | `Source: local` | Write tickets in `.tickets/` (or `/shield-ticket <idea>`), order the Ready list, then `/shield next` |
| A team using Jira | `Source: jira` | `/shield ABC-123` or `/shield next` (from your ready query). Shield reads Jira through the Atlassian MCP server or `acli`, and only writes after showing you the change and getting your yes |
| A team with a Product Owner or Product Manager | `human` | Product questions are labelled for them, and the summary includes an acceptance checklist for the PO and an update for the PM |
| Working alone, wanting both | `agent` | `/shield-ticket <idea>`: the Product Manager shapes it into a brief and ordered tickets, the Product Owner refines them, answers product questions during runs, and accepts the finished work |

The Product Owner and Product Manager can each be `none`, `human` or `agent`, independently. Plan approval always stays with you.

## Install

Run the installer from npm, with no clone of shield, from inside your project:

```bash
npx @jakezneal/shield@latest --here --roles engineering
```

Or against a project elsewhere:

```bash
npx @jakezneal/shield@latest --project /path/to/your/project --roles engineering
```

`pnpm dlx @jakezneal/shield@latest` works the same way. Keep `@latest`: npx can reuse an older copy it has cached, which would install or update to that older version.

Preview any command first with `--dry-run`. Then commit the new files and start a new session in your tool. Run `/shield-init` to choose tickets and how roles are used, and to fill in `.memory/`.

### Choosing roles

Pick the roles to install with `--roles`, a comma-separated list of role names, groups or `all`:

```bash
npx @jakezneal/shield@latest --here --roles engineering
npx @jakezneal/shield@latest --here --roles architect,developer,reviewer,tester,product-owner
npx @jakezneal/shield@latest --here --roles architect,reviewer,tester   # you write the code; shield plans and checks it
```

To add roles to a project that already has shield, without restating the ones it has, use `--add-roles`:

```bash
npx @jakezneal/shield@latest --here --add-roles product-owner
```

It keeps the installed roles, accepts the same names, groups and `all` as `--roles`, and checks requirements against the combined set. It runs an update, so every file also moves to the installer's version. It can't be combined with `--roles` or `--uninstall`.

| Group | Roles |
|---|---|
| `engineering` | `architect`, `developer`, `reviewer`, `tester` |
| `design` | `designer`, `information-architect`, `ux-designer` (the Designer needs the Architect) |
| `product` | `product-owner`, `product-manager` |
| `venture` | `market-researcher`, `evidence-reviewer` (needs the researcher), `venture-planner` (needs the reviewer) |
| `career` | `job-scout`, `job-matcher` (needs the scout) |
| `marketing` | `marketing-strategist`, `seo-and-analytics-analyst` |
| `sales` | `lead-researcher`, `outreach-writer` (needs the researcher), `solutions-consultant` (needs the researcher), `proposal-writer` (needs the consultant), `technical-auditor` (needs the researcher) |
| `content` | `writer` (builds when no Developer is installed), `editor` (checks when no Reviewer is installed) |

- The roles that exist are defined in shield's `catalogue.ts`, which the installer reads. A project's `.agents/roles.md` lists the roles installed in it. `all` means every role.
- Every role is optional, and any set is accepted if each role's requirements are met. A role that needs another (the Designer needs the Architect) is refused with an explanation and nothing is changed.
- Without `--roles`, a fresh install asks you to choose. Without a terminal (CI, or a pipe) it stops and asks you to pass `--roles`; nothing is created. Updates never ask.
- Everything installed describes only the chosen roles: agent files (each holds its role's full instructions), `roles.md`, the model and tools tables, `workflow.md`, and the Dispatcher's procedure. Without any design role, the Architect puts design decisions in the plan and the Dispatcher skips the Design phase. With the Information Architect or UX Designer, the Architect marks which design disciplines (structure, journeys, interface) a plan needs, and the Dispatcher briefs only those, in that order. Without the Architect, the Information Architect and UX Designer only audit websites with the Marketing Strategist. Without a Product Owner there are no product-question answers or acceptance phase; without a Product Manager there is no breakdown or prioritising. Ticket drafting then falls to the Architect, and you reorder tickets yourself.
- Procedures and commands install only with the roles that use them: `/shield-idea` and `.agents/ideas.md` with the Market Researcher, `/shield-jobs`, `.agents/jobs.md` and `job-sources.md` with the Job Scout, `/shield-market` and `.agents/marketing.md` with the Marketing Strategist, and `/shield-sales` and `.agents/sales.md` with the Lead Researcher. `/shield` installs with the Architect, Reviewer, Tester or Editor, `/shield-plan` with the Architect and `/shield-review` with the Reviewer, Tester or Editor. `/shield-init`, `/shield-ticket`, the ticket files and the report hook install with any roles.
- Without the Architect, there is no `/shield-plan`. With the Reviewer, Tester or Editor but not the Architect, `/shield` explains that no planning role is installed and stops, unless it is continuing a run. Without the Developer or Writer, the run pauses after plan approval for you to build the change; shield then checks it, and findings come to you to fix. Without the Reviewer, Editor or Tester, that phase is skipped, and the plan approval and summary say so; without a Tester the outcome is at most `Done with known issues`, unless the Writer built it and the Editor ran every Verification command. Without any of them, there is no `/shield-review`.

By default shield installs adapters for all three tools. To install only some:

```bash
npx @jakezneal/shield@latest --here --tools claude,cursor
```

Updates remember the choice; pass `--tools` again with `--update` to change it. Roles work the same way: updates keep the roles you chose, `--add-roles <list>` adds to them and `--update --roles <list>` replaces them.

### What it adds to a project

```
AGENTS.md          shield section between markers (your content is left alone)
CLAUDE.md          "@AGENTS.md" import between markers, unless it already imports AGENTS.md (Claude Code only)
.gitignore         ".shield/" between markers
.agents/           roles.md, Dispatcher procedure, handoffs, tickets, model table, templates, manifest
.agents/skills/    shield commands for Codex and Cursor (one SKILL.md each)
.skills/           shared principles, skill routing, local.md for project-specific skills, tools.md for each role's project tools
.memory/           project, product, workflow, commands (created if missing, never overwritten), and records/ for decisions, pitfalls and other facts
.claude/           Claude Code agents (shield-*, one file per role you chose), commands (one SKILL.md each) and the report hook
.codex/            Codex agents (shield-*.toml)
.cursor/           Cursor agents (shield-*)
```

`.tickets/` is created by `/shield-init` only if you choose local tickets.

With every role, that is 36 files for Claude Code alone and 55 for all three tools, 24 and 43 of them tracked in the manifest.

In Claude Code, a hook in each agent's frontmatter runs `.claude/hooks/shield-save-report.mjs`, which saves the role's report to `.shield/inbox/` so that the Dispatcher can move it into the run folder instead of retyping it. It needs `node` on your PATH and a trusted workspace; otherwise the Dispatcher writes the report itself. To turn it off, delete the `hooks:` line from an agent in `.claude/agents/`, or set `disableAllHooks` in your Claude Code settings, which turns off every hook.

To change how a role works, edit its agent file (`.claude/agents/shield-<role>.md`, `.codex/agents/shield-<role>.toml` or `.cursor/agents/shield-<role>.md`), once in each tool you use. Updates keep your edits and write shield's new version beside them.

### Update

```bash
npx @jakezneal/shield@latest --project /path/to/your/project --update
```

Files you haven't edited are updated. Files you have edited are kept, and the new version is written beside them as `<file>.shield-new` for you to merge. `.memory/`, `.skills/local.md`, `.skills/tools.md` and `.tickets/` are never touched. Adding roles with `--add-roles` or changing them with `--roles` adds the new roles' files, procedures and commands, and removes those that only dropped roles used unless you've edited them; shield then tells you which rows to add to or remove from `.skills/tools.md`, and warns if `.memory/workflow.md` still sets a dropped product role to `human` or `agent` (shield treats it as `none`). Each Claude Code agent gets the extra tools `.skills/tools.md` lists for its role. Updating from 0.5.0 removes the old `.agents/<role>.md` and mechanics files unless you've edited them; an edited one is kept with a notice saying where its content now belongs (the role's agent file). Add `--force` to replace edited files instead; your versions are backed up under `.shield/backups/`.

Projects from 0.28.0 or earlier keep their `.memory/decisions.md` and `.memory/pitfalls.md`, and the Dispatcher offers to move their entries into records.

### Uninstall

```bash
npx @jakezneal/shield@latest --project /path/to/your/project --uninstall
```

Removes shield's files and marked sections. Keeps `.memory/`, `.skills/local.md`, `.skills/tools.md`, `.tickets/`, files you've edited, and `.shield/` run history.

### From a clone

To run shield from its source instead, as when working on it, clone this repository and install its packages:

```bash
git clone https://github.com/jakezneal/shield ~/Code/shield
cd ~/Code/shield && pnpm install
```

In a clone, the installer is TypeScript run directly by Node (22.18 or later, no build step), so `pnpm install` only fetches its packages (`zod` to run it, the rest to develop shield). Run it again after a pull that changes `pnpm-lock.yaml`. `install.sh` takes the same options as the npm package:

```bash
~/Code/shield/install.sh --project /path/to/your/project
~/Code/shield/install.sh --here
```

### Requirements

- macOS or Linux with Node.js 22.18 or later, for the installer. Installed projects don't need Node, though the Claude Code report hook uses it when it is there. Windows should work through WSL or Git Bash, but is untested.
- Only to work on shield or run it from a clone: pnpm, and a POSIX shell for `install.sh`, a small wrapper.
- Claude Code, Codex or Cursor, recent enough to support subagents and skills. Codex only loads `.codex/` in projects you trust.
- For Jira: the Atlassian MCP server or the Atlassian CLI (`acli`), signed in. Your Atlassian admin may need to allow the MCP server.

## Models

Every role's model, in every tool, is set in one table: `.agents/models.md` in your project. The Dispatcher passes the table's model and effort on each dispatch, and the agent files carry the same values as a fallback.

| Role | Claude Code | Codex | Cursor |
|---|---|---|---|
| Architect, Reviewer, Evidence Reviewer, Editor | `opus`, high effort | `gpt-6.2-astra`, high | `claude-opus-5-5[effort=high]` |
| Product Manager, Venture Planner, Marketing Strategist, Outreach Writer, Solutions Consultant, Proposal Writer, Technical Auditor | `opus` | `gpt-6.2-astra`, medium | `claude-opus-5-5` |
| Designer, Information Architect, UX Designer, Developer, Tester, Product Owner, Market Researcher, Job Scout, Job Matcher, Lead Researcher, Writer | `sonnet` | `gpt-6.2-sol`, medium | `claude-sonnet-5-5` |

**Scenarios** change some roles' models for one run. The Architect names a scenario in each plan, with a reason, and you can choose another when you approve it:

| Scenario | Use when | Developer level | What changes |
|---|---|---|---|
| `copy` | Only text, configuration or documentation changes | junior | Developer on `haiku` |
| `standard` | A typical change inside one module or feature | mid-level | Nothing |
| `cross-cutting` | The change crosses modules, services or shared interfaces | senior | Developer on `opus` |
| `high-risk` | Authentication, payments, security or data that could be lost | senior | Developer on `opus` at high effort, Reviewer on `opus` at max effort, Tester on `opus` |

The Developer works at the scenario's level: a junior follows the steps exactly, a senior has more room. If a task proves bigger or riskier than planned, the Developer stops and asks to escalate to a heavier scenario, and you decide (at most once a run). Areas listed under "High-risk areas" in `.memory/project.md` always get `high-risk`.

The Architect and Reviewer never run below `opus` at high effort, and the Tester never below `sonnet`. Codex and Cursor get matching changes where shield knows an equivalent; the full tables are in `.agents/models.md`, where you can change them.

Model names change often. Check what your account can use (`/model` in Claude Code or Codex, `agent models` in Cursor's CLI) and edit the table.

## Tools and permissions

| Role | Claude Code | Cursor | Codex |
|---|---|---|---|
| Architect, Reviewer, Product Owner | Read-only tools, plus shell | `readonly: true` | By instruction only |
| Product Manager | Read-only tools and the web, plus any Jira read tools `.skills/tools.md` gives it | `readonly: true` | By instruction only |
| Designer | Everything except editing files, so design tools such as Figma are available | `readonly: true` | By instruction only |
| Information Architect, UX Designer | Read-only tools and the web, plus any design or browser reading tools `.skills/tools.md` gives them | `readonly: true` | By instruction only |
| Marketing Strategist | Read-only tools and the web, plus any browser or analytics reading tools `.skills/tools.md` gives it | `readonly: true` | By instruction only |
| Lead Researcher | Read-only tools and the web | `readonly: true` | By instruction only |
| Outreach Writer | Read-only tools | `readonly: true` | By instruction only |
| Solutions Consultant, Proposal Writer | Read-only tools | `readonly: true` | By instruction only |
| Technical Auditor | Read-only tools and the web, plus shell to run shield's site-check script | Full (it must run the script) | By instruction only |
| Developer | Read, edit, shell, web | Full | Full |
| Writer | Read, edit, shell for read-only checks; no web | Full | By instruction only |
| Editor | Read-only tools and the web, plus shell for local read-only checks | `readonly: true` | By instruction only |
| Tester | Everything except editing files, so browser and test tools are available | Full (it must run tests) | By instruction only |

The Information Architect and UX Designer review design files such as Figma frames, and only read them. In Claude Code, give them a design server's read tools by exact name in `.skills/tools.md` (`.skills/registry.md` lists Figma's). Codex agents inherit your session's sandbox, so it can't make a role read-only. In every tool, roles that need a shell could still change a file through it; only their instructions forbid it.

## Using the role catalogue in code

Other tools can list shield's roles and groups, for example to offer them in a picker and pass the chosen ids to `--roles`:

```ts
import { groups, roles } from '@jakezneal/shield/catalogue';

for (const group of groups)
    console.log(group.name, group.roles.map((role) => role.id).join(' '));
```

- `roles` is every role, as a `ShieldRole`: its `id` (what `--roles` and `--add-roles` take), `name`, `description`, `group` (its group's id) and `requires` (the ids of the roles it must be installed with, or the installer refuses it).
- `groups` is every group, as a `ShieldGroup`: its `id`, `name` and `roles`, the same `ShieldRole` objects as in `roles`.
- Both are frozen and in display order.
- The package is ESM only. In TypeScript, use `moduleResolution` `nodenext`, `node16` or `bundler`.
- No other path in the package can be imported, apart from `@jakezneal/shield/package.json`.

## Repository layout

| Path | Purpose |
|---|---|
| `.agents/`, `.skills/`, `.memory/`, `.claude/` | What gets installed, apart from `.claude/shield-mechanics.md`. Each role's source is `.claude/agents/<group>/shield-<role>.md`, and each command's is `.claude/skills/<name>/SKILL.md`. The installer generates the Codex and Cursor agents and the shared `.agents/skills/` from them, and the role, model and tools tables from `catalogue.ts`. `.memory/`, `.skills/local.md` and `.skills/tools.md` are blank templates |
| `.codex/shield-mechanics.md`, `.cursor/shield-mechanics.md`, `.claude/shield-mechanics.md` | The steps for each tool, written into every installed command as its `## In <Tool>` section |
| `templates/` | Sections added to a project's `AGENTS.md`, `CLAUDE.md` and `.gitignore` |
| `catalogue.ts` | The role catalogue: every role's group, requirements, description, models and Cursor read-only flag, and the model scenarios, as plain data checked with Zod |
| `scripts/` | `pnpm catalogue` refreshes the tables in shield's own `.agents/roles.md`, `.agents/models.md` and `.skills/tools.md` from the catalogue. `pnpm meter` reports a run's token use from Claude Code transcripts, with past runs in `scripts/token-baseline.md` (development only) |
| `install.sh` | The installer's entry point in a clone: a POSIX sh wrapper that runs `src/main.js` with Node |
| `src/`, `package.json`, `pnpm-lock.yaml`, `tsconfig.json` | The installer, in TypeScript with Zod, run by Node with no build step in a clone. `package.json` is also the `@jakezneal/shield` npm package |
| `src/cli.ts` | The npm package's `shield` bin, run only once compiled |
| `src/public-catalogue.ts` | `@jakezneal/shield/catalogue`: the roles and groups for other tools, a public interface |
| `tsconfig.build.json` | Compiles `catalogue.ts` and `src/` into `dist/` for the npm package, with type declarations (`pnpm build`, run by `pnpm pack`) |
| `dist/` | The compiled installer, built by `pnpm pack` and never committed |
| `.prettierrc.json`, `.prettierignore`, `.oxlintrc.json` | Formatting and lint settings (development only) |
| `tests/e2e/` | Installer and structure tests, a folder per behaviour, run through the `install.sh` command line (`node --test`). `tests/e2e/package/` packs the npm package and checks that it installs exactly as `install.sh` does |
| `tests/unit/` | Unit tests for the installer's modules (`node --test`) |
| `tests/parity.sh` | Compares two versions of the installer over a matrix of installs, updates and refusals (development only) |
| `VERSION`, `CHANGELOG.md` | Release version and history, both written by the Version Packages pull request |
| `.changeset/` | The Changesets config and pending changesets, one per change, which become the next release's changelog entries |
| `.github/workflows/` | `ci.yml` runs the checks on every pull request and push to `main`; `release.yml` opens the Version Packages pull request and publishes to npm with provenance when it is merged |
| `.node-version` | The Node.js version CI and releases use |
| `LICENSE` | The MIT licence |

## Testing

```bash
pnpm install --frozen-lockfile
pnpm test
```

`pnpm test` checks the formatting (`pnpm format` fixes it), lints, type-checks, runs the unit tests and then the end-to-end tests, which include packing the npm package, comparing it with `install.sh`, and importing and type-checking its catalogue from a consumer. Also run those with the installer under `dash`:

```bash
pnpm test:e2e:dash
```

To run one file or folder alone:

```bash
node --test tests/e2e/install/fresh.test.ts
node --test "tests/e2e/roles/**/*.test.ts"
```

After changing `catalogue.ts`, run `pnpm catalogue`.

## Licence

MIT. See [LICENSE](LICENSE).
