# Career roles

[Back to the README](../README.md)

Career roles search job sites for you and rank what they find against what you want.

## Roles

- Job Scout (`job-scout`): Searches the job sources in the job profile and saves each new advert in the job folder. Judges nothing.
- Job Matcher (`job-matcher`): Checks each new advert against the job profile and ranks the shortlist. Edits nothing. Needs the Job Scout.

## Job search

Install the career roles once in a folder for your own work, alongside the venture roles if you like. Job search lives in its `jobs/` folder:

```bash
npx @jakezneal/shield@latest --project ~/hq --roles career
```

Then, from Claude Code in that folder:

1. `/shield-jobs setup` asks what you do (skills, level, a CV summary), what you want (contract or permanent, lowest rate, IR35, location, remote working, start date, length), your deal-breakers, your searches and which sources to use, and saves a profile you approve to `jobs/.memory/profile.md`. The roles know nothing about you beyond it.
2. `/shield-jobs search` has the Job Scout run each search on each source and save every advert it hasn't seen before to `jobs/adverts/`. It skips repeats by ID, and likely reposts (the same title, company and location within 60 days). The Job Matcher then marks each new advert strong, possible or no against your profile, quoting the advert for every reason and listing what it leaves unsaid as questions for the recruiter, and you get a ranked shortlist in `jobs/shortlists/`.
3. `/shield-jobs match` matches any adverts no shortlist covers yet.

Sources:

- **Reed** and **Adzuna**, by API. Each needs a free key ([Reed](https://www.reed.co.uk/developers/jobseeker), [Adzuna](https://developer.adzuna.com)), as `REED_API_KEY`, `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` in a `.env` file in the folder shield is installed in, or in your environment, which wins. Keep `.env` out of git. The roles are told never to read it. Adzuna collects adverts from many UK boards. Shield's jobs script (`.agents/scripts/shield-jobs.mjs`, Node built-ins only) calls the APIs and saves the adverts, so the roles never see a key.
- **LinkedIn**, in your own browser. LinkedIn has no job search API and shield never scrapes it: in Claude Code with Claude in Chrome, and only if you agree during setup, the Job Scout reads search results in your signed-in browser, at most 25 adverts a search. LinkedIn may still limit an account that browses a lot.
- Any other site, with steps you write into the profile.

Nothing is applied for: no role applies, saves a job, messages a recruiter or changes an account.
