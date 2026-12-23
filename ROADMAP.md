# Roadmap

Shield's goals and the decisions later work must respect. Not installed into projects.

The work itself is in shield's [GitHub issues](https://github.com/jakezneal/shield/issues). Ready is the `Todo` status, in the order of the [queue issue](https://github.com/jakezneal/shield/issues/48); later items, follow-ups, known issues and what is not yet checked are in the Backlog. The settings shield uses for them are in `AGENTS.md`, under "Shield's own queue". Any item that changes an installed file adds a changeset and passes "Verify" in `AGENTS.md`. Claude Code comes first.

`CHANGELOG.md` says what shipped. The full plans, decisions and results of finished items are in this file's history: `git show bf4f44b:ROADMAP.md`, and the queue as it was before it moved to issues is `git show 1e09c1c:ROADMAP.md`. When an issue is finished, close it, moving anything not yet tried for real to a "Not yet checked" issue and any decision later work must respect to "Decisions that still apply" below.

## Goals

Set by the user on 04/12/2026, as soon as possible: choose which roles a project gets and add more later; use far fewer tokens than shield first did (micro-optimisations can wait); make roles beyond software installable; and describe what shield is to match.

Shield is mainly for its author for now: building new codebases and improving existing ones, then scoping business ideas, helping to run a business where possible, and more. Solo founders and teams may follow naturally; it is not a goal. Whether a role only advises or also produces things depends on the role.

## Decisions that still apply

Made by the user, or accepted at plan approval, and not to be undone without asking:

- **Name (D1):** "shield" as a plain word, never "Agents of S.H.I.E.L.D" (Marvel's name, a trademark risk). A full rename may come later.
- **Models (T8, M1):** the Architect and the Reviewer stay on Opus at high effort or more, because Sonnet failed both benchmarks; the Tester's floor is Sonnet. The Architect is never in a scenario, since it picks one. Figures are in `scripts/token-baseline.md`.
- **Existing problems (SK1):** a problem already in the base commit is `minor` and goes to follow-ups, unless the change makes it worse or the plan covers it. The Reviewer has no list of code smells, to keep its text short.
- **Escalation (M2):** the user decides every one, at most one per run. Seniorities are settings of the one Developer.
- **Installed files stay flat (G1).** Revisit only if a project holds enough roles to need folders, after checking that every tool finds agents in subfolders.
- **Writes to outside systems:** none by any role, apart from the Designer filling Figma templates (SO1), with the user's yes each time, and Google Docs drafting (LG1 part 3). Nothing is sent, posted or applied for.
- **LinkedIn (J1)** is never scraped, only read in the user's own browser: scraping is against its terms.
- **Contacts and clients (S1 to S3):** roles never search for people, and contacts come only from the user. `clients/` lives in a private repository, never the website's. The client's Jira or Trello is the source of truth for its backlog, and no copy is kept. Client code is read only after the user confirms the client agreed.
- **Memory (MEM1):** only the Dispatcher writes records, superseding rather than contradicting. Retrieval stays native: no external application, MCP server or embedding model, so no QMD.
- **Ticket files (I1):** they follow `Source` in `.memory/workflow.md`, and the installer never edits an existing `workflow.md`: `--tickets` sets it only in one the run creates.
- **GitHub issues (GH1):** GitHub's issue statuses hold the states, a `blocked` label marks blocked issues, and one open queue issue holds the exact order of Ready. A run that ends Done suggests `Closes #<n>`, any other `Refs #<n>`, and the same line goes in the pull request description. Access is `gh` first, then GitHub's MCP server if already connected, then pasted text.
- **Teams (TEAM1):** every changed file belongs to exactly one stream, at most 3 streams, one Tester on the whole change. The Dispatcher dispatches every agent, so no role gets the `Agent` tool (C1b reopens this).
- **Documents only (CT1):** the Writer and Editor stand in only when no Developer or Reviewer is installed.
