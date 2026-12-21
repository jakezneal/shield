# Tools and permissions

[Back to the README](../README.md)

| Role | Claude Code | Cursor | Codex |
|---|---|---|---|
| Architect, Reviewer, Product Owner | Read-only tools, plus shell | `readonly: true` | By instruction only |
| Product Manager | Read-only tools and the web, plus any Jira read tools `.skills/tools.md` gives it | `readonly: true` | By instruction only |
| Designer | Read-only tools, the web and shell, plus the tools `.skills/tools.md` gives it: for social post templates, the four Figma tools, the only tools shield gives a role for writing to an outside system | `readonly: true` | By instruction only |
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
| Legal Analyst | Read-only tools and the web, no shell, plus any Google Docs read tool `.skills/tools.md` gives it | `readonly: true` | By instruction only |
| Legal Drafter | Read, write (to write drafts in the matter's folder); no web or shell | Full | By instruction only |

The Information Architect and UX Designer review design files such as Figma frames, and only read them. In Claude Code, give them a design server's read tools by exact name in `.skills/tools.md` (`.skills/registry.md` lists Figma's). Codex agents inherit your session's sandbox, so it can't make a role read-only. In every tool, roles that need a shell could still change a file through it; only their instructions forbid it.

The Designer only reads design files, except in `/shield-social graphics`, which fills social post templates in Figma after your yes for each dispatch (see [Social](social.md#graphics-in-figma)). In Claude Code, give it exactly `create_session`, `get_metadata`, `get_screenshot` and `use_figma` in `.skills/tools.md`, never the whole server; even then, only its rule keeps `/shield` runs from using them. In Codex and Cursor only the Designer's rule limits its tools, and graphics is not verified in Cursor, where its agent is `readonly: true`.
