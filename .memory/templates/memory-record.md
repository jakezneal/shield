---
schema_version: 1
id: "{{title}}"
type: decision
title: Short title
aliases: []
summary: One line of at most 200 characters that tells a reader whether to open this record.
status: active
priority: normal
created: "{{date:YYYY-MM-DD}}"
updated: "{{date:YYYY-MM-DD}}"
last_verified:
tags: []
applies_to: []
related: []
supersedes: []
superseded_by:
---

<!--
Copy this file to .memory/records/<id>.md, where <id> is lowercase kebab-case and never renamed, then replace the title variable in id with the id, and the date variables with today's date. In Obsidian, make a note named <id> in records/ and insert this template, which fills these in.
- aliases holds the title, and any other name a reader might link or search by, so Obsidian, which lists a record by its id, finds it by them.
- type: decision, pitfall, architecture, convention or knowledge
- status: draft, active, superseded or archived
- priority: critical (read whenever the record applies), high, normal or low
- Dates are YYYY-MM-DD. Leave last_verified empty until someone re-checks the record.
- tags are lowercase kebab-case. applies_to holds folder or file paths from the repository root; leave it empty for the whole project.
- Roles find records by applies_to and by the words in title, summary and tags, so use the words a reader would search for.
- Links in related, supersedes and superseded_by are quoted, as "[[id]]".
- Put a value in double quotes if it starts with a symbol such as a backtick or @, ends with a colon, or holds ": " or " #".
- Keep only your type's sections, and delete this comment and the type comments.
- No secrets, credentials or personal data, and no author names.
-->

# Short title

<!-- decision -->
## Decision

## Context

## Alternatives considered

## Consequences

## Revisit when

<!-- pitfall -->
## Symptom

## Cause

## How to avoid it

## How to check

<!-- architecture, convention or knowledge -->
## Details

## Why
