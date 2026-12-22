# Engineering roles

[Back to the README](../README.md)

Engineering roles plan, build, review and test code.

## Roles

- Architect (`architect`): Investigates the codebase, asks blocking questions and writes the plan. Edits no code.
- Developer (`developer`): Implements the plan, test-first for behaviour changes. Edits code.
- Reviewer (`reviewer`): Checks the change against the plan, then for quality. Edits no code.
- Tester (`tester`): Verifies the change with fresh test runs. Edits no code.

Every role is optional. Install the group with:

```bash
npx @jakezneal/shield@latest --here --roles engineering
```

How a run flows through these roles is in the README under [How a run works](../README.md#how-a-run-works). The model scenarios that change some roles for one run are in [Models](models.md).

## Start runs in a fresh session

Start each `/shield` run in a new session (`/clear` in Claude Code). The main session's whole conversation is sent again with every message of a run, so earlier work makes the run cost more. If the session already holds other work, shield suggests this first and gives you the command to paste; you can also carry on where you are.

## Team runs

When a piece of work splits cleanly, for example into front end and back end, the Architect can plan it as a team of 2 or 3 streams instead of one Developer. Each stream has its own steps, acceptance criteria and paths only it may change, so streams never touch the same files. Shared files such as `package.json` or shared types belong to exactly one stream, and the plan writes down the contracts between streams, each with an acceptance criterion.

At plan approval you see the streams and how many agents they add, and you can choose solo instead. Each stream gets its own Developer and Reviewer, with its own fix rounds, and once every stream is approved one Tester checks the whole change. A Tester finding goes back to the stream that owns the file. The run has one model scenario, and an escalation one stream asks for applies to the rest of the run once you agree.

In Claude Code the streams run in parallel. In Codex and Cursor they run one after another, so a team run there takes no less time. A team run finishes sooner but uses more tokens than a solo run, as every agent reads the plan and memory.

## Worktrees

To keep other work going beside a run, shield can give the run a git worktree of its own. At plan approval it recommends one when another run is under way or you ask for runs in parallel, after comparing the files the plans name. If they share more than one or two, it recommends one run after the other, because whichever finishes second would need reworking and checking again.

A run keeps the same worktree throughout, and a team's streams share it. Your session, the run folder and shield's own files stay in the original checkout. When a run's changes are committed and merged, shield offers to remove its worktree, and git refuses if uncommitted work is left in it.

## Fix rounds

- The Reviewer checks what changed since its last review, and what that affects, instead of the whole change again. Shield records a snapshot at each review to compare with; it changes no file, branch or index.
- In a high-risk run, the first review uses the scenario's heavier effort, and later ones the Reviewer's usual effort, on the same model.
- In Claude Code, the Reviewer and Tester run at the same time in fix rounds. The first pass runs them in order, because a review that asks for changes would waste the test.
- Minor findings never start a fix round. At the end, shield offers them as one follow-up ticket for the backlog, and you can ask for any to be fixed there and then.

## With fewer roles installed

- Without the Architect, there is no `/shield-plan`. With the Reviewer, Tester or Editor but not the Architect, `/shield` explains that no planning role is installed and stops, unless it is continuing a run. Without the Developer or Writer, the run pauses after plan approval for you to build the change; shield then checks it, and findings come to you to fix. Without the Reviewer, Editor or Tester, that phase is skipped, and the plan approval and summary say so; without a Tester the outcome is at most `Done with known issues`, unless the Writer built it and the Editor ran every Verification command. Without any of them, there is no `/shield-review`.

## Ways of working

Run `/shield-init` to choose, or edit `.memory/workflow.md`. After changing `Source`, rerun the installer with `--update`, which adds or removes the ticket files and `/shield-ticket`, then start a new session.

| Situation | Settings | How you work |
|---|---|---|
| No tickets, no product roles | Defaults | `/shield <request>`; you answer every question |
| Tickets written ahead of time | `Source: local` | Write tickets in `.tickets/` (or `/shield-ticket <idea>`), order the Ready list, then `/shield next` |
| A team using Jira | `Source: jira` | `/shield ABC-123` or `/shield next` (from your ready query). Shield reads Jira through the Atlassian MCP server or `acli`, and only writes after showing you the change and getting your yes |
| Tickets in GitHub issues | `Source: github` | `/shield #12` or `/shield next` (the first `Todo` issue in the queue issue's list). Shield reads issues through `gh`, shows who opened one before planning from it, and only writes after showing you the change and getting your yes. A finished run suggests `Closes #12` for your commit and pull request |
| A team with a Product Owner or Product Manager | `human` | Product questions are labelled for them, and the summary includes an acceptance checklist for the PO and an update for the PM |
| Working alone, wanting both | `agent` | `/shield-ticket <idea>`: the Product Manager shapes it into a brief and ordered tickets, the Product Owner refines them, answers product questions during runs, and accepts the finished work |

The Product Owner and Product Manager can each be `none`, `human` or `agent`, independently. Plan approval always stays with you.
