# Legal roles

[Back to the README](../README.md)

Legal roles review contracts, policies and other documents for your side, answer legal questions from official sources, and draft or change documents. They give you work to check, not legal advice, and say when to ask a solicitor.

## Roles

- Legal Analyst (`legal-analyst`): Reviews a legal document for your side, or answers one legal question from official sources, with a source for every statement of law. Edits nothing.
- Legal Drafter (`legal-drafter`): Drafts legal documents from agreed terms, and turns agreed changes to a Word document into tracked changes on a new copy. Never changes the original. Needs the Legal Analyst.

## Legal

Install the legal roles in a private repository, because their reviews, drafts and the text of your Word documents are kept there:

```bash
npx @jakezneal/shield@latest --project ~/studio --roles legal
```

Or `--add-roles legal` where shield is already installed.

Legal work lives in a `legal/` folder in the folder shield is installed in, with a folder per matter. From Claude Code:

1. `/shield-legal setup` asks about your business, the side you are usually on, your jurisdiction (England and Wales unless you say otherwise), your standard positions such as a liability cap, and what you never accept, and saves a profile you approve to `legal/.memory/profile.md`.
2. `/shield-legal review <file or link>` has the Legal Analyst read the whole document against your profile. It rates each finding high, medium or low with its clause and suggested wording, and lists missing terms, dates and money, what tracked changes do, what to ask a solicitor, and anything it couldn't check. The review is saved in `legal/<matter>/reviews/`.
3. `/shield-legal research <question>` answers one question from legislation, regulators, GOV.UK and judgments, citing only pages it opened, with the date. The answer is saved in `legal/research/`.
4. `/shield-legal draft <document>` agrees the terms with you, then has the Legal Drafter write the document and shield build it as a Word file with real clause numbering. Anything not agreed is marked `[TO CONFIRM]` and highlighted.
5. `/shield-legal update <file>` takes the changes you want, or findings you pick from a review, shows you the old and new words, and once you say yes puts them in a new copy of the Word file as tracked changes, with comments for the other side if you ask.

A fresh Legal Analyst checks every draft and changed document, and you choose which findings to fix, for at most 2 rounds. Everything it makes is saved in `legal/<matter>/drafts/`.

## Documents it can read

| Kind | How | Limits |
|---|---|---|
| Word (`.docx`) | Shield's documents script writes the text to `legal/<matter>/text/`, with the clause numbers Word shows, tracked changes, comments, notes and hidden text marked | Not `.doc` or password-protected files: save a `.docx` copy. Images aren't read, and text hidden by its colour or size is included but not flagged |
| PDF | Claude Code reads the file itself | Reading a long PDF in page ranges needs `poppler` (`brew install poppler` on a Mac). Not verified in Codex or Cursor |
| Google Docs | A connector's read tool | Add the tool to the Legal Analyst's row in `.skills/tools.md`, as `.skills/registry.md` describes. Not yet tried with a real connector; if it fails, download the document as Word or PDF |
| Markdown and text | Read as they are | |

Your original is never changed, moved or sent anywhere by shield. Its contents go to the model you use, as with any file your assistant reads. Party names, amounts and wording never go into a web search.

The role reads judgments one at a time, never in bulk. The National Archives asks for a separate, free licence for computational analysis of its judgments, so check [when you need permission](https://caselaw.nationalarchives.gov.uk/when-you-need-permission) if you plan heavier use.

Shield creates and changes Word files only. PDFs are only read, and writing to Google Docs is planned.

## With fewer roles installed

- Without the Legal Drafter, `/shield-legal` reviews and researches, and you paste the suggested wording yourself.
