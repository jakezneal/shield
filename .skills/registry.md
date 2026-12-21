# Skill Registry

How skills are chosen for each role in a plan. A "skill" here is any reusable guidance an agent can load: a Claude Code skill or plugin, a Copilot or Cursor instruction file, a document in this repository, a note in `.skills/local.md`, or a project tool such as an MCP server's tools listed in `.skills/tools.md`.

## How to assign skills

1. Identify the language, framework, platform and kind of task from the request, the code and `.memory/project.md`.
2. Check `.skills/local.md` first. Project-specific entries win. Check `.skills/tools.md` for the project tools each role may use.
3. Check which skills your tool actually has available. Never assign a skill that isn't installed, or a project tool that `.skills/tools.md` doesn't give that role.
4. Use the routing below to decide which roles need which kind of skill. Assign only what each role needs; not every role needs every skill.
5. Record the result in the plan's `## Skills` section, per role, or `None`.

No skill is ever mandatory unless `.skills/local.md` or the user says so. If nothing fits, write `None`; the role files and `principles.md` are enough on their own.

## Routing by task

| Task | Architect | Designer | Developer | Reviewer | Tester |
|---|---|---|---|---|---|
| New feature | Planning, domain | UI skills if UI changes | Framework, test-first | Code review | Framework test tools |
| Bug fix | Debugging (require a reproduction) | | Debugging, test-first | Root-cause check | Reproduce the original symptom |
| UI or UX change | Mark Design required | Design system, accessibility, design tooling | Frontend framework | Accessibility, visual consistency | Browser or UI testing |
| Refactor | Architecture | | Framework | Behaviour unchanged | Regression suite |
| Performance | Profiling | | Profiling, framework | Benchmarks are fair | Before and after measurements |
| Security fix | Threat modelling | | Secure coding | Security review | Exploit no longer works |
| Data or migration | Data modelling, rollback | | Database, migrations | Data safety | Migration up and down on test data |
| Dependency upgrade | Changelog research | | Package manager | Licence and breaking changes | Full suite |
| Infrastructure or CI | Infrastructure | | IaC, CI tools | Least privilege, secrets | Dry runs or plan output |
| Documentation | | | Docs conventions | Accuracy against the code | Examples run |

## Routing by stack

Look for skills matching the project's stack and assign them by role:

| Stack | Architect | Designer | Developer | Reviewer | Tester |
|---|---|---|---|---|---|
| Web frontend (React, Vue, Angular, Svelte and so on) | | | Component and state patterns | Component and state patterns | Browser testing |
| Backend and APIs | Framework, API design and data access | | Framework, API design and data access | API contract and security | Integration testing |
| Mobile (iOS, Android, cross-platform) | | | Platform build and simulator tools | | Platform build and simulator tools |
| Data and machine learning | Data validation and reproducibility | | Data validation and reproducibility; notebook or pipeline tooling | Data validation and reproducibility | Data validation and reproducibility; notebook or pipeline tooling |
| Infrastructure as code | | | Provider conventions | Policy and least-privilege checks | Plan or dry-run output |
| Libraries and CLIs | Public API stability and versioning | | | Public API stability and versioning | Packaging and install smoke tests |
<!-- role: designer -->
| Design work (any stack) | | Design system and accessibility guidance; platform UI guidelines for mobile | | | |
<!-- /role -->

<!-- role: designer -->
## Design tooling

When UI work has design sources, the Designer may use whatever tooling is available, such as a Figma connection, design-system documentation, a component library or screenshots. Name the tool in the Designer's skills if the project has one. If none is available, the Designer works from the codebase and says so.
<!-- /role -->
<!-- role: information-architect|ux-designer -->

## Reviewing design files

Design roles review the design files a plan names, such as Figma frames, and only read them.

- In Claude Code, a role reaches a design tool only through the tools `.skills/tools.md` gives it. List a design server's read tools by exact name, never the whole server (`mcp__<server>__*`), because a whole server includes tools that create and change files.
- For Figma's MCP server, the read tools are `get_screenshot`, `get_metadata`, `get_variable_defs`, `get_comments` and `get_figjam`, with the server prefix your tool shows: for example `mcp__figma__get_screenshot`, or `mcp__plugin_figma_figma__get_screenshot` for the Figma plugin. Add `create_session` too if your Figma server requires it before reading.
- Add the row by hand if `/shield-init` didn't list the server, then rerun shield's installer with `--update`.
- Codex and Cursor don't restrict tools per role, so there only the role's own rule keeps it read-only.
- With no design tool, put screenshots or exports of the design in the plan.
<!-- /role -->
<!-- role: designer social-writer -->

## Filling social templates

The Designer fills social post templates in Figma for the social command, the one write to an outside system a role makes.

- In `.skills/tools.md`, give the Designer exactly `create_session`, `get_metadata`, `get_screenshot` and `use_figma`, with the server prefix your tool shows: for example `mcp__figma__use_figma`, or `mcp__plugin_figma_figma__use_figma` for the Figma plugin. Then rerun shield's installer with `--update`.
- Never give it the whole server or any other Figma tool.
- Name `figma-use` as the Designer's skill for graphics where it is installed.
- Codex and Cursor don't restrict tools per role, so there only the Designer's own rule limits what it calls.
- It isn't yet verified that a read-only Cursor subagent can call MCP tools.
<!-- /role -->
<!-- role: marketing-strategist -->

## Auditing websites

Website audits read the site through WebFetch, which reaches public addresses only and returns a page's text: no layout or images, and no local dev servers or password-protected previews.

- For those, in Claude Code with Claude in Chrome, give the auditing roles the browser's reading tools in `.skills/tools.md`, by exact name as your tool shows them. For example: `mcp__claude-in-chrome__tabs_context_mcp`, `mcp__claude-in-chrome__tabs_create_mcp`, `mcp__claude-in-chrome__navigate`, `mcp__claude-in-chrome__get_page_text`, `mcp__claude-in-chrome__read_page` and `mcp__claude-in-chrome__find`. Then rerun shield's installer with `--update`.
- Never give them the tools that fill in forms, upload files or run JavaScript, and never the whole server (`mcp__claude-in-chrome__*`).
- Screenshots come from `mcp__claude-in-chrome__computer`, which can also click and type. Add it only for visual checks, knowing that only the role's own rule keeps it to reading.
- Once the site has data, give the role that writes the prioritised changes your analytics or search console server's read tools, by exact name. Shield names none, because they vary by provider.
- It isn't yet confirmed that a Claude Code subagent can use Claude in Chrome. If an audit reports the browser tools missing, use a public or preview address instead.
- Codex and Cursor don't restrict tools per role, so there only the role's own rule keeps it read-only.
<!-- /role -->
<!-- role: legal-analyst -->

## Reading Google Docs

The legal command reviews a Google Doc from its link, and only reads it.

- In Claude Code, a role reaches Google Docs only through the tools `.skills/tools.md` gives it. List the connector's read tools by exact name, with the server prefix your tool shows, never the whole server (`mcp__<server>__*`), because a whole server includes tools that change, share or delete files.
- Google's Docs connector reads a document with `read_doc`, and its Drive connector with `read_file_content`. Give the Legal Analyst one of them, and no tool that writes. Check the names your connector shows first: they can differ.
- Then rerun shield's installer with `--update` and start a new session.
- Codex and Cursor don't restrict tools per role, so there only the role's own rule keeps it read-only.
- It isn't yet verified that a Claude Code subagent can use these connectors. If a review reports the tool missing, download the document as Word or PDF instead.
<!-- /role -->
