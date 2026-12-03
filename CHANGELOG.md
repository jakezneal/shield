# Changelog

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
