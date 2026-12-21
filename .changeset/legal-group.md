---
'@jakezneal/shield': minor
---

**Legal review and research.** A new `legal` group with the Legal Analyst, and `/shield-legal`, review a contract or other legal document for your side and answer legal questions from official sources, for you to check.

- `setup` keeps a legal profile: your business, jurisdiction (England and Wales by default), standard positions and what you never accept.
- `review` reads Word files, PDFs and Google Docs, and rates each finding with its clause and suggested wording. Google Docs needs a connector's read tool in `.skills/tools.md`.
- `research` answers one question, citing only the legislation, guidance and judgments the role opened.
- A new script, `.agents/scripts/shield-docs.mjs`, writes a Word file's text into `legal/`, with clause numbers, tracked changes, comments and hidden text marked. It never changes the document.
- Nothing is signed, sent or changed, and nothing it says is legal advice.
- Every agent's list of commands it must never invoke now includes `shield-legal`.
