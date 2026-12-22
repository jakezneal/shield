import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { roleFiles } from '../helpers/catalogue.ts';
import { docsMatch, fixture } from '../helpers/docs.ts';
import { files, grep, isDir, isFile, lines, read } from '../helpers/fs.ts';
import { inst, project } from '../helpers/run.ts';

const MANIFEST = '.agents/shield.manifest';
const TEMPLATE = '.memory/templates/memory-record.md';
const SCRIPT = '.agents/scripts/shield-memory.mjs';
const LOGS = ['.memory/decisions.md', '.memory/pitfalls.md'];
const KEYS = [
    'schema_version',
    'id',
    'type',
    'title',
    'aliases',
    'summary',
    'status',
    'priority',
    'created',
    'updated',
    'last_verified',
    'tags',
    'applies_to',
    'related',
    'supersedes',
    'superseded_by',
];

const listed = (dir: string, file: string) =>
    lines(read(join(dir, MANIFEST))).some((l) => l.endsWith(`  ${file}`));

function script(dir: string, ...args: string[]) {
    const r = spawnSync(process.execPath, [join(dir, SCRIPT), ...args], {
        cwd: dir,
        encoding: 'utf8',
    });
    return { code: r.status, out: r.stdout, err: r.stderr };
}

const succeeds = (dir: string, ...args: string[]) => {
    const r = inst('--project', dir, ...args);
    assert.equal(r.status, 0, r.out);
};

describe('Memory records install with the software roles', () => {
    for (const [roles, wanted] of [
        ['engineering', true],
        ['product-manager', true],
        ['venture', false],
    ] satisfies [string, boolean][]) {
        it(`--roles ${roles} ${wanted ? 'installs' : "doesn't install"} the template and script`, () => {
            const dir = fixture(roles);
            for (const f of [TEMPLATE, SCRIPT]) {
                assert.equal(isFile(join(dir, f)), wanted, f);
                assert.equal(listed(dir, f), wanted, f);
            }
        });
        it(`--roles ${roles} seeds no older logs`, () => {
            const dir = fixture(roles);
            for (const f of LOGS) assert.ok(!isFile(join(dir, f)), f);
        });
    }
    it("the template's frontmatter holds every key, in order", () => {
        const text = read(join(fixture('engineering'), TEMPLATE));
        const front = text.split('---\n')[1] ?? '';
        assert.deepEqual(
            lines(front).map((l) => l.split(':')[0]),
            KEYS,
        );
        for (const line of [
            'id: "{{title}}"',
            'aliases: []',
            'created: "{{date:YYYY-MM-DD}}"',
            'updated: "{{date:YYYY-MM-DD}}"',
        ])
            assert.ok(lines(front).includes(line), line);
        for (const section of [
            '## Decision',
            '## Revisit when',
            '## Symptom',
            '## How to check',
            '## Details',
            '## Why',
        ])
            assert.ok(text.includes(`\n${section}\n`), section);
    });
});

const fill = (template: string, id: string) =>
    template
        .replaceAll('{{title}}', id)
        .replaceAll('{{date:YYYY-MM-DD}}', '2026-12-22')
        .replace(/<!--\n[\s\S]*?\n-->\n\n/, '');

describe('A record from the installed template', () => {
    const dir = fixture('engineering');
    const copy = project('memory-records-filled');
    it('passes check and appears in list', () => {
        succeeds(copy, '--roles', 'engineering');
        const filled = fill(read(join(dir, TEMPLATE)), 'use-pnpm')
            .replace('title: Short title', 'title: Use pnpm')
            .replace('aliases: []', 'aliases: ["Use pnpm"]');
        assert.ok(!filled.includes('Copy this file'));
        mkdirSync(join(copy, '.memory/records'), { recursive: true });
        writeFileSync(join(copy, '.memory/records/use-pnpm.md'), filled);
        const checked = script(copy, 'check');
        assert.equal(checked.code, 0, checked.out + checked.err);
        assert.equal(checked.out, 'ok: 1 records\n');
        const listedRows = script(copy, 'list');
        assert.equal(listedRows.code, 0, listedRows.err);
        assert.equal(lines(listedRows.out).length, 2, listedRows.out);
        assert.ok(listedRows.out.includes('use-pnpm\tdecision\tactive'));
    });
    it('fails check with its variables left in', () => {
        const unfilled = read(join(dir, TEMPLATE))
            .replace('title: Short title', 'title: Use pnpm')
            .replace(/<!--\n[\s\S]*?\n-->\n\n/, '');
        const other = project('memory-records-unfilled');
        succeeds(other, '--roles', 'engineering');
        mkdirSync(join(other, '.memory/records'), { recursive: true });
        writeFileSync(join(other, '.memory/records/use-pnpm.md'), unfilled);
        const checked = script(other, 'check');
        assert.equal(checked.code, 1, checked.out + checked.err);
        for (const problem of [
            "id {{title}} isn't kebab-case",
            "created {{date:YYYY-MM-DD}} isn't a real YYYY-MM-DD date",
        ])
            assert.ok(checked.out.includes(problem), checked.out);
    });
});

