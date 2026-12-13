---
'@jakezneal/shield': patch
---

**Memory recall works for every role, and the Editor can check sources on the web.** `recall --role` takes any role, using a default strategy for roles without their own, so the Dispatcher can save memory for the design and SEO roles.

- The default reads the brief, ticket and the plan's Outcome, Acceptance criteria and Design.
- `seo.md` is no longer a task path.
- The Editor gets WebFetch and WebSearch to read public pages that check claims, quoting each source with its URL and date, and runs no outside calls through the shell.
- With the Editor installed, the Writer cites those sources as checked by the Editor.
