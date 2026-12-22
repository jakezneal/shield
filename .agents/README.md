# shield

A team of AI roles assembled for this project, coordinated by your main assistant session as the Dispatcher. Each has a clear job and hands you something you can check, and nothing important happens without your approval. The roles it uses are listed in `.agents/roles.md`.

## Using it

| What | Claude Code and Cursor | Codex |
|---|---|---|
<!-- role: architect -->
| Full run on a request | `/shield <request>` | `$shield <request>` |
<!-- role: tickets -->
| Full run on a ticket | `/shield <ticket ID>` or `/shield next` | `$shield <ticket ID>` or `$shield next` |
<!-- /role -->
| Continue a stopped or plan-only run | `/shield continue <run folder>` | `$shield continue <run folder>` |
<!-- role: tickets -->
| Plan only | `/shield-plan <request or ticket ID>` | `$shield-plan ...` |
<!-- /role -->
<!-- role: !tickets -->
| Plan only | `/shield-plan <request>` | `$shield-plan ...` |
<!-- /role -->
<!-- /role -->
<!-- role: reviewer|tester|editor -->
| Check your own uncommitted changes | `/shield-review [what they do]` | `$shield-review ...` |
<!-- /role -->
<!-- role: market-researcher -->
| Start a business idea, ask research questions, check the evidence, get a verdict or business plan | `/shield-idea [new <name>, <question>, review, verdict, plan]` | `$shield-idea ...` |
<!-- /role -->
<!-- role: job-scout -->
| Set up a job profile, search job sites for new adverts and rank them against it | `/shield-jobs [setup, search, match]` | `$shield-jobs ...` |
<!-- /role -->
<!-- role: marketing-strategist -->
| Write a marketing brief, and audit your website for changes that make your services more marketable | `/shield-market [setup, audit <url>]` | `$shield-market ...` |
<!-- /role -->
<!-- role: lead-researcher !solutions-consultant -->
| Set up a sales profile, find companies that fit, research one before a call, and draft outreach for you to send | `/shield-sales [setup, find, research <company>, email <company>, pipeline, forget <name>]` | `$shield-sales ...` |
<!-- /role -->
<!-- role: solutions-consultant !technical-auditor -->
| Set up a sales profile, find companies that fit, research one before a call, draft outreach for you to send, scope work from your call notes and draft proposals for you to check | `/shield-sales [setup, find, research <company>, email <company>, scope <company>, propose <company>, pipeline, forget <name>]` | `$shield-sales ...` |
<!-- /role -->
<!-- role: solutions-consultant technical-auditor -->
| Set up a sales profile, find companies that fit, research one before a call, draft outreach for you to send, scope work from your call notes, draft proposals for you to check, and audit a client's website against its brief | `/shield-sales [setup, find, research <company>, email <company>, scope <company>, propose <company>, brief <company>, audit <company>, pipeline, forget <name>]` | `$shield-sales ...` |
<!-- /role -->
<!-- role: social-strategist !social-writer -->
| Set up social settings and a voice file per account, plan content and fill the schedule, and record what you posted | `/shield-social [setup, plan [weeks], posted <row> <url>]` | `$shield-social ...` |
<!-- /role -->
<!-- role: social-writer !designer -->
| Set up social settings and a voice file per account, plan content, draft posts from your own sources and check them, for you to approve and post | `/shield-social [setup, plan [weeks], draft [week or row], approve <row>, posted <row> <url>]` | `$shield-social ...` |
<!-- /role -->
<!-- role: social-writer designer -->
| Set up social settings and a voice file per account, plan content, draft posts from your own sources and check them, and fill post templates in Figma, for you to approve and post | `/shield-social [setup, plan [weeks], draft [week or row], approve <row>, graphics [row], posted <row> <url>]` | `$shield-social ...` |
<!-- /role -->
<!-- role: legal-analyst !legal-drafter -->
| Set up a legal profile, review a contract or other legal document for your side, and research a legal question from official sources | `/shield-legal [setup, review <file or link>, research <question>]` | `$shield-legal ...` |
<!-- /role -->
<!-- role: legal-drafter -->
| Set up a legal profile, review a contract or other legal document for your side, research a legal question from official sources, and draft a document or make agreed changes to a Word file as tracked changes | `/shield-legal [setup, review <file or link>, research <question>, draft <document>, update <file>]` | `$shield-legal ...` |
<!-- /role -->
<!-- role: tickets -->
| Show, draft, refine or prioritise tickets | `/shield-ticket [idea, refine <ID>, prioritise, done <ID>]` | `$shield-ticket ...` |
<!-- /role -->
| Set up tickets, roles and memory | `/shield-init` | `$shield-init` |