describe('recall from the installed script', () => {
    it('finds a record by the path a plan names', () => {
        const dir = fixture('engineering');
        const copy = project('memory-records-recall');
        succeeds(copy, '--roles', 'engineering');
        const record = fill(read(join(dir, TEMPLATE)), 'api-errors')
            .replace('title: Short title', 'title: Error shape')
            .replace('applies_to: []', 'applies_to: [src/api]');
        mkdirSync(join(copy, '.memory/records'), { recursive: true });
        writeFileSync(join(copy, '.memory/records/api-errors.md'), record);
        const run = '.shield/runs/2026-12-11-users';
        mkdirSync(join(copy, run), { recursive: true });
        writeFileSync(
            join(copy, run, 'plan.md'),
            '## Steps\n\n1. Change `src/api/users.ts`.\n',
        );
        const r = script(copy, 'recall', '--role', 'developer', '--run', run);
        assert.equal(r.code, 0, r.err);
        const row = lines(r.out).find((l) => l.startsWith('api-errors\t'));
        assert.ok(row?.endsWith('\tpath src/api'), r.out);
    });
    it("every tool's developer agent names its recall command", () => {
        const dir = fixture('engineering');
        for (const f of roleFiles('developer'))
            assert.ok(
                read(join(dir, f)).includes('recall --role developer'),
                f,
            );
    });
});

describe('Role ids in the memory script', () => {
    it('only its strategy keys escape the missing-role check', () => {
        const dir = project('memory-records-role-ids');
        succeeds(dir, '--roles', 'architect');
        assert.ok(docsMatch(dir));
        appendFileSync(join(dir, SCRIPT), '// ask the developer\n');
        assert.ok(!docsMatch(dir));
    });
});

describe('Older logs are left alone', () => {
    const dir = project('memory-records-older');
    const decisions =
        '# Decisions\n\n### 01/12/2026: Use pnpm\n\n- **Decision**: pnpm only.\n';
    const pitfalls =
        '# Pitfalls\n\nTraps future agents and people should avoid. Newest first.\n\n## Template\n\n### DD/MM/YYYY: Pitfall title\n\n- **Symptom**:\n- **Cause**:\n- **How to avoid it**:\n- **How to check**:\n';
    const unchanged = () => {
        assert.equal(read(join(dir, LOGS[0]!)), decisions);
        assert.equal(read(join(dir, LOGS[1]!)), pitfalls);
        for (const f of LOGS) assert.ok(!listed(dir, f), `${f} is listed`);
    };
    it('install keeps them byte for byte', () => {
        mkdirSync(join(dir, '.memory'), { recursive: true });
        writeFileSync(join(dir, LOGS[0]!), decisions);
        writeFileSync(join(dir, LOGS[1]!), pitfalls);
        succeeds(dir, '--roles', 'architect,developer');
        unchanged();
    });
    it('list names only the log with entries', () => {
        const r = script(dir, 'list');
        assert.equal(
            r.out,
            'No records.\nOlder log, not yet moved into records: .memory/decisions.md (read it too)\n',
        );
    });
    it('--update keeps them', () => {
        succeeds(dir, '--update');
        unchanged();
    });
    it('--add-roles keeps them', () => {
        succeeds(dir, '--add-roles', 'reviewer');
        unchanged();
    });
    it('--uninstall keeps them', () => {
        succeeds(dir, '--uninstall');
        assert.equal(read(join(dir, LOGS[0]!)), decisions);
        assert.equal(read(join(dir, LOGS[1]!)), pitfalls);
        assert.ok(!isDir(join(dir, '.agents')));
    });
});

describe('Where the older logs are named', () => {
    it('only the memory guide, handoffs, Dispatcher and script name them', () => {
        const dir = fixture('all');
        const naming = files(dir).filter((f) =>
            grep(join(dir, f), /decisions\.md|pitfalls\.md/),
        );
        assert.deepEqual(naming, [
            '.agents/dispatcher.md',
            '.agents/handoffs.md',
            SCRIPT,
            '.memory/README.md',
        ]);
    });
});
