import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import {
    mkdirSync,
    mkdtempSync,
    realpathSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, describe, it } from 'node:test';

const SCRIPT = resolve(
    import.meta.dirname,
    '../../.agents/scripts/shield-memory.mjs',
);

const work = realpathSync(mkdtempSync(join(tmpdir(), 'shield-memory-')));
after(() => rmSync(work, { recursive: true, force: true }));

interface Result {
    code: number;
    out: string;
    err: string;
}

function run(
    dir: string,
    args: string[],
    env: Record<string, string> = {},
): Promise<Result> {
    return new Promise((done) => {
        execFile(
            process.execPath,
            [SCRIPT, ...args],
            {
                cwd: dir,
                timeout: 15_000,
                maxBuffer: 16 * 1024 * 1024,
                env: { PATH: process.env.PATH ?? '', ...env },
            },
            (error, out, err) =>
                done({
                    code:
                        error === null
                            ? 0
                            : typeof error.code === 'number'
                              ? error.code
                              : 1,
                    out,
                    err,
                }),
        );
    });
}

let count = 0;
/** A project holding the given files, by path from its root. */
function project(files: Record<string, string> = {}): string {
    count += 1;
    const dir = join(work, `p${count}`);
    mkdirSync(dir);
    for (const [path, text] of Object.entries(files)) {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), text);
    }
    return dir;
}

const BASE: Record<string, string> = {
    schema_version: '1',
    id: '',
    type: 'decision',
    title: 'Title',
    summary: 'Summary.',
    status: 'active',
    priority: 'normal',
    created: '2026-12-01',
    updated: '2026-12-01',
    last_verified: '',
    tags: '[]',
    applies_to: '[]',
    related: '[]',
    supersedes: '[]',
    superseded_by: '',
};

/** A record's text; a field set to undefined is left out. */
function rec(
    id: string,
    fields: Record<string, string | undefined> = {},
    body = '# Title\n',
): string {
    const lines = Object.entries({ ...BASE, id, ...fields }).flatMap(
        ([key, value]) =>
            value === undefined
                ? []
                : [value === '' ? `${key}:` : `${key}: ${value}`],
    );
    return `---\n${lines.join('\n')}\n---\n${body}`;
}

/** The project files for these records, by id. */
function records(
    all: Record<string, Record<string, string | undefined>>,
): Record<string, string> {
    return Object.fromEntries(
        Object.entries(all).map(([id, fields]) => [
            `.memory/records/${id}.md`,
            rec(id, fields),
        ]),
    );
}

const HEADER = 'id\ttype\tstatus\tpriority\tupdated\ttitle\tsummary';
const rows = (out: string): string[] =>
    out.split('\n').filter((l) => l !== '' && l !== HEADER);
const ids = (out: string): string[] =>
    rows(out)
        .filter((l) => l.includes('\t'))
        .map((l) => l.split('\t')[0] ?? '');

// The blank logs 0.28.0 seeded, kept here since the seeds are gone.
const BLANK_DECISIONS = `# Decisions

Durable project decisions and why they were made. Newest first.

## Template

### DD/MM/YYYY: Decision title

- **Decision**:
- **Context**:
- **Alternatives considered**:
- **Consequences**:
- **Revisit when**:
`;
const BLANK_PITFALLS = `# Pitfalls

Traps future agents and people should avoid. Newest first.

## Template

### DD/MM/YYYY: Pitfall title

- **Symptom**:
- **Cause**:
- **How to avoid it**:
- **How to check**:
`;
const OLDER = (name: string) =>
    `Older log, not yet moved into records: .memory/${name} (read it too)`;
const TEXT_ONLY = (name: string) =>
    `Older log, nothing left to move, only text outside entries: .memory/${name} (read it too)`;

