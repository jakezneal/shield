import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { isFile, read, snapshot } from '../helpers/fs.ts';
import { inst, project } from '../helpers/run.ts';

const SCRIPT = '.agents/scripts/shield-memory.mjs';
const DECISIONS = '.memory/decisions.md';
const PITFALLS = '.memory/pitfalls.md';

const KEPT = `# Decisions

### 31/02/2026: Old idea

- **Decision**: Maybe.

`;
const decisions = `${KEPT}### 01/12/2026: Use pnpm

- **Decision**: pnpm only.
- **Context**: Lockfile churn.

## Template

### DD/MM/YYYY: Decision title

- **Decision**:
- **Context**:
- **Alternatives considered**:
- **Consequences**:
- **Revisit when**:
`;
const pitfalls = `# Pitfalls

Traps future agents and people should avoid. Newest first.

### 02/12/2026: Watch mode hangs

- **Symptom**: The test run never ends.
- **How to avoid it**: Pass \`--run\` in CI.
`;

function script(dir: string, ...args: string[]) {
    const r = spawnSync(process.execPath, [join(dir, SCRIPT), ...args], {
        cwd: dir,
        encoding: 'utf8',
    });
    return { code: r.status, out: r.stdout, err: r.stderr };
}

describe('Moving older logs in an installed project', () => {
    const dir = project('memory-migrate');
    const memory = join(dir, '.memory');
    let records = '';
    it('install keeps the logs', () => {
        mkdirSync(memory, { recursive: true });
        writeFileSync(join(dir, DECISIONS), decisions);
        writeFileSync(join(dir, PITFALLS), pitfalls);
        const r = inst('--project', dir, '--roles', 'engineering');
        assert.equal(r.status, 0, r.out);
        assert.equal(read(join(dir, DECISIONS)), decisions);
        assert.equal(read(join(dir, PITFALLS)), pitfalls);
    });
    it('migrate changes nothing', () => {
        const before = snapshot(memory);
        const r = script(dir, 'migrate');
        assert.equal(r.code, 0, r.err);
        assert.ok(
            r.out.startsWith(
                'Dry run: nothing written. Add --write to move these entries.\n',
            ),
        );
        assert.ok(
            r.out.includes('.memory/decisions.md: 1 to move, 1 to keep\n'),
            r.out,
        );
        assert.equal(snapshot(memory), before);
    });
    it('migrate --write moves the entries and keeps the bad date', () => {
        const r = script(dir, 'migrate', '--write');
        assert.equal(r.code, 0, r.err);
        assert.ok(r.out.startsWith('Wrote 2 records.\n'), r.out);
        assert.ok(isFile(join(dir, '.memory/records/use-pnpm.md')));
        assert.ok(isFile(join(dir, '.memory/records/watch-mode-hangs.md')));
        assert.equal(
            read(join(dir, DECISIONS)),
            `${KEPT}## Template

### DD/MM/YYYY: Decision title

- **Decision**:
- **Context**:
- **Alternatives considered**:
- **Consequences**:
- **Revisit when**:
`,
        );
        assert.ok(!isFile(join(dir, PITFALLS)));
    });
    it('check passes and list names only decisions.md', () => {
        const checked = script(dir, 'check');
        assert.equal(checked.code, 0, checked.out);
        assert.equal(checked.out, 'ok: 2 records\n');
        const listed = script(dir, 'list');
        const older = listed.out
            .split('\n')
            .filter((l) => l.startsWith('Older log'));
        assert.deepEqual(older, [
            'Older log, not yet moved into records: .memory/decisions.md (read it too)',
        ]);
        records = snapshot(memory);
    });
    it('--update leaves the records and the log as they are', () => {
        const r = inst('--project', dir, '--update');
        assert.equal(r.status, 0, r.out);
        assert.equal(snapshot(memory), records);
        assert.ok(!isFile(join(dir, PITFALLS)));
    });
});
