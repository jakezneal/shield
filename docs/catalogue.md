# Using the role catalogue in code

[Back to the README](../README.md)

Other tools can list shield's roles and groups, for example to offer them in a picker and pass the chosen ids to `--roles`:

```ts
import { groups, roles } from '@jakezneal/shield/catalogue';

for (const group of groups)
    console.log(group.name, group.roles.map((role) => role.id).join(' '));
```

- `roles` is every role, as a `ShieldRole`: its `id` (what `--roles` and `--add-roles` take), `name`, `description`, `group` (its group's id) and `requires` (the ids of the roles it must be installed with, or the installer refuses it).
- `groups` is every group, as a `ShieldGroup`: its `id`, `name` and `roles`, the same `ShieldRole` objects as in `roles`.
- Both are frozen and in display order.
- The package is ESM only. In TypeScript, use `moduleResolution` `nodenext`, `node16` or `bundler`.
- No other path in the package can be imported, apart from `@jakezneal/shield/package.json`.
