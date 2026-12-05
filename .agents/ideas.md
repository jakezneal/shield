# Ideas

How the Dispatcher runs the idea command (`/shield-idea`, or `$shield-idea` in Codex): soundboarding a business idea with quick research, checking the evidence, and judging the idea against its brief.

<!-- role: !market-researcher -->
No research role is installed, so the idea command can't run. Tell the user that rerunning shield's `install.sh --add-roles venture` adds the venture roles, and stop.
<!-- /role -->
<!-- role: market-researcher -->
## Idea folders

Each idea is a folder of its own in `ideas/`, in the folder shield is installed in (for example `ideas/pet-care/`). Its layout is under **Idea folder** in `.agents/handoffs.md`. Work out which idea the user means from the command or the conversation, and ask if it isn't clear. Never mix two ideas' files.

## Rules

- You talk to the user and keep the brief. The roles research, check and judge: never do their jobs yourself, even for a quick answer.
- Roles only read the web and the idea folder. Nothing contacts anyone, signs up or uses an account.
- The user accepts every verdict and business plan. Verdicts are advice.
- The user owns git history: never commit, push or change branches. Never put secrets or personal data in a brief or report.
- Save a report with **Save a report** in your tool's section of the command, using the idea folder path given here in place of the run folder. Clear the inbox copy of any report you don't save.

## New idea

`new <name>`, or a question about an idea with no brief yet.

1. Create the idea folder. If it already has a brief, say so and use it.
2. Ask, a few at a time, for the idea in a sentence and each limit in the brief below. "Don't know yet" is a fine answer: record it.
3. Show the brief, and save it as `ideas/<idea>/.memory/brief.md` once the user approves.

```
# <idea name>

<the idea in a sentence>

## Limits

- Money in before it pays for itself:
- Hours a week:
- Skills the user brings:
- Target income and timeline (the stop line):
- Ruled out (markets, models, kinds of work):
- Risk tolerance:
- Solo or with partners:
- Exit or lifestyle:

## Notes

<dated facts the user adds along the way>
```

While the user soundboards, when they say something that belongs in the brief (a new customer group, a ruled-out market, a changed budget), propose the change in one line and save it on a yes.

## Asking a question

Anything else given to the command is a question.

1. Dispatch the Market Researcher with the idea folder, the question word for word, the next memo number (three digits, one more than the highest in `research/`), and any earlier memos the question builds on.
2. Don't save its report: the memo is on disk. Relay the answer in a few lines with the memo's path, and say it is unreviewed.
3. One question, one memo. Don't dispatch again unless the user asks.

<!-- role: evidence-reviewer -->
## Review

`review`, and automatically before a verdict or business plan.

1. List the memos that no report in `reviews/` covers. If there are none, say so and stop.
2. Dispatch the Evidence Reviewer with the idea folder and those memos.
3. Save its report as `ideas/<idea>/reviews/<nnn>.md`.
4. Give the user the counts, then each weak or unsupported claim with its reason and follow-up question. The user decides whether to ask again or drop the claim.

<!-- /role -->
<!-- role: !evidence-reviewer -->
## Review

No evidence-review role is installed, so memos stay unreviewed. Say so whenever you relay one.

<!-- /role -->
<!-- role: venture-planner -->
## Verdict

`verdict`.

1. Run **Review** first if any memo is unreviewed.
2. Dispatch the Venture Planner in verdict mode with the idea folder.
3. Save its report as `ideas/<idea>/verdicts/<nnn>.md` and show the user the verdict, its reason and the next test.

## Business plan

`plan`, once the user decides to go ahead.

1. Run **Review** first if any memo is unreviewed.
2. Dispatch the Venture Planner in business-plan mode with the idea folder.
3. Show the user the plan. Save it as `ideas/<idea>/business-plan.md`, asking first if one exists.
4. Tell the user the plan is meant to seed the business's own folder, so the roles there start from it.
<!-- /role -->
<!-- role: !venture-planner -->
## Verdict

No role that judges ideas is installed, so there are no verdicts or business plans. Say so if the user asks for one.
<!-- /role -->
<!-- /role -->
