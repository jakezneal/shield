# Role Tools

Project tools each shield role may use on top of its standard ones, such as a project MCP server's tools. Whoever plans the change assigns them in the plan's `## Skills` section, like skills. `/shield-init` can fill this in from the project's MCP configuration.

Shield never overwrites this file.

## Rules

- Prefer read-only tools: docs, previews, story and test runners. Never give a role a tool that writes to an outside system (tickets, chat, deployments); those stay with the Dispatcher, as `.agents/tickets.md` describes.
<!-- role: designer social-writer -->
  The one exception is the Designer's Figma tools for filling social post templates, as `.agents/social.md` describes: `create_session`, `get_metadata`, `get_screenshot` and `use_figma`, by exact name, never the whole server.
<!-- /role -->
- Write exact tool names (`mcp__storybook__docs-list`) or a whole server (`mcp__storybook__*`), separated by commas. `-` means none.
- In Claude Code, roles only get MCP tools listed here. After editing this table, rerun shield's installer with `--update` to apply it to `.claude/agents/`. Roles never get `Agent`, and only the role that edits code gets `Edit`, `Write` or `NotebookEdit`.

## Tools

<!-- table: tools -->
| Role | Extra tools |
|---|---|
| Architect | - |
| Designer | - |
| Information Architect | - |
| UX Designer | - |
| Developer | - |
| Reviewer | - |
| Tester | - |
| Product Owner | - |
| Product Manager | - |
| Market Researcher | - |
| Evidence Reviewer | - |
| Venture Planner | - |
| Job Scout | - |
| Job Matcher | - |
| Marketing Strategist | - |
| SEO and Analytics Analyst | - |
| Lead Researcher | - |
| Outreach Writer | - |
| Solutions Consultant | - |
| Proposal Writer | - |
| Technical Auditor | - |
| Writer | - |
| Editor | - |
| Social Strategist | - |
| Social Writer | - |
| Social Editor | - |
| Legal Analyst | - |
| Legal Drafter | - |
<!-- /table -->
