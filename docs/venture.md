# Venture roles

[Back to the README](../README.md)

Venture roles research a business idea, check the evidence and tell you whether it's worth pursuing.

## Roles

- Market Researcher (`market-researcher`): Answers one question about a business idea from the web, with a source for every claim. Writes memos and tables in the idea folder.
- Evidence Reviewer (`evidence-reviewer`): Re-reads the sources behind research memos and marks each claim supported, weak or unsupported. Edits nothing. Needs the Market Researcher.
- Venture Planner (`venture-planner`): Judges an idea against its brief from reviewed evidence, and writes the business plan. Edits nothing. Needs the Evidence Reviewer.

## Business ideas

Install the venture roles once in a folder for your own work (it can hold the career roles too: `--roles venture,career`). Each idea gets a folder of its own in its `ideas/` folder:

```bash
npx @jakezneal/shield@latest --project ~/hq --roles venture
```

Then, from Claude Code in that folder:

1. `/shield-idea new pet-care` asks for the idea in a sentence and your limits (money, hours, skills, target income and timeline, what's ruled out, risk tolerance, solo or partners, exit or lifestyle), and saves a brief you approve to `ideas/pet-care/.memory/brief.md`.
2. `/shield-idea <question>` sends one question to the Market Researcher, which writes a memo with a source and date for every claim, plus CSV tables where they help, to `ideas/pet-care/research/`. Answers stay unreviewed while you soundboard.
3. `/shield-idea review` has the Evidence Reviewer re-read the sources and mark each claim supported, weak or unsupported, with a follow-up question for the doubtful ones. It also runs by itself before a verdict.
4. `/shield-idea verdict` has the Venture Planner judge the idea against your brief from reviewed claims only: continue, change course or stop, with the cheapest next test.
5. `/shield-idea plan`, once you decide to go ahead, writes the business plan that seeds the business's own folder.

The roles only read the web: they never sign up, buy anything or contact anyone, and nothing important happens without your approval. A folder with only venture roles skips the software setup (no ticket source, test commands or branches).