describe('list', () => {
    it('prints No records. with no folder', async () => {
        const r = await run(project(), ['list']);
        assert.equal(r.code, 0, r.err);
        assert.equal(r.out, 'No records.\n');
    });
    it('prints No records. with an empty folder', async () => {
        const dir = project();
        mkdirSync(join(dir, '.memory/records'), { recursive: true });
        const r = await run(dir, ['list']);
        assert.equal(r.code, 0, r.err);
        assert.equal(r.out, 'No records.\n');
    });
    it('prints a header and one tab-separated row per record', async () => {
        const dir = project(
            records({
                'use-pnpm': {
                    type: 'convention',
                    title: 'Use pnpm',
                    summary: 'Install with pnpm only.',
                    updated: '2026-12-11',
                },
            }),
        );
        const r = await run(dir, ['list']);
        assert.equal(r.code, 0, r.err);
        assert.equal(
            r.out,
            `${HEADER}\nuse-pnpm\tconvention\tactive\tnormal\t2026-12-11\tUse pnpm\tInstall with pnpm only.\n`,
        );
    });
    it('sorts by priority, then newest updated, then id', async () => {
        const dir = project(
            records({
                'low-one': { priority: 'low', updated: '2026-12-10' },
                'normal-old': { updated: '2026-12-02' },
                'normal-b': { updated: '2026-12-05' },
                'normal-a': { updated: '2026-12-05' },
                'critical-one': { priority: 'critical' },
                'high-one': { priority: 'high' },
            }),
        );
        const r = await run(dir, ['list']);
        assert.deepEqual(ids(r.out), [
            'critical-one',
            'high-one',
            'normal-a',
            'normal-b',
            'normal-old',
            'low-one',
        ]);
    });
    const statuses = {
        'is-active': {},
        'is-draft': { status: 'draft' },
        'is-archived': { status: 'archived' },
        'is-old': { status: 'superseded', superseded_by: 'is-active' },
    };
    it('shows only active records by default', async () => {
        const r = await run(project(records(statuses)), ['list']);
        assert.deepEqual(ids(r.out), ['is-active']);
    });
    it('--all shows every status', async () => {
        const r = await run(project(records(statuses)), ['list', '--all']);
        assert.deepEqual(ids(r.out).sort(), [
            'is-active',
            'is-archived',
            'is-draft',
            'is-old',
        ]);
    });
    it('--status shows one status', async () => {
        const r = await run(project(records(statuses)), [
            'list',
            '--status',
            'draft',
        ]);
        assert.deepEqual(ids(r.out), ['is-draft']);
    });
    it('--type and --tag filter', async () => {
        const dir = project(
            records({
                'a-decision': { tags: '[build, ci]' },
                'a-pitfall': { type: 'pitfall', tags: '[ci]' },
                'a-convention': { type: 'convention' },
            }),
        );
        assert.deepEqual(
            ids((await run(dir, ['list', '--type', 'pitfall'])).out),
            ['a-pitfall'],
        );
        assert.deepEqual(
            ids((await run(dir, ['list', '--tag', 'ci'])).out).sort(),
            ['a-decision', 'a-pitfall'],
        );
        assert.deepEqual(
            ids((await run(dir, ['list', '--tag', 'build'])).out),
            ['a-decision'],
        );
    });
    it('--path matches both ways, keeps empty applies_to and ignores ./', async () => {
        const dir = project(
            records({
                everywhere: {},
                'in-src': { applies_to: '[src]' },
                'in-src-api': { applies_to: '["./src/api/routes"]' },
                'in-docs': { applies_to: '[docs]' },
                'in-srcx': { applies_to: '[srcx]' },
            }),
        );
        const at = async (path: string) =>
            ids((await run(dir, ['list', '--path', path])).out).sort();
        assert.deepEqual(await at('src/api'), [
            'everywhere',
            'in-src',
            'in-src-api',
        ]);
        assert.deepEqual(await at('./src/api/'), [
            'everywhere',
            'in-src',
            'in-src-api',
        ]);
        assert.deepEqual(await at('docs/guide.md'), ['everywhere', 'in-docs']);
    });
    it('--path . and an applies_to of . mean the whole project', async () => {
        const dir = project(
            records({
                everywhere: {},
                'at-root': { applies_to: '[.]' },
                'in-src': { applies_to: '[src]' },
            }),
        );
        for (const path of ['.', './'])
            assert.deepEqual(
                ids((await run(dir, ['list', '--path', path])).out).sort(),
                ['at-root', 'everywhere', 'in-src'],
            );
        assert.deepEqual(
            ids((await run(dir, ['list', '--path', 'docs'])).out).sort(),
            ['at-root', 'everywhere'],
        );
    });
    it('block lists and flow lists give the same row', async () => {
        const flow = rec('a-record', { tags: '[ci, "build"]' });
        const block = rec('a-record', { tags: '\n  - ci\n  - "build"' });
        const one = await run(
            project({ '.memory/records/a-record.md': flow }),
            ['list', '--tag', 'build'],
        );
        const two = await run(
            project({ '.memory/records/a-record.md': block }),
            ['list', '--tag', 'build'],
        );
        assert.equal(one.out, two.out);
        assert.deepEqual(ids(two.out), ['a-record']);
    });
    it('names an older decisions.md with entries', async () => {
        const dir = project({
            '.memory/decisions.md': `${BLANK_DECISIONS}\n### 01/12/2026: Use pnpm\n\n- **Decision**: pnpm only.\n`,
            '.memory/pitfalls.md': BLANK_PITFALLS,
        });
        const r = await run(dir, ['list']);
        assert.equal(r.code, 0, r.err);
        assert.equal(r.out, `No records.\n${OLDER('decisions.md')}\n`);
    });
    it('names an older log after the rows', async () => {
        const dir = project({
            ...records({ 'a-record': {} }),
            '.memory/pitfalls.md': '# Pitfalls\n\nTabs break the build.\n',
        });
        const r = await run(dir, ['list']);
        assert.equal(
            r.out.trimEnd().split('\n').at(-1),
            TEXT_ONLY('pitfalls.md'),
        );
        assert.deepEqual(ids(r.out), ['a-record']);
    });
    it("is silent for 0.28.0's blank logs, with CRLF too", async () => {
        const dir = project({
            '.memory/decisions.md': BLANK_DECISIONS,
            '.memory/pitfalls.md': `\uFEFF${BLANK_PITFALLS.replace(/\n/g, '\r\n')}`,
        });
        const r = await run(dir, ['list']);
        assert.equal(r.out, 'No records.\n');
    });
    it('names a blank log whose title was edited', async () => {
        const dir = project({
            '.memory/decisions.md': BLANK_DECISIONS.replace(
                '# Decisions',
                '# Project decisions',
            ),
        });
        const r = await run(dir, ['list']);
        assert.equal(r.out, `No records.\n${TEXT_ONLY('decisions.md')}\n`);
    });
    it('names a log whose template section was replaced by prose', async () => {
        const dir = project({
            '.memory/decisions.md':
                '# Decisions\n\nDurable project decisions and why they were made. Newest first.\n\nWe deploy on Fridays.\n',
        });
        const r = await run(dir, ['list']);
        assert.ok(r.out.includes(TEXT_ONLY('decisions.md')), r.out);
    });
    it('names a log with text outside entries and an entry it cannot move as not yet moved', async () => {
        const dir = project({
            '.memory/decisions.md':
                '# Decisions\n\nOur intro.\n\n### 31/02/2026: Not a real date\n\n- **Decision**: kept.\n',
        });
        const r = await run(dir, ['list']);
        assert.ok(r.out.includes(OLDER('decisions.md')), r.out);
    });
    it('names a symlinked log as not yet moved', async () => {
        const dir = project({ 'elsewhere.md': 'Just text.\n' });
        mkdirSync(join(dir, '.memory'));
        symlinkSync(
            join(dir, 'elsewhere.md'),
            join(dir, '.memory/pitfalls.md'),
        );
        const r = await run(dir, ['list']);
        assert.equal(r.out, `No records.\n${OLDER('pitfalls.md')}\n`);
    });
    it('names a log that keeps its template but adds entries before it', async () => {
        const dir = project({
            '.memory/pitfalls.md': BLANK_PITFALLS.replace(
                '## Template',
                '## 01/12/2026: Tabs\n\nTabs break the build.\n\n## Template',
            ),
        });
        const r = await run(dir, ['list']);
        assert.ok(r.out.includes(OLDER('pitfalls.md')), r.out);
    });
    it('never reads symlinks, subfolders, other files or nested .memory folders', async () => {
        const secret = 'SENTINEL-not-to-be-read';
        const dir = project({
            'outside.md': rec('outside', { summary: secret }),
            '.memory/records/sub/inner.md': rec('inner', { summary: secret }),
            '.memory/records/notes.txt': rec('notes', { summary: secret }),
            'clients/x/.memory/contacts.md': `${secret}\n`,
            'clients/x/.memory/records/y.md': rec('y', { summary: secret }),
            ...records({ 'a-record': {} }),
        });
        symlinkSync(
            join(dir, 'outside.md'),
            join(dir, '.memory/records/linked.md'),
        );
        for (const args of [['list', '--all'], ['check'], ['get', 'linked']]) {
            const r = await run(dir, args);
            assert.ok(!r.out.includes(secret), r.out);
            assert.ok(!r.err.includes(secret), r.err);
        }
        assert.deepEqual(ids((await run(dir, ['list'])).out), ['a-record']);
        assert.equal((await run(dir, ['check'])).out, 'ok: 1 records\n');
    });
    it('skips a malformed record with an Unreadable line', async () => {
        const dir = project({
            ...records({ 'a-record': {} }),
            '.memory/records/broken.md': 'no frontmatter\n',
        });
        const r = await run(dir, ['list']);
        assert.equal(r.code, 0, r.err);
        assert.deepEqual(ids(r.out), ['a-record']);
        assert.ok(
            r.out.includes('Unreadable, run check: .memory/records/broken.md'),
            r.out,
        );
    });
    it('names records with an unknown type, status or priority as unreadable', async () => {
        const dir = project(
            records({
                'a-record': {},
                'bad-type': { type: 'feature' },
                'bad-status': { status: 'done' },
                'bad-priority': { priority: 'urgent' },
            }),
        );
        const r = await run(dir, ['list', '--all']);
        assert.equal(r.code, 0, r.err);
        assert.deepEqual(ids(r.out), ['a-record']);
        assert.ok(
            r.out.includes(
                'Unreadable, run check: .memory/records/bad-priority.md, .memory/records/bad-status.md, .memory/records/bad-type.md',
            ),
            r.out,
        );
    });
    it('names the first few unreadable records and counts the rest', async () => {
        const broken: Record<string, string> = {};
        for (let i = 0; i < 200; i += 1)
            broken[`.memory/records/broken-${String(i).padStart(3, '0')}.md`] =
                'no frontmatter\n';
        const r = await run(project(broken), ['list'], {
            SHIELD_MEMORY_MAX_BYTES: '1000',
        });
        assert.equal(r.code, 0, r.err);
        assert.ok(Buffer.byteLength(r.out) <= 1000, String(r.out.length));
        assert.equal(
            r.out,
            'No records.\nUnreadable, run check: .memory/records/broken-000.md, .memory/records/broken-001.md, .memory/records/broken-002.md, .memory/records/broken-003.md, .memory/records/broken-004.md and 195 more\n',
        );
    });
    const tail = (cut: number) =>
        `… ${cut} more (get them, or narrow with --type, --tag or --path): `;
    it('cuts long output and names the rows it cut', async () => {
        const many: Record<string, Record<string, string>> = {};
        for (let i = 0; i < 40; i += 1)
            many[`record-${String(i).padStart(2, '0')}`] = {
                summary: 'A summary that takes up a fair bit of room.',
            };
        const all = Object.keys(many);
        const r = await run(project(records(many)), ['list'], {
            SHIELD_MEMORY_MAX_BYTES: '1000',
        });
        assert.equal(r.code, 0, r.err);
        assert.ok(Buffer.byteLength(r.out) <= 1000, String(r.out.length));
        const shown = ids(r.out).length;
        assert.ok(shown > 0 && shown < 40, String(shown));
        assert.equal(
            r.out.trimEnd().split('\n').at(-1),
            `${tail(40 - shown)}${all.slice(shown).join(', ')}`,
        );
    });
    it('shows or names every one of 150 records within 25,000 bytes', async () => {
        const many: Record<string, Record<string, string>> = {};
        for (let i = 0; i < 150; i += 1)
            many[
                `a-record-with-a-fairly-long-id-${String(i).padStart(3, '0')}`
            ] = { summary: `"${'A summary that takes up room. '.repeat(6)}"` };
        const all = Object.keys(many);
        const r = await run(project(records(many)), ['list']);
        assert.equal(r.code, 0, r.err);
        assert.ok(Buffer.byteLength(r.out) <= 25_000);
        const shown = ids(r.out).length;
        assert.ok(shown > 0 && shown < 150, String(shown));
        assert.equal(
            r.out.trimEnd().split('\n').at(-1),
            `${tail(150 - shown)}${all.slice(shown).join(', ')}`,
        );
    });
    it('names some cut rows and counts the rest under a lower cap', async () => {
        const many: Record<string, Record<string, string>> = {};
        for (let i = 0; i < 150; i += 1)
            many[
                `a-record-with-a-fairly-long-id-${String(i).padStart(3, '0')}`
            ] = { summary: 'A summary.' };
        const all = Object.keys(many);
        const r = await run(project(records(many)), ['list'], {
            SHIELD_MEMORY_MAX_BYTES: '2000',
        });
        assert.equal(r.code, 0, r.err);
        assert.ok(Buffer.byteLength(r.out) <= 2000, String(r.out.length));
        const shown = ids(r.out).length;
        const last = r.out.trimEnd().split('\n').at(-1) ?? '';
        assert.ok(last.startsWith(tail(150 - shown)), last);
        const partial = / and (\d+) more$/.exec(last);
        assert.ok(partial !== null, last);
        const named = last
            .slice(tail(150 - shown).length, partial.index)
            .split(', ');
        assert.deepEqual(named, all.slice(shown, shown + named.length));
        assert.equal(shown + named.length + Number(partial[1]), 150);
        const tiny = await run(project(records(many)), ['list'], {
            SHIELD_MEMORY_MAX_BYTES: '120',
        });
        assert.match(
            tiny.out.trimEnd().split('\n').at(-1) ?? '',
            /^… \d+ more; narrow with --type, --tag or --path$/,
        );
    });
    it('reads records with a BOM and CRLF line endings', async () => {
        const text = `\uFEFF${rec('a-record', { tags: '\n  - ci' }).replace(/\n/g, '\r\n')}`;
        const dir = project({ '.memory/records/a-record.md': text });
        const r = await run(dir, ['list', '--tag', 'ci']);
        assert.deepEqual(ids(r.out), ['a-record']);
        assert.equal((await run(dir, ['check'])).out, 'ok: 1 records\n');
    });
    it('keeps tabs and line breaks out of a row', async () => {
        const dir = project(records({ 'a-record': { title: '"Tab\\there"' } }));
        const r = await run(dir, ['list']);
        assert.equal(rows(r.out)[0]?.split('\t').length, 7);
    });
    for (const args of [
        ['list', '--status'],
        ['list', '--status', 'gone'],
        ['list', '--all', '--status', 'draft'],
        ['list', '--colour'],
        ['list', 'extra'],
    ]) {
        it(`refuses ${args.join(' ')} with the usage`, async () => {
            const r = await run(project(), args);
            assert.equal(r.code, 2);
            assert.ok(r.err.includes('Usage:'), r.err);
        });
    }
});