In any other tool that reads `AGENTS.md`, ask the assistant to "use shield to …". A local install (shield's installer with `--local`) adds nothing to `AGENTS.md`: Claude Code reads shield's guidance from `.claude/rules/shield.md`, and other tools use the commands.
<!-- role: reviewer|tester|editor -->
If it can't run agents in separate contexts, shield will ask you to open a fresh session for the checks.
<!-- /role -->

**Codex**: trust the project (Codex only loads `.codex/` in trusted projects) so the shield agents load.

## The team

The roles installed in this project, and what each does, are listed in `.agents/roles.md`. The Dispatcher is the main session: it coordinates the run and is the only one who talks to you. To add roles, rerun shield's installer with `--add-roles <list>`; `--update --roles <list>` replaces the whole set, which is how roles are removed. The installer is `npx @jakezneal/shield@latest`, or `install.sh` in a clone of shield, with the same options: run it from this project with `--here`, or from elsewhere with `--project <path>`.

Models for each role, in each tool, are set in `.agents/models.md`.

<!-- role: architect -->
## How a run works

```
<!-- role: tickets -->
request or ticket
<!-- /role -->
<!-- role: !tickets -->
request
<!-- /role -->
<!-- role: product-owner -->
  -> Architect plans (product questions go to the Product Owner agent if set, otherwise to you)
<!-- /role -->
<!-- role: !product-owner -->
  -> Architect plans (questions come to you)
<!-- /role -->
<!-- role: developer|writer -->
  -> you approve the plan                      <- the only routine stop
<!-- /role -->
<!-- role: !developer !writer -->
  -> you approve the plan                      <- the first routine stop
<!-- /role -->
<!-- role: information-architect -->
  -> Information Architect briefs (structure and navigation only)
<!-- /role -->
<!-- role: ux-designer -->
  -> UX Designer briefs (journeys and flows only)
<!-- /role -->
<!-- role: seo-and-analytics-analyst -->
  -> SEO and Analytics Analyst briefs (search and measurement only)
<!-- /role -->
<!-- role: designer -->
  -> Designer briefs (UI work only)
<!-- /role -->
<!-- role: developer -->
  -> Developer builds
<!-- /role -->
<!-- role: writer !developer -->
  -> Writer writes the documents
<!-- /role -->
<!-- role: !developer !writer -->
  -> you build it, then continue the run       <- the second routine stop
<!-- /role -->
<!-- role: reviewer -->
  -> Reviewer reviews
<!-- /role -->
<!-- role: editor !reviewer -->
  -> Editor checks the documents and runs the plan's checks
<!-- /role -->
<!-- role: tester -->
  -> Tester verifies
<!-- /role -->
<!-- role: product-owner -->
  -> Product Owner accepts (agent only)
<!-- /role -->
<!-- role: developer reviewer|tester|editor|product-owner -->
     (blocker and major findings go back to the Developer, at most 2 fix rounds)
<!-- /role -->
<!-- role: writer !developer reviewer|tester|editor|product-owner -->
     (blocker and major findings go back to the Writer, at most 2 fix rounds)
<!-- /role -->
<!-- role: !developer !writer reviewer|tester|editor|product-owner -->
     (blocker and major findings come to you to fix, then you continue the run)
<!-- /role -->
<!-- role: tickets -->
  -> summary, ticket moves to Review
<!-- /role -->
<!-- role: !tickets -->
  -> summary
<!-- /role -->
```

Shield also stops if a role is blocked or if a decision only you can make comes up.
<!-- role: developer|writer reviewer|tester|editor|product-owner -->
It also stops if problems remain after 2 fix rounds.
<!-- /role -->
<!-- role: !reviewer !editor -->
No review role is installed, so changes are not independently reviewed.
<!-- /role -->
<!-- role: !tester -->
No testing role is installed, so changes are not independently tested.
<!-- /role -->
<!-- role: !tester writer editor !developer !reviewer -->
When the Writer builds, the Editor runs the plan's checks, so a documents change can still end `Done`.
<!-- /role -->
<!-- /role -->

## How you work with it

Set these in `.memory/workflow.md`, or run `/shield-init`. After changing `Source`, rerun shield's installer with `--update`: the ticket files and command install only with a ticket source.

| Situation | Settings | What changes |
|---|---|---|
| Plain requests | Defaults | Nothing: you answer every question |
| Tickets written ahead of time | `Source: local` | Tickets live in `.tickets/`; the order of Ready is the priority; `next` takes the top one |
| A team using Jira | `Source: jira` | Shield reads tickets from Jira and, if you allow it, updates them after asking you each time |
| Tickets in GitHub issues | `Source: github` | Shield reads issues from one repository, in the order one queue issue lists, and, if you allow it, updates them after asking you each time |

<!-- role: product-owner|product-manager -->
### Product roles

Each product role is `none`, `human` or `agent` in `.memory/workflow.md`. With `human`, a person on your team holds it: shield labels their decisions and prepares notes for them. With `agent`, shield's agent does the job and escalates to you when it can't decide.

| Role | `human` | `agent` |
|---|---|---|
| Product Owner | Product questions are labelled for them; the summary includes an acceptance checklist | Writes tickets, answers product questions, and accepts finished work |
| Product Manager | The summary includes a status update for them | Shapes ideas into a brief and ordered tickets, and proposes priorities |
<!-- /role -->

## What shield will and won't do

- It works on a branch (`shield/<slug>`, or `shield/<ticket ID>-<slug>`, if you start on the default branch) and **leaves every change uncommitted** for you to review and commit. It never commits, pushes or opens pull requests.
<!-- role: developer|tester -->
- It writes each run's plan, reports and long command output (in `logs/`) to `.shield/runs/<date>-<slug>/`, which is gitignored.
<!-- /role -->
<!-- role: !developer !tester -->
- It writes each run's plan and reports to `.shield/runs/<date>-<slug>/`, which is gitignored.
<!-- /role -->
<!-- role: tickets -->
- It updates `.tickets/` and adds durable knowledge to `.memory/`, both committed. Review those changes like code.
<!-- /role -->
<!-- role: !tickets -->
- It adds durable knowledge to `.memory/`, which is committed. Review those changes like code.
<!-- /role -->
- It writes to Jira or GitHub only after showing you the exact change and getting your yes, and never if you set `Jira updates: off` or `GitHub updates: off`. It never asks for API tokens.
<!-- role: !lead-researcher !legal-analyst -->
- It never stores secrets, credentials or personal data.
<!-- /role -->
<!-- role: !lead-researcher legal-analyst -->
- It never stores secrets or credentials, and keeps personal data only where you give it: your own details in its profiles, and whatever is in a Word document you have reviewed, in its text copy and any draft in `legal/`.
<!-- /role -->
<!-- role: lead-researcher !solutions-consultant -->
- It never stores secrets or credentials, and keeps personal data only where you give it: your own details in its profiles, and the contacts you give it for sales, in each company's `.memory/contacts.md`.
<!-- /role -->
<!-- role: solutions-consultant -->
- It never stores secrets or credentials, and keeps personal data only where you give it: your own details in its profiles, and for sales, the contacts you give it, in each company's `.memory/contacts.md`, and the discovery notes you give it, in each company's `discovery/`.
<!-- /role -->
<!-- role: lead-researcher legal-analyst -->
- A Word document you have reviewed may name people too: its text copy and any draft stay in `legal/`.
<!-- /role -->
<!-- role: legal-analyst -->
- It never signs or sends a legal document or changes your original, and nothing it writes about one is legal advice.
<!-- /role -->
<!-- role: social-strategist -->
- It never posts, schedules or publishes on a social platform, or signs in to one: you post every draft, and each account's voice file holds how its owner writes, never contact details.
<!-- /role -->
<!-- role: designer social-writer -->
- The Designer writes to Figma only to fill a social post template, in the file your social settings name, after your yes for each request; you export the images.
<!-- /role -->

## Files

| Path | Purpose | Updated by `--update`? |
|---|---|---|
<!-- role: tickets -->
| `.agents/*.md`, `.agents/templates/` | Dispatcher procedure, handoffs, tickets, models, role list, templates | Yes, unless you've edited them |
<!-- /role -->
<!-- role: !tickets -->
| `.agents/*.md` | Dispatcher procedure, handoffs, models and role list | Yes, unless you've edited them |
<!-- /role -->
<!-- role: architect|developer|reviewer|tester|product-owner|product-manager|writer|editor -->
| `.agents/scripts/shield-memory.mjs` | Finds the records a task needs, searches, lists, prints and checks them, and moves older logs into them | Yes, unless you've edited it |
<!-- /role -->
<!-- role: job-scout -->
| `.agents/scripts/shield-jobs.mjs` | Saves job adverts from the job APIs and the browser, skipping repeats | Yes, unless you've edited it |
| `jobs/` | Your job profile, adverts, searches and shortlists | Never |
<!-- /role -->
<!-- role: marketing-strategist -->
| `marketing/` | Your marketing brief and audits | Never |
<!-- /role -->
<!-- role: lead-researcher !solutions-consultant -->
| `clients/` | Your sales profile, pipeline, company research, contacts and drafts | Never |
<!-- /role -->
<!-- role: technical-auditor -->
| `.agents/scripts/shield-site-check.mjs` | Checks a client's site as a visitor would: headers, page speed and what it's built with | Yes, unless you've edited it |
<!-- /role -->
<!-- role: lead-researcher product-manager -->
| `.agents/scripts/shield-backlog.mjs` | Prints the open items of a client's backlog export, without people's fields | Yes, unless you've edited it |
<!-- /role -->
<!-- role: solutions-consultant !technical-auditor -->
| `clients/` | Your sales profile, pipeline, company research, contacts, drafts, discovery notes, scopes and proposals | Never |
<!-- /role -->
<!-- role: solutions-consultant technical-auditor -->
| `clients/` | Your sales profile, pipeline, company research, contacts, drafts, discovery notes, scopes, proposals, client briefs and audits | Never |
<!-- /role -->
<!-- role: social-strategist -->
| `marketing/social/` | Your social settings, voices, content plan, schedule, drafts and reports | Never |
<!-- /role -->
<!-- role: legal-analyst -->
| `.agents/scripts/shield-docs.mjs` | Reads a Word document's text into `legal/`, builds Word documents from drafts, and puts agreed edits in a new copy as tracked changes | Yes, unless you've edited it |
| `legal/` | Your legal profile, reviews, research, drafts and the text of reviewed Word documents | Never |
<!-- /role -->
| `.agents/skills/shield*/` | Commands for Codex and Cursor, one file each | Yes, unless you've edited them |
| `.skills/principles.md`, `registry.md` | Shared engineering practices and skill routing | Yes, unless you've edited them |
| `.skills/local.md` | This project's skills and guidance | Never |
| `.skills/tools.md` | Project tools (such as MCP servers) each role may use | Never |
| `.memory/` | Project knowledge (one record per decision, pitfall or other fact in `records/`), product context and workflow settings | Never (except `README.md`) |
<!-- role: architect|developer|reviewer|tester|product-owner|product-manager|writer|editor -->
| `.memory/templates/` | The record template, for shield and Obsidian | Yes, unless you've edited it |
<!-- /role -->
| `.tickets/` | Local tickets, if you use them | Never |
| `.claude/agents/`, `.claude/skills/shield*/` | Claude Code agents (each holds a role's full instructions) and commands | Yes, unless you've edited them |
| `.codex/agents/` | Codex agents | Yes, unless you've edited them |
| `.cursor/agents/` | Cursor agents | Yes, unless you've edited them |
| `.claude/rules/shield.md` | Shield's guidance for Claude Code in a local install, in place of the `AGENTS.md` section | Yes, unless you've edited it |
| `.agents/shield.manifest` | Installed version, tools, roles and file checksums | Yes |

## Customising

- **Change how a role works**: edit the role's agent file, once in each tool you use (`.claude/agents/shield-<role>.md`, `.codex/agents/shield-<role>.toml`, `.cursor/agents/shield-<role>.md`). The role's instructions are in that file.
- **Change which roles are installed**: shield's installer with `--add-roles <list>` adds roles and keeps the rest; `--update --roles <list>` replaces the set. Files of removed roles, and the procedures and commands only they use, are deleted unless you've edited them, and shared documents are rewritten to describe only the roles you keep.
- **Change a role's model**: edit `.agents/models.md`.
- **Give roles project MCP tools**: list them in `.skills/tools.md`, then rerun shield's installer with `--update` to apply them to the Claude Code agents.
- **Change a role's other tools or permissions**: edit that tool's agent file.
- **Point roles at project skills or guidance**: add them to `.skills/local.md`.
- **Set writing conventions** (language, commit message style): `.memory/project.md`.

When you update shield, files you've edited are kept, and the new version is written next to them as `<file>.shield-new` for you to merge.
