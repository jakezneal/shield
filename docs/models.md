# Models

[Back to the README](../README.md)

Every role's model, in every tool, is set in one table: `.agents/models.md` in your project. The Dispatcher passes the table's model and effort on each dispatch, and the agent files carry the same values as a fallback.

| Role | Claude Code | Codex | Cursor |
|---|---|---|---|
| Architect, Reviewer, Evidence Reviewer, Editor, Social Editor, Legal Analyst, Legal Drafter | `opus`, high effort | `gpt-6.2-astra`, high | `claude-opus-5-5[effort=high]` |
| Product Manager, Venture Planner, Marketing Strategist, Outreach Writer, Solutions Consultant, Proposal Writer, Technical Auditor, Social Strategist, Social Writer | `opus` | `gpt-6.2-astra`, medium | `claude-opus-5-5` |
| Designer, Information Architect, UX Designer, Developer, Tester, Product Owner, Market Researcher, Job Scout, Job Matcher, SEO and Analytics Analyst, Lead Researcher, Writer | `sonnet` | `gpt-6.2-sol`, medium | `claude-sonnet-5-5` |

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
