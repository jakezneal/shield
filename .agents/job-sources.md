# Job sources

How to search each job source the job profile can name. The profile says which sources to use and how each is reached (`api` or `browser`). For a source not covered here, the profile gives its steps.

<!-- role: !job-scout -->
No job search role is installed, so nothing reads this file.
<!-- /role -->
<!-- role: job-scout -->
Every source saves adverts through shield's jobs script, run from the project root. It skips adverts already saved (the same source and ID, or the same title, company and location within 60 days) and prints a `new` line for each one it saves, then a count line:

```
node .agents/scripts/shield-jobs.mjs search <source> '<query parameters as JSON>'
node .agents/scripts/shield-jobs.mjs add <<'ADVERTS'
[{"source": "...", "id": "...", "url": "...", "title": "...", "company": "...", "location": "...", "pay": "...", "type": "...", "posted": "YYYY-MM-DD", "text": "the full advert"}]
ADVERTS
```

`source`, `id`, `url`, `title` and `text` are required. The script reads API keys from `.env` or the environment itself. Exit code 1 means the source wasn't searched; the reason is on stderr.

## Reed (`api`)

Needs `REED_API_KEY`. Run `search reed` with Reed's own parameters:

- `keywords`, `locationName`, `distanceFromLocation` (miles, default 10)
- `contract`, `permanent`, `temp`, `fullTime`, `partTime`, `postedByRecruitmentAgency`, `postedByDirectEmployer`: `true` or `false`
- `minimumSalary`, `maximumSalary`: Reed compares them with yearly salaries, so leave them out for day rates
- `resultsToTake` (default and most 100), `resultsToSkip` for the next page

The script fetches the full text of each new advert.

## Adzuna (`api`)

Needs `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`. Adzuna collects adverts from many UK boards, and its free key is for personal job search. Run `search adzuna` with Adzuna's own parameters:

- `what`, `what_exclude`, `where`
- `contract`, `permanent`, `full_time`, `part_time`: `1` to require one
- `max_days_old`, `sort_by` (`date`), `salary_min`
- `results_per_page` (default 50), `page` (default 1), `country` (default `gb`)

If Adzuna refuses a parameter (HTTP 400), drop it and try once more. Adzuna gives only a snippet of each advert.

## LinkedIn (`browser`)

LinkedIn has no job search API for individuals, and is never scraped: you read it in the user's own signed-in browser, as they would. This needs Claude in Chrome, so only Claude Code can do it, and only when `.skills/tools.md` gives you `mcp__claude-in-chrome__*`. Without those tools, report LinkedIn as not searched for that reason.

1. Open a new tab at `https://www.linkedin.com/jobs/search/?keywords=<keywords>&location=<location>&f_TPR=r604800` (the past week). Add `&f_JT=C` for contracts only, `&f_JT=F` for permanent full-time, and `&f_WT=2` for remote only.
2. Read the result list. The job ID is the number in `/jobs/view/<id>/`. Skip any ID that `jobs/adverts/index.tsv` already lists for `linkedin`.
3. Open each remaining advert, at most 25 per search, and read its full description, title, company, location, pay and job type.
4. Save them all with one `add`, with `source` `linkedin` and `url` `https://www.linkedin.com/jobs/view/<id>/`, then close the tab.

Never click Apply, Easy Apply, Save, Follow or Message.
<!-- /role -->
