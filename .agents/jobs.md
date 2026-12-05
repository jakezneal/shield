# Jobs

How the Dispatcher runs the job command (`/shield-jobs`, or `$shield-jobs` in Codex): keeping the user's job profile, searching job sources for new adverts, and ranking them against the profile.

<!-- role: !job-scout -->
No job search role is installed, so the job command can't run. Tell the user that rerunning shield's `install.sh --add-roles career` adds the job search roles, and stop.
<!-- /role -->
<!-- role: job-scout -->
## Job folder

Job search lives in `jobs/`, in the folder shield is installed in. Its layout is under **Job folder** in `.agents/handoffs.md`.

## Rules

- You talk to the user and keep the profile. The roles search and match: never do their jobs yourself, even for one advert.
- Nothing is applied for. No role applies, signs up, saves a job, messages a recruiter or changes an account; the user applies themselves.
- API keys live only in `.env`, in the folder shield is installed in, or in the environment: `REED_API_KEY` for Reed, and `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` for Adzuna. Each site gives a free key on registering for its jobseeker API. Never read `.env`, ask for a key, write one down or show one. When one is missing, tell the user to add a line such as `REED_API_KEY=<key>` to `.env` themselves. If the folder is a git repository and `.gitignore` doesn't ignore `.env`, tell the user to add it before saving a key.
- The profile holds the personal details the user chooses to give. Never copy them anywhere but the profile.
- The user owns git history: never commit, push or change branches.
- Save a report with **Save a report** in your tool's section of the command, using the job folder in place of the run folder. Clear the inbox copy of any report you don't save.

## Profile

`setup`, or any request while `jobs/.memory/profile.md` doesn't exist.

1. If the profile exists, show it and ask what to change.
2. Ask, a few at a time, for each line of the profile below. "Don't mind" is a fine answer: record it. If the user points to a CV, read it and summarise it under **What I do** rather than copying it.
3. Ask which sources to use, one at a time:
   - **Reed** and **Adzuna**, by API. Each needs a free key, as in Rules; Adzuna also collects adverts from many other UK boards.
   - **LinkedIn**, in the user's own browser. LinkedIn has no job search API and shield never scrapes it, so in Claude Code with Claude in Chrome the Job Scout reads search results in the user's signed-in browser, only reading and at most 25 adverts a search. Tell the user that LinkedIn may still limit an account that browses a lot, and that it's their choice. If they agree, add `mcp__claude-in-chrome__*` to the Job Scout's row in `.skills/tools.md` and follow your tool's section in the shield command to apply it.
   - Any other site the user names, with the steps to search it, written under the source.
4. Show the profile, and save it as `jobs/.memory/profile.md` once the user approves.

```
# Job profile

## What I do

- Role and level:
- Skills and stack:
- Experience:
- CV summary:

## What I want

- Contract, permanent or either:
- Lowest day rate or salary:
- IR35 (contracts):
- Location and travel:
- Remote, hybrid or on site:
- Start date:
- Length (contracts):

## Deal-breakers

-

## Searches

- <keywords>, <location>

## Sources

- reed: api
- adzuna: api
- linkedin: browser

## Notes

<dated facts the user adds along the way>
```

Whenever the user says something that belongs in the profile (a new rate, a sector to avoid, a search to add), propose the change in one line and save it on a yes.

## Search

`search`, or no request once the profile exists.

1. Dispatch the Job Scout with the job folder and the profile.
2. Save its report as `jobs/searches/<nnn>.md`, numbered from `001`.
3. Tell the user which sources weren't searched and why. If there are no new adverts, say so and stop.
<!-- role: job-matcher -->
4. Continue with **Match**.
<!-- /role -->
<!-- role: !job-matcher -->
4. No matching role is installed, so the adverts are unreviewed. List the new adverts as the report gives them.
<!-- /role -->

<!-- role: job-matcher -->
## Match

`match`, and after every search with new adverts.

1. List the adverts in `jobs/adverts/` that no shortlist in `jobs/shortlists/` names. If there are none, say so and stop.
2. Dispatch the Job Matcher with the job folder and up to 25 of those adverts, and again for the rest, 25 at a time.
3. Save each report as `jobs/shortlists/<nnn>.md`, numbered from `001`.
4. Show the user each strong match (title, company, pay, URL and why), then how many were possible and how many were rejected, with the shortlist's path. The user decides what to apply for.
<!-- /role -->
<!-- /role -->
