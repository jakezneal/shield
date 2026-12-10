---
'@jakezneal/shield': minor
---

**List shield's roles and groups from code.** `import { groups, roles } from '@jakezneal/shield/catalogue'` gives every group with its roles, and each role's id, name, description, group and required roles, with TypeScript types (`ShieldGroup`, `ShieldRole`), so other tools can offer them.
- The package now has an `exports` field: `@jakezneal/shield/catalogue` and `@jakezneal/shield/package.json` are the only paths it can be imported by. The `shield` command, installed files and the installer's output are unchanged.
