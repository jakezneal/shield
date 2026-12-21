# Models

Which model each role runs on, in each tool. This table is the single place to change a role's model.

<!-- table: models -->
| Role | Claude Code model | Claude Code effort | Codex model | Codex effort | Cursor model |
|---|---|---|---|---|---|
| Architect | `opus` | `high` | `gpt-6.2-astra` | `high` | `claude-opus-5-5[effort=high]` |
| Designer | `sonnet` | `-` | `gpt-6.2-sol` | `medium` | `claude-sonnet-5-5` |
| Information Architect | `sonnet` | `-` | `gpt-6.2-sol` | `medium` | `claude-sonnet-5-5` |
| UX Designer | `sonnet` | `-` | `gpt-6.2-sol` | `medium` | `claude-sonnet-5-5` |
| Developer | `sonnet` | `-` | `gpt-6.2-sol` | `medium` | `claude-sonnet-5-5` |
| Reviewer | `opus` | `high` | `gpt-6.2-astra` | `high` | `claude-opus-5-5[effort=high]` |
| Tester | `sonnet` | `-` | `gpt-6.2-sol` | `medium` | `claude-sonnet-5-5` |
| Product Owner | `sonnet` | `-` | `gpt-6.2-sol` | `medium` | `claude-sonnet-5-5` |
| Product Manager | `opus` | `-` | `gpt-6.2-astra` | `medium` | `claude-opus-5-5` |
| Market Researcher | `sonnet` | `-` | `gpt-6.2-sol` | `medium` | `claude-sonnet-5-5` |
| Evidence Reviewer | `opus` | `high` | `gpt-6.2-astra` | `high` | `claude-opus-5-5[effort=high]` |
| Venture Planner | `opus` | `-` | `gpt-6.2-astra` | `medium` | `claude-opus-5-5` |
| Job Scout | `sonnet` | `-` | `gpt-6.2-sol` | `medium` | `claude-sonnet-5-5` |
| Job Matcher | `sonnet` | `-` | `gpt-6.2-sol` | `medium` | `claude-sonnet-5-5` |
| Marketing Strategist | `opus` | `-` | `gpt-6.2-astra` | `medium` | `claude-opus-5-5` |
| SEO and Analytics Analyst | `sonnet` | `-` | `gpt-6.2-sol` | `medium` | `claude-sonnet-5-5` |
| Lead Researcher | `sonnet` | `-` | `gpt-6.2-sol` | `medium` | `claude-sonnet-5-5` |
| Outreach Writer | `opus` | `-` | `gpt-6.2-astra` | `medium` | `claude-opus-5-5` |
| Solutions Consultant | `opus` | `-` | `gpt-6.2-astra` | `medium` | `claude-opus-5-5` |
| Proposal Writer | `opus` | `-` | `gpt-6.2-astra` | `medium` | `claude-opus-5-5` |
| Technical Auditor | `opus` | `-` | `gpt-6.2-astra` | `medium` | `claude-opus-5-5` |
| Writer | `sonnet` | `-` | `gpt-6.2-sol` | `medium` | `claude-sonnet-5-5` |
| Editor | `opus` | `high` | `gpt-6.2-astra` | `high` | `claude-opus-5-5[effort=high]` |
| Social Strategist | `opus` | `-` | `gpt-6.2-astra` | `medium` | `claude-opus-5-5` |
| Social Writer | `opus` | `-` | `gpt-6.2-astra` | `medium` | `claude-opus-5-5` |
| Social Editor | `opus` | `high` | `gpt-6.2-astra` | `high` | `claude-opus-5-5[effort=high]` |
| Legal Analyst | `opus` | `high` | `gpt-6.2-astra` | `high` | `claude-opus-5-5[effort=high]` |
| Legal Drafter | `opus` | `high` | `gpt-6.2-astra` | `high` | `claude-opus-5-5[effort=high]` |
<!-- /table -->

`-` means the tool's default. The Dispatcher runs on whatever model your session uses.

## How the table is used

- The Dispatcher reads the row for the role and the columns for the tool it is running in, and passes that model and effort on every dispatch. Your tool's section in the shield command says how.
<!-- role: architect -->
- When a run has a scenario (see "Scenarios"), a role that scenario lists runs on its row in the scenario table instead.
<!-- /role -->
- Each tool's agent files (`.claude/agents/`, `.codex/agents/`, `.cursor/agents/`) carry the same values as a fallback, for when a tool can't take a model per dispatch.
- If a model isn't available, the dispatch falls back to the agent file's value or the session's model. The Dispatcher records the configured model and the actual one (or `Unknown`) in `summary.md`.

<!-- role: architect -->
## Scenarios

Scenarios are listed from lightest to heaviest. Each plan names one and says why, and you can choose another when you approve it. For that run, a role the scenario lists below runs on that row; every other role keeps its row above. A run with no scenario, such as a review of your own changes, uses the table above.

<!-- table: scenarios -->
| Scenario | Use when | Developer level |
|---|---|---|
| `copy` | Only text, copy, configuration or documentation changes; no logic changes | junior |
| `standard` | A typical change inside one module or feature | mid-level |
| `cross-cutting` | The change crosses modules, services or shared interfaces | senior |
| `high-risk` | The change touches authentication, authorisation, payments or billing, security, or data that could be lost | senior |
<!-- /table -->

