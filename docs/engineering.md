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

## With fewer roles installed

- Without the Architect, there is no `/shield-plan`. With the Reviewer, Tester or Editor but not the Architect, `/shield` explains that no planning role is installed and stops, unless it is continuing a run. Without the Developer or Writer, the run pauses after plan approval for you to build the change; shield then checks it, and findings come to you to fix. Without the Reviewer, Editor or Tester, that phase is skipped, and the plan approval and summary say so; without a Tester the outcome is at most `Done with known issues`, unless the Writer built it and the Editor ran every Verification command. Without any of them, there is no `/shield-review`.

## Ways of working

Run `/shield-init` to choose, or edit `.memory/workflow.md`.

| Situation | Settings | How you work |
|---|---|---|
| No tickets, no product roles | Defaults | `/shield <request>`; you answer every question |
| Tickets written ahead of time | `Source: local` | Write tickets in `.tickets/` (or `/shield-ticket <idea>`), order the Ready list, then `/shield next` |
| A team using Jira | `Source: jira` | `/shield ABC-123` or `/shield next` (from your ready query). Shield reads Jira through the Atlassian MCP server or `acli`, and only writes after showing you the change and getting your yes |
| A team with a Product Owner or Product Manager | `human` | Product questions are labelled for them, and the summary includes an acceptance checklist for the PO and an update for the PM |
| Working alone, wanting both | `agent` | `/shield-ticket <idea>`: the Product Manager shapes it into a brief and ordered tickets, the Product Owner refines them, answers product questions during runs, and accepts the finished work |

The Product Owner and Product Manager can each be `none`, `human` or `agent`, independently. Plan approval always stays with you.
