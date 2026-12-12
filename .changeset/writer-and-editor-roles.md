---
'@jakezneal/shield': minor
---

**New Writer and Editor roles, for repositories of documents.** A new `content` group holds `writer`, which writes the documents an approved plan asks for when no coding role is installed, and `editor`, which checks them against the plan and the project's writing rules when no review role is installed.

- With no testing role, a run the Writer built can end `Done` when the Editor ran every Verification command and every acceptance criterion passed.
- The Editor alone installs `/shield-review`, to check your own document changes.
