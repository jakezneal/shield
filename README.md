# shield

**shield** is a team of AI roles you assemble for each project. Pick the roles you need and add more later. Each has a clear job and hands you something you can check, and nothing important happens without your approval.

Roles come in groups: engineering roles plan, build, review and test code; design roles shape a change's structure, journeys and interface before it's built; venture roles research a business idea, check the evidence and tell you whether it's worth pursuing; career roles search job sites for you and rank what they find against what you want; marketing roles audit your website against a marketing brief and list the changes that would make your services more marketable; sales roles find companies that fit your ideal client, research them before a call, draft outreach for you to send, scope work from your call notes, draft proposals for you to check, and audit a client's website or backlog against its brief; social roles plan content for your accounts and draft posts from your own files for you to approve and post; legal roles review contracts and other documents for your side, research legal questions from official sources, and draft documents or tracked changes for you to check. More groups are on the way.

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
- Changes are left **uncommitted** on a branch for you to review and commit. Shield never commits, pushes or opens pull requests.
- Plans, reports and long command output (in `logs/`) are saved to `.shield/runs/<date>-<slug>/` (gitignored), so you can see exactly what each role did.
- Durable knowledge (working commands, decisions, pitfalls) builds up in `.memory/`, which is committed and shared with your team.

## Commands

Type these as shown in Claude Code and Cursor. In Codex, use `$` instead of `/` (for example `$shield next`).

| Command | What it does |
|---|---|
| `/shield <request>` | Full run on a request |
| `/shield <ticket ID>`, `/shield next` | Full run on a ticket, or on the top Ready ticket (with a ticket source) |
| `/shield continue <run folder>` | Pick up a stopped, paused or plan-only run |
| `/shield-plan <request or ticket ID>` | Plan only |
| `/shield-review [what the changes do]` | Review and test your own uncommitted changes |
| `/shield-ticket [idea, refine <ID>, prioritise, done <ID>]` | Show the board, or draft, refine, reorder or close tickets (installed with a ticket source) |
| `/shield-init` | Choose tickets and product roles, and draft `.memory/` from the codebase |
| `/shield-idea [new <name>, <question>, review, verdict, plan]` | Start a business idea, ask research questions, check the evidence, get a verdict or business plan |
| `/shield-jobs [setup, search, match]` | Set up a job profile, search job sites for new adverts and rank them against it |
| `/shield-market [setup, audit <url>]` | Write a marketing brief, and audit your website for changes that make your services more marketable |
| `/shield-sales [setup, find, research <company>, email <company>, scope <company>, propose <company>, brief <company>, audit <company> [backlog], pipeline, forget <name>]` | Set up a sales profile, find companies that fit, research one before a call, draft outreach for you to send, scope work from your call notes, draft proposals for you to check, and audit a client's website or backlog against its brief |
| `/shield-social [setup, plan [weeks], draft [week or row], approve <row>, posted <row> <url>]` | Set up social settings and a voice file per account, plan content, draft posts from your own sources and check them, for you to approve and post |
| `/shield-legal [setup, review <file or link>, research <question>, draft <document>, update <file>]` | Set up a legal profile, review a contract or other legal document (Word, PDF or Google Docs) for your side, research a legal question from official sources, and draft a Word document or make agreed changes to one as tracked changes |

In other tools, ask the assistant to "use shield to …". It finds `.agents/dispatcher.md` through `AGENTS.md`.

## Documentation

Each role group has a page, and four more cover topics that cut across them.

