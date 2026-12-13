# Content roles

[Back to the README](../README.md)

The Writer and Editor stand in for the Developer and Reviewer in repositories of documents only.

## Roles

- Writer (`writer`): Writes the documents an approved plan asks for (Markdown, CSV and other text) when no coding role is installed. Writes no code.
- Editor (`editor`): Checks the change against the plan and the project's writing rules, and runs the plan's checks, when no review role is installed. Edits nothing.

Install the group with:

```bash
npx @jakezneal/shield@latest --here --roles content
```

With both kinds installed, the engineering roles handle every plan.

What a run skips when a role is missing is in [With fewer roles installed](engineering.md#with-fewer-roles-installed).
