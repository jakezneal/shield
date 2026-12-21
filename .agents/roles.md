# Roles

The roles installed in this project. Add roles by rerunning shield's installer with `--add-roles <list>`, or replace the whole set with `--update --roles <list>`. The Dispatcher is the main session, not a role: it coordinates the run and is the only one who talks to you.

Each role's instructions are in its agent file: `.claude/agents/shield-<id>.md` (Claude Code), `.codex/agents/shield-<id>.toml` (Codex) or `.cursor/agents/shield-<id>.md` (Cursor), where `<id>` is the role's name in lower case with hyphens.

<!-- table: roles -->
| Role | Group | Requires | Job |
|---|---|---|---|
| Architect | engineering | - | Investigates the codebase, asks blocking questions and writes the plan. Edits no code |
| Designer | design | - | Writes a design brief for UI work, when the plan needs one, and fills social post templates in Figma. Edits no code |
| Information Architect | design | - | Writes an information architecture brief (structure, navigation, labels, URLs) when the plan needs one. Edits no code |
| UX Designer | design | - | Writes a UX brief (journeys, flows, forms, friction) when the plan needs one. Edits no code |
| Developer | engineering | - | Implements the plan, test-first for behaviour changes. Edits code |
| Reviewer | engineering | - | Checks the change against the plan, then for quality. Edits no code |
| Tester | engineering | - | Verifies the change with fresh test runs. Edits no code |
| Product Owner | product | - | Writes tickets, answers product questions and accepts finished work. Edits no code |
| Product Manager | product | - | Shapes larger ideas into a brief and ordered tickets, and proposes priorities. Edits no code |
| Market Researcher | venture | - | Answers one question about a business idea from the web, with a source for every claim. Writes memos and tables in the idea folder |
| Evidence Reviewer | venture | market-researcher | Re-reads the sources behind research memos and marks each claim supported, weak or unsupported. Edits nothing |
| Venture Planner | venture | evidence-reviewer | Judges an idea against its brief from reviewed evidence, and writes the business plan. Edits nothing |
| Job Scout | career | - | Searches the job sources in the job profile and saves each new advert in the job folder. Judges nothing |
| Job Matcher | career | job-scout | Checks each new advert against the job profile and ranks the shortlist. Edits nothing |
| Marketing Strategist | marketing | - | Audits the website against the marketing brief and turns every finding into one prioritised list of changes. Edits nothing |
| SEO and Analytics Analyst | marketing | - | Writes a search and measurement brief (metadata, structured data, analytics events, consent and privacy facts) when the plan needs one. Edits no code |
| Lead Researcher | sales | - | Finds companies that fit the sales profile, and writes a one-page company brief before a call, from the public web. Edits nothing |
| Outreach Writer | sales | lead-researcher | Drafts the first email and follow-ups to one company in the sender's voice, from its company brief. Sends nothing |
| Solutions Consultant | sales | lead-researcher | Turns discovery notes into a scope: the problem, options, risks and an effort range for each. Prices nothing |
| Proposal Writer | sales | solutions-consultant | Turns a scope and the profile's rates, terms and case studies into a proposal and statement of work. Sends nothing |
| Technical Auditor | sales | lead-researcher | Checks a client's site from outside (speed, accessibility, search basics, security headers, stack) and, where the client agreed, reads its code. Changes nothing |
| Writer | content | - | Writes the documents an approved plan asks for (Markdown, CSV and other text) when no coding role is installed. Writes no code |
| Editor | content | - | Checks the change against the plan and the project's writing rules, and runs the plan's checks, when no review role is installed. Edits nothing |
| Social Strategist | social | - | Plans social content for each account from the project's own sources, and fills the schedule with topics. Edits nothing |
| Social Writer | social | social-strategist | Drafts posts for scheduled rows in each account's voice, with a source for every claim. Posts nothing |
| Social Editor | social | social-writer | Checks each draft against the guidelines, the account's voice file and its sources. Edits nothing |
| Legal Analyst | legal | - | Reviews a legal document for your side, or answers one legal question from official sources, with a source for every statement of law. Edits nothing |
| Legal Drafter | legal | legal-analyst | Drafts legal documents from agreed terms, and turns agreed changes to a Word document into tracked changes on a new copy. Never changes the original |
<!-- /table -->