- [Engineering](https://github.com/jakezneal/shield/blob/main/docs/engineering.md): the roles that plan, build, review and test code, what a run skips with fewer roles installed, and ways of working with tickets.
- [Design](https://github.com/jakezneal/shield/blob/main/docs/design.md): the roles that shape structure, journeys and interface before a change is built.
- [Product](https://github.com/jakezneal/shield/blob/main/docs/product.md): the Product Owner and Product Manager, and what a run does without them.
- [Venture](https://github.com/jakezneal/shield/blob/main/docs/venture.md): researching a business idea, checking the evidence and getting a verdict and plan.
- [Career](https://github.com/jakezneal/shield/blob/main/docs/career.md): searching job sites and ranking the adverts against your profile.
- [Marketing](https://github.com/jakezneal/shield/blob/main/docs/marketing.md): auditing your website against a marketing brief, and the SEO and Analytics Analyst.
- [Sales](https://github.com/jakezneal/shield/blob/main/docs/sales.md): finding companies, researching them, drafting outreach, scoping, proposals and client audits.
- [Content](https://github.com/jakezneal/shield/blob/main/docs/content.md): the Writer and Editor, for repositories of documents only.
- [Social](https://github.com/jakezneal/shield/blob/main/docs/social.md): planning content for several accounts, and drafting and checking posts for you to post.
- [Legal](https://github.com/jakezneal/shield/blob/main/docs/legal.md): reviewing contracts and other documents, researching legal questions, and drafting.
- [Models](https://github.com/jakezneal/shield/blob/main/docs/models.md): every role's model in each tool, and the scenarios that change them.
- [Tools and permissions](https://github.com/jakezneal/shield/blob/main/docs/tools-and-permissions.md): what each role can use in each tool.
- [Using the role catalogue in code](https://github.com/jakezneal/shield/blob/main/docs/catalogue.md): listing shield's roles and groups from another tool.
- [Contributing](https://github.com/jakezneal/shield/blob/main/docs/contributing.md): the repository layout and how to test shield.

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
| [`engineering`](https://github.com/jakezneal/shield/blob/main/docs/engineering.md) | `architect`, `developer`, `reviewer`, `tester` |
| [`design`](https://github.com/jakezneal/shield/blob/main/docs/design.md) | `designer`, `information-architect`, `ux-designer` |
| [`product`](https://github.com/jakezneal/shield/blob/main/docs/product.md) | `product-owner`, `product-manager` |
| [`venture`](https://github.com/jakezneal/shield/blob/main/docs/venture.md) | `market-researcher`, `evidence-reviewer` (needs the researcher), `venture-planner` (needs the reviewer) |
| [`career`](https://github.com/jakezneal/shield/blob/main/docs/career.md) | `job-scout`, `job-matcher` (needs the scout) |
| [`marketing`](https://github.com/jakezneal/shield/blob/main/docs/marketing.md) | `marketing-strategist`, `seo-and-analytics-analyst` |
| [`sales`](https://github.com/jakezneal/shield/blob/main/docs/sales.md) | `lead-researcher`, `outreach-writer` (needs the researcher), `solutions-consultant` (needs the researcher), `proposal-writer` (needs the consultant), `technical-auditor` (needs the researcher) |
| [`content`](https://github.com/jakezneal/shield/blob/main/docs/content.md) | `writer` (builds when no Developer is installed), `editor` (checks when no Reviewer is installed) |
| [`social`](https://github.com/jakezneal/shield/blob/main/docs/social.md) | `social-strategist`, `social-writer` (needs the strategist), `social-editor` (needs the writer) |
| [`legal`](https://github.com/jakezneal/shield/blob/main/docs/legal.md) | `legal-analyst`, `legal-drafter` (needs the analyst) |

- The roles that exist are defined in shield's `catalogue.ts`, which the installer reads. A project's `.agents/roles.md` lists the roles installed in it. `all` means every role.
- Every role is optional, and any set is accepted if each role's requirements are met. A role that needs another (the Social Editor needs the Social Writer) is refused with an explanation and nothing is changed.
- Without `--roles`, a fresh install asks you to choose. Without a terminal (CI, or a pipe) it stops and asks you to pass `--roles`; nothing is created. Updates never ask.
- Everything installed describes only the chosen roles: agent files (each holds its role's full instructions), `roles.md`, the model and tools tables, `workflow.md`, and the Dispatcher's procedure. Each group's page says what its roles do without the others.
- Procedures and commands install only with the roles that use them: `/shield-idea` and `.agents/ideas.md` with the Market Researcher, `/shield-jobs`, `.agents/jobs.md` and `job-sources.md` with the Job Scout, `/shield-market` and `.agents/marketing.md` with the Marketing Strategist, `/shield-sales` and `.agents/sales.md` with the Lead Researcher, `/shield-social` and `.agents/social.md` with the Social Strategist, and `/shield-legal` and `.agents/legal.md` with the Legal Analyst. `/shield` installs with the Architect, Reviewer, Tester or Editor, `/shield-plan` with the Architect and `/shield-review` with the Reviewer, Tester or Editor. `/shield-init` and the report hook install with any roles, and `/shield-ticket` and the ticket files with a ticket source (see [Tickets](#tickets)).

By default shield installs for Claude Code only. To install for other tools, name every tool you want:

```bash
npx @jakezneal/shield@latest --here --tools claude,cursor
```

Updates remember the choice; pass `--tools` again with `--update` to change it. Roles work the same way: updates keep the roles you chose, `--add-roles <list>` adds to them and `--update --roles <list>` replaces them.

### Tickets

Shield works from plain requests unless you give it a ticket source. To use tickets, choose one on a fresh install: `local` for tickets in the repository's `.tickets/`, `jira`, or `github` for GitHub issues.

```bash
npx @jakezneal/shield@latest --here --roles engineering --tickets local
```

- `--tickets` sets `Source` in the `.memory/workflow.md` the install creates. It never changes one you already have, and refuses if that says otherwise.
- `/shield-ticket`, `.agents/tickets.md` and `.agents/templates/` install only with a source.
- To change the source later, run `/shield-init` or edit `.memory/workflow.md`, then rerun the installer with `--update` and start a new session. The update adds the ticket files, or removes the ones you haven't edited when you go back to `none`.
- For `github`, `/shield-init` asks for the repository, which must have GitHub's issue statuses. `Todo` is Ready, a `blocked` label marks blocked issues, and the numbered list in one open issue, the queue issue, sets the order. Shield shows every write and waits for your yes, and tells you first when the text will be public.
- `.tickets/` is never touched. The installer warns you when it exists but the source isn't `local`.

### Local install

If you use shield privately in a shared repository, where nothing of shield's should be committed, install it with `--local`:

```bash
npx @jakezneal/shield@latest --here --roles engineering --local
```

- Shield writes nothing to `AGENTS.md`, `CLAUDE.md` or `.gitignore`, and an update with `--local` removes the sections it added before. `.gitignore`'s section goes only when another line in the file already ignores `.shield/`, so run reports can't show up in git by mistake.
- Keep shield's files out of git yourself, for example by listing `.agents/`, `.claude/`, `.memory/`, `.shield/`, `.skills/` and `.tickets/` in `.git/info/exclude`.
- Claude Code reads shield's guidance from `.claude/rules/shield.md`, which updates keep current. If you copied shield's section into `CLAUDE.local.md` by hand, you can delete that copy. Deleting the rules file doesn't stick: the next update restores it, but an edited one is kept.
- Codex and Cursor get the shield commands, but no guidance file.
- Updates remember the choice. `--update --no-local` turns it off and adds the sections back. An installer older than this feature ignores it and adds them back too.

### What it adds to a project

```
AGENTS.md          shield section between markers (your content is left alone)
CLAUDE.md          "@AGENTS.md" import between markers, unless it already imports AGENTS.md (Claude Code only)
.gitignore         ".shield/" and ".memory/.obsidian/" between markers, unless the file already ignores .shield/ with its own line
.agents/           roles.md, Dispatcher procedure, handoffs, model table, manifest, and tickets.md and templates/ with a ticket source
.agents/skills/    shield commands for Codex and Cursor (one SKILL.md each)
.skills/           shared principles, skill routing, local.md for project-specific skills, tools.md for each role's project tools
.memory/           project, product, workflow, commands (created if missing, never overwritten), records/ for decisions, pitfalls and other facts, and templates/ for the record template
.claude/           Claude Code agents (shield-*, one file per role you chose), commands (one SKILL.md each) and the report hook
.codex/            Codex agents (shield-*.toml)
.cursor/           Cursor agents (shield-*)
```

`.tickets/` is created by `/shield-init` only if you choose local tickets.

Decision records in `.memory/records/` are architecture decision records (ADRs) with a little more: each also lists the alternatives considered and when to revisit it, and the roles recall the ones that apply to their work. A changed decision gets a new record that supersedes the old one, as with ADRs.

`.memory/` also opens as an Obsidian vault, and `.memory/README.md` says how.

With every role, that is 70 files for Claude Code alone and 136 for all three tools, 60 and 126 of them tracked in the manifest. A ticket source adds 4 files for Claude Code alone and 5 for all three tools.

In Claude Code, a hook in each agent's frontmatter runs `.claude/hooks/shield-save-report.mjs`, which saves the role's report to `.shield/inbox/` so that the Dispatcher can move it into the run folder instead of retyping it. It needs `node` on your PATH and a trusted workspace; otherwise the Dispatcher writes the report itself. To turn it off, delete the `hooks:` line from an agent in `.claude/agents/`, or set `disableAllHooks` in your Claude Code settings, which turns off every hook.

To change how a role works, edit its agent file (`.claude/agents/shield-<role>.md`, `.codex/agents/shield-<role>.toml` or `.cursor/agents/shield-<role>.md`), once in each tool you use. Updates keep your edits and write shield's new version beside them.

### Update

```bash
npx @jakezneal/shield@latest --project /path/to/your/project --update
```

Files you haven't edited are updated. Files you have edited are kept, and the new version is written beside them as `<file>.shield-new` for you to merge. `.memory/`, `.skills/local.md`, `.skills/tools.md` and `.tickets/` are never touched. Adding roles with `--add-roles` or changing them with `--roles` adds the new roles' files, procedures and commands, and removes those that only dropped roles used unless you've edited them; shield then tells you which rows to add to or remove from `.skills/tools.md`, and warns if `.memory/workflow.md` still sets a dropped product role to `human` or `agent` (shield treats it as `none`). Changing `Source` in `.memory/workflow.md` adds or removes the ticket files in the same way. Each Claude Code agent gets the extra tools `.skills/tools.md` lists for its role. Updating from 0.5.0 removes the old `.agents/<role>.md` and mechanics files unless you've edited them; an edited one is kept with a notice saying where its content now belongs (the role's agent file). Add `--force` to replace edited files instead; your versions are backed up under `.shield/backups/`.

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
- For GitHub issues: the GitHub CLI (`gh`) 2.57 or later, signed in, and a repository on github.com. Shield can also use GitHub's MCP server if you already have it connected.

## Licence

MIT. See [LICENSE](LICENSE).