<!-- table: scenario-models -->
| Scenario | Role | Claude Code model | Claude Code effort | Codex model | Codex effort | Cursor model |
|---|---|---|---|---|---|---|
| `copy` | Developer | `haiku` | `-` | `gpt-6.2-sol` | `low` | `claude-haiku-5-5` |
| `cross-cutting` | Developer | `opus` | `-` | `gpt-6.2-astra` | `medium` | `claude-opus-5-5` |
| `high-risk` | Developer | `opus` | `high` | `gpt-6.2-astra` | `high` | `claude-opus-5-5[effort=high]` |
| `high-risk` | Reviewer | `opus` | `max` | `gpt-6.2-astra` | `high` | `claude-opus-5-5[effort=high]` |
| `high-risk` | Tester | `opus` | `-` | `gpt-6.2-astra` | `medium` | `claude-opus-5-5` |
<!-- /table -->

A scenario with no rows here changes no installed role. To change a scenario, edit its rows; to add one, add a row to both tables. The Architect always runs on its row above, since it picks the scenario.
<!-- role: developer -->
The Developer works at its level for the run's scenario. If the work proves heavier than the scenario assumes, it asks to escalate to a heavier one, and you decide; a run escalates at most once. A change to an area listed under `## High-risk areas` in `.memory/project.md` goes straight to the heaviest scenario.
<!-- /role -->
<!-- role: reviewer -->
Keep the Reviewer at its row above or stronger in every scenario: on a weaker model it missed a known finding in shield's benchmark. Its scenario row applies to its first review at that scenario (of each stream, in a team run); later reviews cover only what changed since, and use its row above.
<!-- /role -->

<!-- /role -->
## Changing a model

1. Edit the table. The change applies from the next dispatch.
2. If your tool can't choose a model per dispatch, also change that role's agent file. Rerunning shield's installer with `--update` will then keep your edited file and put shield's new version beside it.

Check which models you can use: `claude` `/model`, `codex` `/model`, or `agent models` in Cursor's CLI. Model names and effort levels change often, and admins can restrict them.

## Choosing models

<!-- role: architect -->
- **Architect**: the most capable reasoning model. Planning errors are the most expensive to fix later.
<!-- /role -->
<!-- role: reviewer -->
- **Reviewer**: the most capable reasoning model. Review errors are the most expensive to fix later.
<!-- /role -->
<!-- role: developer -->
- **Developer**: a balanced coding model.
<!-- /role -->
<!-- role: tester -->
- **Tester**: a balanced coding model.
<!-- /role -->
<!-- role: designer -->
- **Designer**: a balanced coding model.
<!-- /role -->
<!-- role: information-architect -->
- **Information Architect**: a balanced model.
<!-- /role -->
<!-- role: ux-designer -->
- **UX Designer**: a balanced model.
<!-- /role -->
<!-- role: seo-and-analytics-analyst -->
- **SEO and Analytics Analyst**: a balanced model.
<!-- /role -->
<!-- role: product-owner -->
- **Product Owner**: a balanced coding model.
<!-- /role -->
<!-- role: product-manager -->
- **Product Manager**: a capable reasoning model; it runs rarely.
<!-- /role -->
<!-- role: market-researcher -->
- **Market Researcher**: a balanced model. It runs often, on one question at a time.
<!-- /role -->
<!-- role: evidence-reviewer -->
- **Evidence Reviewer**: the most capable reasoning model. A claim it passes is one the verdict builds on.
<!-- /role -->
<!-- role: venture-planner -->
- **Venture Planner**: a capable reasoning model; it runs rarely.
<!-- /role -->
<!-- role: job-scout -->
- **Job Scout**: a balanced model. It follows set steps and its script does the saving.
<!-- /role -->
<!-- role: job-matcher -->
- **Job Matcher**: a balanced model. It reads many adverts against one profile; the user reads every match it keeps.
<!-- /role -->
<!-- role: marketing-strategist -->
- **Marketing Strategist**: a capable reasoning model; it runs rarely.
<!-- /role -->
<!-- role: lead-researcher -->
- **Lead Researcher**: a balanced model. It reads many pages for each search.
<!-- /role -->
<!-- role: outreach-writer -->
- **Outreach Writer**: a capable reasoning model. Its drafts go out under the user's name, one company at a time.
<!-- /role -->
<!-- role: solutions-consultant -->
- **Solutions Consultant**: a capable reasoning model. Its effort ranges and risks set what the user quotes.
<!-- /role -->
<!-- role: proposal-writer -->
- **Proposal Writer**: a capable reasoning model. Its proposals go to clients under the user's name, with prices.
<!-- /role -->
<!-- role: technical-auditor -->
- **Technical Auditor**: a capable reasoning model. It judges what a client's headers, scores and code mean, and its findings go to clients under the user's name.
<!-- /role -->
<!-- role: writer -->
- **Writer**: a balanced model. It follows an approved plan.
<!-- /role -->
<!-- role: editor -->
- **Editor**: the most capable reasoning model. Its checks may be the last before you commit.
<!-- /role -->
<!-- role: social-strategist -->
- **Social Strategist**: a capable reasoning model. Its plan sets what every account posts for weeks.
<!-- /role -->
<!-- role: social-writer -->
- **Social Writer**: a capable reasoning model. Its posts go out under the account owner's name.
<!-- /role -->
<!-- role: social-editor -->
- **Social Editor**: the most capable reasoning model. Its check is the last before you approve a post.
<!-- /role -->
<!-- role: legal-analyst -->
- **Legal Analyst**: the most capable reasoning model. A clause it misses is one you may sign.
<!-- /role -->
<!-- role: legal-drafter -->
- **Legal Drafter**: the most capable reasoning model. Its words are the ones both sides are held to.
<!-- /role -->
<!-- role: developer reviewer -->
- Where a tool offers more than one provider, a Reviewer from a different model family to the Developer gives a more independent review.
<!-- /role -->