describe('get', () => {
    const files = {
        ...records({ 'first-one': {}, 'second-one': {} }),
    };
    it('prints one record after its path', async () => {
        const r = await run(project(files), ['get', 'first-one']);
        assert.equal(r.code, 0, r.err);
        assert.equal(
            r.out,
            `==> .memory/records/first-one.md <==\n${rec('first-one')}`,
        );
    });
    it('prints several records, each after its path', async () => {
        const r = await run(project(files), [
            'get',
            'first-one',
            '[[second-one]]',
        ]);
        assert.equal(r.code, 0, r.err);
        assert.equal(
            r.out,
            `==> .memory/records/first-one.md <==\n${rec('first-one')}\n==> .memory/records/second-one.md <==\n${rec('second-one')}`,
        );
    });
    for (const bad of ['../x', 'a/b', 'Bad_Id', '']) {
        it(`refuses ${JSON.stringify(bad)} and prints nothing`, async () => {
            const dir = project({
                ...files,
                '.memory/x.md': 'SENTINEL\n',
                '.memory/records/a/b.md': 'SENTINEL\n',
            });
            const r = await run(dir, ['get', 'first-one', bad]);
            assert.equal(r.code, 1);
            assert.equal(r.out, '');
            assert.ok(r.err.includes("isn't a record id"), r.err);
        });
    }
    it('prints the records it found, then fails for a missing one', async () => {
        const r = await run(project(files), ['get', 'first-one', 'gone']);
        assert.equal(r.code, 1);
        assert.ok(r.out.startsWith('==> .memory/records/first-one.md <=='));
        assert.ok(r.err.includes('not found: .memory/records/gone.md'), r.err);
    });
    it('cuts a long record with a note', async () => {
        const dir = project({
            '.memory/records/long-one.md': rec(
                'long-one',
                {},
                `# Long\n\n${'word '.repeat(2000)}\n`,
            ),
        });
        const r = await run(dir, ['get', 'long-one'], {
            SHIELD_MEMORY_MAX_BYTES: '500',
        });
        assert.equal(r.code, 0, r.err);
        assert.ok(Buffer.byteLength(r.out) < 800, String(r.out.length));
        assert.ok(
            r.out.includes(
                '… cut at 500 bytes; open the file to read the rest',
            ),
            r.out,
        );
    });
    it('needs an id', async () => {
        const r = await run(project(), ['get']);
        assert.equal(r.code, 2);
        assert.ok(r.err.includes('Usage:'), r.err);
    });
});

