# Marketing roles

[Back to the README](../README.md)

Marketing roles audit your website against a marketing brief and list the changes that would make your services more marketable.

## Roles

- Marketing Strategist (`marketing-strategist`): Audits the website against the marketing brief and turns every finding into one prioritised list of changes. Edits nothing.
- SEO and Analytics Analyst (`seo-and-analytics-analyst`): Writes a search and measurement brief (metadata, structured data, analytics events, consent and privacy facts) when the plan needs one. Edits no code.

The SEO and Analytics Analyst works in `/shield` runs, not in website audits: when a plan marks SEO as required, it writes the search and measurement brief, `seo.md`, in the run folder for the Developer to build from. It needs the Architect, which dispatches it.

## Marketing

Install the marketing role in your website's repository alongside the engineering roles, so audits read the site's code and each change can go straight to `/shield`. Or install it in a folder of its own with the design roles that audit too:

```bash
npx @jakezneal/shield@latest --project ~/studio --roles information-architect,ux-designer,marketing
```

Marketing lives in a `marketing/` folder in the folder shield is installed in. From Claude Code:

1. `/shield-market setup` asks about the business (its offer and prices, ideal clients and their problem, positioning, voice and proof, goals, budget, competitors, and the site's address, code and analytics), and saves a brief you approve to `marketing/.memory/brief.md`.
2. `/shield-market audit [url]` audits the site at the address given, or the brief's. The Information Architect audits its structure and navigation, the UX Designer the journeys from first page to enquiry, and the Marketing Strategist positioning, messaging, calls to action, proof, search basics and up to three competitors. Each reads at most 15 pages. Their reports land in `marketing/audits/`, and the Strategist's ends with one prioritised list of changes, each with its impact, effort and a request to pass to `/shield` or `/shield-ticket` in the site's project.

The roles read public pages with the web tools, which see text only: no layout, images, local dev servers or password-protected previews. For those, in Claude Code with Claude in Chrome, you can give the auditing roles the browser's reading tools in `.skills/tools.md` (`.skills/registry.md` lists them). Once the site has data, give the Strategist your analytics or search console server's read tools the same way.

Nothing is published, sent or bought: no role contacts anyone, signs up, submits a form, spends money or changes an account, and in a browser they only read. Reports never copy the names or contact details of the people in your testimonials or case studies.
