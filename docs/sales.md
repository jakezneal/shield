# Sales roles

[Back to the README](../README.md)

Sales roles find companies that fit your ideal client, research them before a call, draft outreach for you to send, scope work from your call notes, draft proposals for you to check, and audit a client's website or backlog against its brief.

## Roles

- Lead Researcher (`lead-researcher`): Finds companies that fit the sales profile, and writes a one-page company brief before a call, from the public web. Edits nothing.
- Outreach Writer (`outreach-writer`): Drafts the first email and follow-ups to one company in the sender's voice, from its company brief. Sends nothing. Needs the Lead Researcher.
- Solutions Consultant (`solutions-consultant`): Turns discovery notes into a scope: the problem, options, risks and an effort range for each. Prices nothing. Needs the Lead Researcher.
- Proposal Writer (`proposal-writer`): Turns a scope and the profile's rates, terms and case studies into a proposal and statement of work. Sends nothing. Needs the Solutions Consultant.
- Technical Auditor (`technical-auditor`): Checks a client's site from outside (speed, accessibility, search basics, security headers, stack) and, where the client agreed, reads its code. Changes nothing. Needs the Lead Researcher.

## Sales

Install the sales roles into a private repository for your studio that you and any partners clone, never your website's repository, which may be public:

```bash
npx @jakezneal/shield@latest --project ~/studio --roles sales
```

Or `--add-roles sales` where shield is already installed. Add `--roles sales,product` (or `--add-roles product-manager`) to audit clients' backlogs too.

Sales lives in a `clients/` folder in the folder shield is installed in, committed so partners share it: a sales profile, a pipeline with one row per company, and a folder per company from its first lead. From Claude Code:

1. `/shield-sales setup` asks about your offer, proof, ideal clients, who isn't a fit, your searches, each sender's voice with a sample email, follow-up timing and an opt-out line, and saves a profile you approve to `clients/.memory/profile.md`. If you have a marketing brief, it offers to copy the matching lines.
2. `/shield-sales find` has the Lead Researcher run your searches and check each company's own site, at most 10 companies and 30 pages a search, skipping any already in the pipeline. You pick which to add.
3. `/shield-sales research <company>` has the Lead Researcher write a one-page company brief before a call: what they do, dated signals, fit, roles to approach, and questions for the call, with a source for every claim, from at most 15 pages.
4. `/shield-sales email <company> [to <name>]` has the Outreach Writer draft a first email of at most 120 words and follow-ups of at most 80, in the sender's voice, from the brief and your profile only. Tell shield when you send one, and it updates the pipeline.
5. `/shield-sales scope <company>` takes notes from a call, pasted or given as a text file such as a transcript, or asks you discovery questions when there are none, and saves them unchanged in the company's `discovery/`. The Solutions Consultant gives 2 to 4 options from your services, risks and effort ranges in person-days, with a recommendation and questions for the client, and prices nothing.
6. `/shield-sales propose <company>` has you pick up to 3 options as tiers, and fill in any rates, terms or case studies missing from your profile. The Proposal Writer prices them from a matching package price in your offer, or otherwise from your day rates, and never below your minimum engagement. The report with its workings is saved in `proposals/<nnn>.md`, and the client-facing text alone in `<nnn>-proposal.md` and `<nnn>-sow.md`, for you to check and send. Tell shield when you send it, and it updates the pipeline.
7. `/shield-sales audit <company> [url]` audits a client's website against a client brief, `clients/<company>/.memory/brief.md`, which `/shield-sales brief <company>` drafts from the company's research and scope for you to approve. The installed auditing roles run in turn: the Information Architect, UX Designer and Marketing Strategist if installed, then the Technical Auditor. Each report keeps what is for the client apart from notes for you, such as the service each finding points to, and shield copies only the client parts, unchanged, into `audits/<nnn>-client.md` for you to check and send.
8. `/shield-sales audit <company> backlog` has the Product Manager audit a client's backlog against the same brief, once you confirm the client agreed: unclear or missing acceptance criteria, oversized items, duplicates, dependency risks and fit to the client's goals, with a proposed order and suggested acceptance criteria for at most 5 high-priority items. It reads the client's Jira live, read-only, or an export or pasted text, and saves only `audits/<nnn>-backlog.md` and the client copy, `audits/<nnn>-client.md`.
9. `/shield-sales pipeline` shows what is due, and records replies, calls, wins and losses when you report them.

Roles research companies, never people. Shield keeps only the contacts you give it: work name, job title, work email, where you found them and the date, in each company's `.memory/contacts.md`. Only a contact's name reaches a draft. `/shield-sales forget <name>` removes a person; git history keeps earlier copies until you rewrite it.

Discovery notes are kept as you give them, and may name people. Before saving them, shield lists any email addresses or phone numbers it sees, so you can remove them first. Scopes and proposals refer to people by job title, and `forget` shows you the matches, then removes the name from every company's notes, whether or not the person was a contact. The statement of work is a draft, not legal advice.

Every draft names the sender and the business and ends with your opt-out line. In the UK, PECR lets you email limited companies with an opt-out, but sole traders and partnerships need consent first, so the drafts flag companies that look like either. This is not legal advice.

Nothing is sent: no role sends, schedules or queues email, sends a proposal, adds tracking or contacts anyone. You send every email and proposal yourself.

The Technical Auditor checks the site as a visitor would, through shield's site-check script: security headers, cookies, certificate expiry, what the site is built with and the scripts it loads, on at most 15 pages of one site, one plain request at a time, and speed, accessibility and search scores from Google's PageSpeed Insights. It never scans ports, probes for admin pages or weaknesses, guesses addresses, signs in or submits a form. Where the client agrees, it reads their code, read-only, in a folder outside this repository that you name; it never runs it, and reports a committed secret by file and line, never its value. PageSpeed Insights often refuses requests without a key: put a free `PAGESPEED_API_KEY` in `.env` in the folder shield is installed in (make git ignore `.env` first); the role never reads it.

The client's Jira or Trello stays the record: shield keeps no copy of a backlog. For Jira, the client invites your Atlassian account to their site, and the brief holds the site's address and the JQL query the client agreed to; the site is never used as this project's own Jira. In Claude Code, before reading live, `audit` checks that the Product Manager's row in `.skills/tools.md` gives exactly three Atlassian read tools (`getAccessibleAtlassianResources`, `searchJiraIssuesUsingJql` and `getJiraIssue`) and nothing wider (no whole server, tool that writes or shell), and proposes that row if not, or stops. It also checks the installed agent: no shell and no whole server in its tools, and no `.shield-new` copy waiting to be merged beside it, or it asks you to merge and stops. Together these keep the role from writing to the client's Jira in Claude Code; in Codex and Cursor only its instructions forbid it. Reading Jira live needs the Atlassian MCP server, and Jira Cloud. Otherwise, export the backlog as CSV, TSV, JSON (a Trello board export works), Markdown or text and keep the file outside this repository: shield's backlog script (`.agents/scripts/shield-backlog.mjs`, Node built-ins only) prints only its open items' backlog fields, at most 100 items and about 25 KB so they can be passed to the role whole, leaving out people's columns and masking email addresses and mentions. Masking every `@name` also hides decorators, CSS at-rules and package names such as `@angular/core`, which the role then sees as `[person]`. For a bigger backlog, export a filtered view (one epic, or the top of the backlog). Pasted text of up to 25,000 characters works too. Neither the export nor the paste is saved. Reports refer to people by role.

A 0.22.0 sales install records its role ids, so it adds the Solutions Consultant and Proposal Writer with `--add-roles sales`, and a 0.23.0 sales install adds the Technical Auditor the same way.