describe('check', () => {
    it('passes a valid set of linked records', async () => {
        const dir = project(
            records({
                'new-way': {
                    supersedes: '["[[old-way]]"]',
                    related: '\n  - "[[other]]"',
                },
                'old-way': {
                    status: 'superseded',
                    superseded_by: '"[[new-way]]"',
                    last_verified: '2026-12-05',
                },
                other: {
                    type: 'knowledge',
                    tags: '[ci, build-tools]',
                    applies_to: '[src/api, ./docs]',
                    aliases: '[Other]',
                    related: '[new-way]',
                },
            }),
        );
        const r = await run(dir, ['check']);
        assert.equal(r.err, '');
        assert.equal(r.out, 'ok: 3 records\n');
        assert.equal(r.code, 0);
    });
    it('passes quoted values that start with a symbol or end with a colon', async () => {
        const dir = project(
            records({
                quoted: {
                    title: '"Ends with colon:"',
                    summary:
                        '"`pnpm test` reads the git index, @scope/pkg, #12"',
                },
            }),
        );
        const r = await run(dir, ['check']);
        assert.equal(r.out, 'ok: 1 records\n');
        assert.ok(
            (await run(dir, ['list'])).out.includes(
                '`pnpm test` reads the git index, @scope/pkg, #12',
            ),
        );
    });
    it('passes aliases written as a block list with a quoted colon', async () => {
        const dir = project(
            records({
                'use-pnpm': {
                    aliases: '\n  - "Use pnpm: the only manager"\n  - pnpm',
                },
            }),
        );
        const r = await run(dir, ['check']);
        assert.equal(r.err, '');
        assert.equal(r.out, 'ok: 1 records\n');
        assert.equal(r.code, 0);
    });
    it('passes no records', async () => {
        const r = await run(project(), ['check']);
        assert.equal(r.out, 'ok: 0 records\n');
        assert.equal(r.code, 0);
    });

    const at = (id: string) => `.memory/records/${id}.md: `;
    const problems: [string, Record<string, string>, string][] = [
        [
            'no frontmatter',
            { '.memory/records/a.md': '# A\n' },
            `${at('a')}missing frontmatter`,
        ],
        [
            'unclosed frontmatter',
            { '.memory/records/a.md': '---\nid: a\n# A\n' },
            `${at('a')}unclosed frontmatter`,
        ],
        [
            'a nested map',
            { '.memory/records/a.md': rec('a', { tags: '\n  one: two' }) },
            `${at('a')}line 13: nested maps aren't supported`,
        ],
        [
            'a flow map',
            { '.memory/records/a.md': rec('a', { tags: '{ one: two }' }) },
            `${at('a')}line 12: nested maps aren't supported`,
        ],
        [
            'a block scalar',
            { '.memory/records/a.md': rec('a', { summary: '|' }) },
            `${at('a')}line 6: block scalars (| or >) aren't supported`,
        ],
        [
            'a folded scalar',
            { '.memory/records/a.md': rec('a', { summary: '>-' }) },
            `${at('a')}line 6: block scalars (| or >) aren't supported`,
        ],
        ...['`', '@', '&', '*', '!', '%', '?'].map(
            (c): [string, Record<string, string>, string] => [
                `a plain value starting with ${c}`,
                {
                    '.memory/records/a.md': rec('a', {
                        summary: `${c}x is pinned`,
                    }),
                },
                `${at('a')}line 6: quote a value that starts with "${c}"`,
            ],
        ),
        [
            'a plain value starting with "- "',
            { '.memory/records/a.md': rec('a', { title: '- Title' }) },
            `${at('a')}line 5: quote a value that starts with "- "`,
        ],
        ...[
            ['-', '-'],
            [', foo', ','],
            ['] foo', ']'],
            ['} foo', '}'],
        ].map(([summary, c]): [string, Record<string, string>, string] => [
            `a plain value ${JSON.stringify(summary)}`,
            { '.memory/records/a.md': rec('a', { summary }) },
            `${at('a')}line 6: quote a value that starts with "${c}"`,
        ]),
        [
            'a plain value ending with a colon',
            { '.memory/records/a.md': rec('a', { title: 'Ends with colon:' }) },
            `${at('a')}line 5: quote a value that ends with ":"`,
        ],
        [
            'a plain list item starting with a backtick',
            { '.memory/records/a.md': rec('a', { tags: '\n  - `ci`' }) },
            `${at('a')}line 13: quote a value that starts with "\`"`,
        ],
        [
            'an unquoted link',
            {
                '.memory/records/a.md': rec('a', { superseded_by: '[[b]]' }),
            },
            `${at('a')}line 16: quote links, as "[[id]]"`,
        ],
        [
            'an unquoted link in a block list',
            {
                '.memory/records/a.md': rec('a', { related: '\n  - [[b]]' }),
            },
            `${at('a')}line 15: quote links, as "[[id]]"`,
        ],
        [
            'a missing key',
            { '.memory/records/a.md': rec('a', { summary: undefined }) },
            `${at('a')}missing summary`,
        ],
        [
            'another schema version',
            { '.memory/records/a.md': rec('a', { schema_version: '2' }) },
            `${at('a')}schema_version must be 1`,
        ],
        [
            'an id that is not kebab-case',
            { '.memory/records/a.md': rec('Bad_Id') },
            `${at('a')}id Bad_Id isn't kebab-case`,
        ],
        [
            'an id that is not the filename',
            { '.memory/records/a.md': rec('b') },
            `${at('a')}id b doesn't match the filename`,
        ],
        [
            'an unknown type',
            { '.memory/records/a.md': rec('a', { type: 'feature' }) },
            `${at('a')}type feature isn't one of decision, pitfall, architecture, convention, knowledge`,
        ],
        [
            'an unknown status',
            { '.memory/records/a.md': rec('a', { status: 'done' }) },
            `${at('a')}status done isn't one of draft, active, superseded, archived`,
        ],
        [
            'an unknown priority',
            { '.memory/records/a.md': rec('a', { priority: 'urgent' }) },
            `${at('a')}priority urgent isn't one of critical, high, normal, low`,
        ],
        [
            'a date that is not a real date',
            { '.memory/records/a.md': rec('a', { created: '2026-02-30' }) },
            `${at('a')}created 2026-02-30 isn't a real YYYY-MM-DD date`,
        ],
        [
            'a date in another format',
            { '.memory/records/a.md': rec('a', { updated: '11/12/2026' }) },
            `${at('a')}updated 11/12/2026 isn't a real YYYY-MM-DD date`,
        ],
        [
            'a bad last_verified',
            {
                '.memory/records/a.md': rec('a', {
                    last_verified: 'YYYY-MM-DD',
                }),
            },
            `${at('a')}last_verified YYYY-MM-DD isn't a real YYYY-MM-DD date`,
        ],
        [
            'updated before created',
            {
                '.memory/records/a.md': rec('a', {
                    created: '2026-12-05',
                    updated: '2026-12-01',
                }),
            },
            `${at('a')}updated is earlier than created`,
        ],
        [
            'an empty title',
            { '.memory/records/a.md': rec('a', { title: '' }) },
            `${at('a')}title is empty`,
        ],
        [
            'an empty summary',
            { '.memory/records/a.md': rec('a', { summary: '""' }) },
            `${at('a')}summary is empty`,
        ],
        [
            'a summary of two lines',
            { '.memory/records/a.md': rec('a', { summary: '"One.\\nTwo."' }) },
            `${at('a')}summary isn't one line`,
        ],
        [
            'a long summary',
            { '.memory/records/a.md': rec('a', { summary: 'x'.repeat(201) }) },
            `${at('a')}summary is over 200 characters`,
        ],
        [
            'a tag that is not kebab-case',
            { '.memory/records/a.md': rec('a', { tags: '[ok, Not_Ok]' }) },
            `${at('a')}tag Not_Ok isn't lowercase kebab-case`,
        ],
        [
            'an absolute applies_to',
            { '.memory/records/a.md': rec('a', { applies_to: '[/etc]' }) },
            `${at('a')}applies_to /etc must be a relative path without ..`,
        ],
        [
            'an applies_to with ..',
            {
                '.memory/records/a.md': rec('a', { applies_to: '[src/../..]' }),
            },
            `${at('a')}applies_to src/../.. must be a relative path without ..`,
        ],
        [
            'a related link to no record',
            { '.memory/records/a.md': rec('a', { related: '["[[gone]]"]' }) },
            `${at('a')}related gone names no record`,
        ],
        [
            'a supersedes link to no record',
            { '.memory/records/a.md': rec('a', { supersedes: '[gone]' }) },
            `${at('a')}supersedes gone names no record`,
        ],
        [
            'superseded without superseded_by',
            { '.memory/records/a.md': rec('a', { status: 'superseded' }) },
            `${at('a')}status is superseded but superseded_by is empty`,
        ],
        [
            'superseded_by without superseded',
            {
                ...records({
                    a: { superseded_by: 'b' },
                    b: { supersedes: '[a]' },
                }),
            },
            `${at('a')}superseded_by is set but status isn't superseded`,
        ],
        [
            'superseded_by a record that does not list it',
            {
                ...records({
                    a: { status: 'superseded', superseded_by: 'b' },
                    b: {},
                }),
            },
            `${at('a')}superseded_by b, but b doesn't list a in supersedes`,
        ],
        [
            'supersedes a record that names another',
            {
                ...records({
                    a: { status: 'superseded', superseded_by: 'c' },
                    b: { supersedes: '[a]' },
                    c: { supersedes: '[a]' },
                }),
            },
            `${at('b')}supersedes a, but a's superseded_by isn't b`,
        ],
        [
            'a superseded_by link to no record',
            {
                '.memory/records/a.md': rec('a', {
                    status: 'superseded',
                    superseded_by: 'gone',
                }),
            },
            `${at('a')}superseded_by gone names no record`,
        ],
    ];
    for (const [name, files, line] of problems) {
        it(`reports ${name}`, async () => {
            const r = await run(project(files), ['check']);
            assert.equal(r.code, 1, r.out);
            assert.ok(r.out.split('\n').includes(line), r.out);
        });
    }
});

describe('source', () => {
    it('writes invisible characters as escapes', () => {
        const source = readFileSync(SCRIPT, 'utf8');
        assert.ok(!/[\uFEFF\uFFFD]/.test(source));
    });
});

describe('usage', () => {
    for (const args of [[], ['nonsense'], ['check', 'extra']]) {
        it(`${JSON.stringify(args)} prints the usage and exits 2`, async () => {
            const r = await run(project(), args);
            assert.equal(r.code, 2);
            assert.ok(
                r.err.includes('Usage: node .agents/scripts/shield-memory.mjs'),
                r.err,
            );
        });
    }
});
