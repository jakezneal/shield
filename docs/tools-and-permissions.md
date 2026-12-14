# Tools and permissions

[Back to the README](../README.md)

| Role | Claude Code | Cursor | Codex |
|---|---|---|---|
| Architect, Reviewer, Product Owner | Read-only tools, plus shell | `readonly: true` | By instruction only |
| Product Manager | Read-only tools and the web, plus any Jira read tools `.skills/tools.md` gives it | `readonly: true` | By instruction only |
| Designer | Everything except editing files, so design tools such as Figma are available | `readonly: true` | By instruction only |
| Information Architect, UX Designer | Read-only tools and the web, plus any design or browser reading tools `.skills/tools.md` gives them | `readonly: true` | By instruction only |
| Marketing Strategist | Read-only tools and the web, plus any browser or analytics reading tools `.skills/tools.md` gives it | `readonly: true` | By instruction only |
| SEO and Analytics Analyst | Read-only tools and the web | `readonly: true` | By instruction only |
| Market Researcher | Read, write (to write memos in the idea folder) and the web | Full | By instruction only |
| Evidence Reviewer | Read-only tools and the web | `readonly: true` | By instruction only |
| Venture Planner | Read-only tools | `readonly: true` | By instruction only |
| Job Scout | Read-only tools, plus shell to run shield's jobs script | Full (it must run the script) | By instruction only |
| Job Matcher | Read-only tools and fetching web pages | `readonly: true` | By instruction only |
| Lead Researcher | Read-only tools and the web | `readonly: true` | By instruction only |
| Outreach Writer | Read-only tools | `readonly: true` | By instruction only |
| Solutions Consultant, Proposal Writer | Read-only tools | `readonly: true` | By instruction only |
| Technical Auditor | Read-only tools and the web, plus shell to run shield's site-check script | Full (it must run the script) | By instruction only |
| Developer | Read, edit, shell, web | Full | Full |
| Writer | Read, edit, shell for read-only checks; no web | Full | By instruction only |
| Editor | Read-only tools and the web, plus shell for local read-only checks | `readonly: true` | By instruction only |
| Tester | Everything except editing files, so browser and test tools are available | Full (it must run tests) | By instruction only |
| Social Strategist, Social Writer, Social Editor | Read-only tools; no web | `readonly: true` | By instruction only |

The Information Architect and UX Designer review design files such as Figma frames, and only read them. In Claude Code, give them a design server's read tools by exact name in `.skills/tools.md` (`.skills/registry.md` lists Figma's). Codex agents inherit your session's sandbox, so it can't make a role read-only. In every tool, roles that need a shell could still change a file through it; only their instructions forbid it.
