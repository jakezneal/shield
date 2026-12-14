# Contributing

[Back to the README](../README.md)

## Repository layout

| Path | Purpose |
|---|---|
| `.agents/`, `.skills/`, `.memory/`, `.claude/` | What gets installed, apart from `.claude/shield-mechanics.md`. Each role's source is `.claude/agents/<group>/shield-<role>.md`, and each command's is `.claude/skills/<name>/SKILL.md`. The installer generates the Codex and Cursor agents and the shared `.agents/skills/` from them, and the role, model and tools tables from `catalogue.ts`. `.memory/`, `.skills/local.md` and `.skills/tools.md` are blank templates |
| `.codex/shield-mechanics.md`, `.cursor/shield-mechanics.md`, `.claude/shield-mechanics.md` | The steps for each tool, written into every installed command as its `## In <Tool>` section |
| `docs/` | The documentation pages beyond the README: one per role group, plus models, tools and permissions, the catalogue and contributing. Not installed and not in the npm package; `tests/unit/docs.test.ts` checks their links and that every role is named |
| `templates/` | Sections added to a project's `AGENTS.md`, `CLAUDE.md` and `.gitignore`. A local install (`--local`) writes none of them, and installs `AGENTS.block.md` without its marker lines as `.claude/rules/shield.md` for Claude Code |
| `catalogue.ts` | The role catalogue: every role's group, requirements, description, models and Cursor read-only flag, and the model scenarios, as plain data checked with Zod |
| `scripts/` | `pnpm catalogue` refreshes the tables in shield's own `.agents/roles.md`, `.agents/models.md` and `.skills/tools.md` from the catalogue. `pnpm meter` reports a run's token use from Claude Code transcripts, with past runs in `scripts/token-baseline.md` (development only) |
| `install.sh` | The installer's entry point in a clone: a POSIX sh wrapper that runs `src/main.js` with Node |
| `src/`, `package.json`, `pnpm-lock.yaml`, `tsconfig.json` | The installer, in TypeScript with Zod, run by Node with no build step in a clone. `package.json` is also the `@jakezneal/shield` npm package |
| `src/cli.ts` | The npm package's `shield` bin, run only once compiled |
| `src/public-catalogue.ts` | `@jakezneal/shield/catalogue`: the roles and groups for other tools, a public interface |
| `tsconfig.build.json` | Compiles `catalogue.ts` and `src/` into `dist/` for the npm package, with type declarations (`pnpm build`, run by `pnpm pack`) |
| `dist/` | The compiled installer, built by `pnpm pack` and never committed |
| `.prettierrc.json`, `.prettierignore`, `.oxlintrc.json` | Formatting and lint settings (development only) |
| `tests/e2e/` | Installer and structure tests, a folder per behaviour, run through the `install.sh` command line (`node --test`). `tests/e2e/package/` packs the npm package and checks that it installs exactly as `install.sh` does |
| `tests/unit/` | Unit tests for the installer's modules (`node --test`) |
| `tests/parity.sh` | Compares two versions of the installer over a matrix of installs, updates and refusals (development only) |
| `VERSION`, `CHANGELOG.md` | Release version and history, both written by the Version Packages pull request |
| `.changeset/` | The Changesets config and pending changesets, one per change, which become the next release's changelog entries |
| `.github/workflows/` | `ci.yml` runs the checks on every pull request and push to `main`; `release.yml` opens the Version Packages pull request and publishes to npm with provenance when it is merged |
| `.node-version` | The Node.js version CI and releases use |
| `LICENSE` | The MIT licence |

## Testing

```bash
pnpm install --frozen-lockfile
pnpm test
```

`pnpm test` checks the formatting (`pnpm format` fixes it), lints, type-checks, runs the unit tests and then the end-to-end tests, which include packing the npm package, comparing it with `install.sh`, and importing and type-checking its catalogue from a consumer. Also run those with the installer under `dash`:

```bash
pnpm test:e2e:dash
```

To run one file or folder alone:

```bash
node --test tests/e2e/install/fresh.test.ts
node --test "tests/e2e/roles/**/*.test.ts"
```

After changing `catalogue.ts`, run `pnpm catalogue`.
