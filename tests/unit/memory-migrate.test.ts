import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import {
    chmodSync,
    cpSync,
    existsSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    readlinkSync,
    realpathSync,
    rmSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, describe, it } from 'node:test';

const SCRIPT = resolve(
    import.meta.dirname,
    '../../.agents/scripts/shield-memory.mjs',
);

const work = realpathSync(mkdtempSync(join(tmpdir(), 'shield-migrate-')));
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
    node: string[] = [],
): Promise<Result> {
    return new Promise((done) => {
        execFile(
            process.execPath,
            [...node, SCRIPT, ...args],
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
/** A folder holding the given files, by path from its root. */
function project(files: Record<string, string | Buffer> = {}): string {
    count += 1;
    const dir = join(work, `p${count}`);
    mkdirSync(dir);
    for (const [path, text] of Object.entries(files)) {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), text);
    }
    return dir;
}

/** Every entry under a folder, with file bytes and link targets, never followed. */
function snapshot(dir: string): string {
    const out: string[] = [];
    const walk = (rel: string) => {
        for (const entry of readdirSync(join(dir, rel), {
            withFileTypes: true,
        }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
            const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
            const full = join(dir, path);
            if (entry.isSymbolicLink())
                out.push(`${path} -> ${readlinkSync(full)}`);
            else if (entry.isDirectory()) {
                out.push(`${path}/`);
                walk(path);
            } else
                out.push(`${path}: ${readFileSync(full).toString('base64')}`);
        }
    };
    walk('');
    return out.join('\n');
}

const read = (dir: string, path: string): string =>
    readFileSync(join(dir, path), 'utf8');
const exists = (dir: string, path: string): boolean => {
    try {
        lstatSync(join(dir, path));
        return true;
    } catch {
        return false;
    }
};
const recordIds = (dir: string): string[] =>
    existsSync(join(dir, '.memory/records'))
        ? readdirSync(join(dir, '.memory/records')).sort()
        : [];

function today(): string {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const DRY = 'Dry run: nothing written. Add --write to move these entries.';
const DECISIONS_LOG = '.memory/decisions.md';
const PITFALLS_LOG = '.memory/pitfalls.md';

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

const DECISIONS = `# Decisions

Durable project decisions and why they were made. Newest first.

### 01/12/2026: Use pnpm

- **Decision**: pnpm only, at the version in packageManager.
- **Context**: Lockfile churn.

## Template

### DD/MM/YYYY: Decision title

- **Decision**:
- **Context**:
- **Alternatives considered**:
- **Consequences**:
- **Revisit when**:

### 2026-11-20: Drop Yarn

- **Decision**: Yarn is removed from CI and the docs.
`;
const PITFALLS = `${BLANK_PITFALLS}
### 02/12/2026: Tests hang on watch mode

- **Symptom**: The test run never ends.
- **Cause**: The runner starts in watch mode without a terminal.
- **How to avoid it**: Pass \`--run\` in CI.
- **How to check**: The job finishes in under a minute.
`;

const FRONT = (
    id: string,
    type: string,
    title: string,
    summary: string,
    date: string,
) => `---
schema_version: 1
id: ${id}
type: ${type}
title: "${title}"
aliases: ["${title}"]
summary: "${summary}"
status: active
priority: normal
created: ${date}
updated: ${date}
last_verified:
tags: []
applies_to: []
related: []
supersedes: []
superseded_by:
---
`;

/** A log of decisions with the given entries after its title. */
const decisions = (body: string): Record<string, string> => ({
    [DECISIONS_LOG]: `# Decisions\n\n${body}`,
});
const pitfalls = (body: string): Record<string, string> => ({
    [PITFALLS_LOG]: `# Pitfalls\n\n${body}`,
});

/** Runs --write on a project with these files; the result and the folder. */
async function migrated(
    files: Record<string, string>,
): Promise<{ r: Result; dir: string }> {
    const dir = project(files);
    const r = await run(dir, ['migrate', '--write']);
    return { r, dir };
}

describe('migrate with no logs', () => {
    for (const args of [['migrate'], ['migrate', '--write']])
        it(`${args.join(' ')} prints No older logs. and writes nothing`, async () => {
            const dir = project({ '.memory/project.md': '# Project\n' });
            const before = snapshot(dir);
            const r = await run(dir, args);
            assert.equal(r.code, 0, r.err);
            assert.equal(r.out, 'No older logs.\n');
            assert.equal(snapshot(dir), before);
        });
    it("never reads another folder's .memory", async () => {
        const dir = project({
            'clients/x/.memory/decisions.md':
                '# Decisions\n\n### 2026-02-01: Sentinel-7731\n\n- **Decision**: Sentinel-7731.\n',
        });
        const before = snapshot(dir);
        for (const args of [['migrate'], ['migrate', '--write']]) {
            const r = await run(dir, args);
            assert.equal(r.out, 'No older logs.\n');
            assert.ok(!r.out.includes('Sentinel'));
        }
        assert.equal(snapshot(dir), before);
    });
});

describe('migrate with blank logs', () => {
    it('the dry run says nothing moves and the logs are deleted', async () => {
        const dir = project({
            [DECISIONS_LOG]: BLANK_DECISIONS,
            [PITFALLS_LOG]: BLANK_PITFALLS.replaceAll('\n', '\r\n'),
        });
        const r = await run(dir, ['migrate']);
        assert.equal(r.code, 0, r.err);
        assert.equal(
            r.out,
            `${DRY}
.memory/decisions.md: nothing to move
  afterwards: the log is deleted
.memory/pitfalls.md: nothing to move
  afterwards: the log is deleted
`,
        );
    });
    it('--write deletes them and writes no records', async () => {
        const { r, dir } = await migrated({
            [DECISIONS_LOG]: BLANK_DECISIONS,
            [PITFALLS_LOG]: BLANK_PITFALLS.replaceAll('\n', '\r\n'),
        });
        assert.equal(r.code, 0, r.err);
        assert.equal(
            r.out,
            `Wrote 0 records.
.memory/decisions.md: nothing moved
  done: the log is deleted
.memory/pitfalls.md: nothing moved
  done: the log is deleted
`,
        );
        assert.ok(!exists(dir, DECISIONS_LOG));
        assert.ok(!exists(dir, PITFALLS_LOG));
        assert.ok(!exists(dir, '.memory/records'));
    });
});

const PLAN = `${DRY}
.memory/decisions.md: 2 to move
  move .memory/records/use-pnpm.md, 2026-12-01: Use pnpm
    summary: pnpm only, at the version in packageManager.
  move .memory/records/drop-yarn.md, 2026-11-20: Drop Yarn
    summary: Yarn is removed from CI and the docs.
  afterwards: the log is deleted
.memory/pitfalls.md: 1 to move
  move .memory/records/tests-hang-on-watch-mode.md, 2026-12-02: Tests hang on watch mode
    summary: Pass \`--run\` in CI.
  afterwards: the log is deleted
`;

describe('migrate (dry run)', () => {
    it('lists the moves, writes nothing and exits 0', async () => {
        const dir = project({
            [DECISIONS_LOG]: DECISIONS,
            [PITFALLS_LOG]: PITFALLS,
        });
        const before = snapshot(dir);
        const r = await run(dir, ['migrate']);
        assert.equal(r.code, 0, r.err);
        assert.equal(r.out, PLAN);
        assert.equal(snapshot(dir), before);
        assert.ok(!exists(dir, '.memory/records'));
    });
});

describe('migrate --write', () => {
    it('writes the records, deletes the logs, and check and list agree', async () => {
        const { r, dir } = await migrated({
            [DECISIONS_LOG]: DECISIONS,
            [PITFALLS_LOG]: PITFALLS,
        });
        assert.equal(r.code, 0, r.err);
        assert.equal(
            r.out,
            `Wrote 3 records.
.memory/decisions.md: 2 moved
  moved .memory/records/use-pnpm.md, 2026-12-01: Use pnpm
    summary: pnpm only, at the version in packageManager.
  moved .memory/records/drop-yarn.md, 2026-11-20: Drop Yarn
    summary: Yarn is removed from CI and the docs.
  done: the log is deleted
.memory/pitfalls.md: 1 moved
  moved .memory/records/tests-hang-on-watch-mode.md, 2026-12-02: Tests hang on watch mode
    summary: Pass \`--run\` in CI.
  done: the log is deleted
`,
        );
        assert.equal(
            read(dir, '.memory/records/use-pnpm.md'),
            `${FRONT('use-pnpm', 'decision', 'Use pnpm', 'pnpm only, at the version in packageManager.', '2026-12-01')}
# Use pnpm

## Decision

pnpm only, at the version in packageManager.

## Context

Lockfile churn.
`,
        );
        assert.equal(
            read(dir, '.memory/records/tests-hang-on-watch-mode.md'),
            `${FRONT('tests-hang-on-watch-mode', 'pitfall', 'Tests hang on watch mode', 'Pass `--run` in CI.', '2026-12-02')}
# Tests hang on watch mode

## Symptom

The test run never ends.

## Cause

The runner starts in watch mode without a terminal.

## How to avoid it

Pass \`--run\` in CI.

## How to check

The job finishes in under a minute.
`,
        );
        assert.ok(!exists(dir, DECISIONS_LOG));
        assert.ok(!exists(dir, PITFALLS_LOG));
        const checked = await run(dir, ['check']);
        assert.equal(checked.code, 0, checked.out);
        assert.equal(checked.out, 'ok: 3 records\n');
        const listed = await run(dir, ['list']);
        assert.ok(!listed.out.includes('Older log'), listed.out);
        assert.equal(listed.out.trimEnd().split('\n').length, 4);
    });
});

describe('Headings and dates', () => {
    it('reads D/M/YYYY day first and YYYY-MM-DD as the same date', async () => {
        const { r, dir } = await migrated(
            decisions(
                '### 1/2/2026: First\n\n- **Decision**: One.\n\n### 2026-02-01: Second\n\n- **Decision**: Two.\n',
            ),
        );
        assert.equal(r.code, 0, r.err);
        for (const id of ['first', 'second'])
            assert.ok(
                read(dir, `.memory/records/${id}.md`).includes(
                    'created: 2026-02-01\nupdated: 2026-02-01\n',
                ),
                id,
            );
    });
    it('takes each separator and drops closing hashes', async () => {
        const dir = project(
            decisions(
                [
                    '### 2026-02-01: Colon',
                    '### 2026-02-01 - Hyphen',
                    '### 2026-02-01 \u{2013} En',
                    '### 2026-02-01 \u{2014} Em',
                    '### 2026-02-01: Closing ###',
                ]
                    .map((h) => `${h}\n\n- **Decision**: Yes.\n`)
                    .join('\n'),
            ),
        );
        const r = await run(dir, ['migrate']);
        for (const title of ['Colon', 'Hyphen', 'En', 'Em', 'Closing'])
            assert.ok(
                r.out.includes(
                    `  move .memory/records/${title.toLowerCase()}.md, 2026-02-01: ${title}\n`,
                ),
                r.out,
            );
    });
    it('a dated ## heading is an entry, and ## Archive ends one', async () => {
        const { r, dir } = await migrated(
            decisions(
                '## 2026-02-01: Dated\n\n- **Decision**: Yes.\n\n## Archive\n\nOld notes here.\n',
            ),
        );
        assert.equal(
            r.out,
            `Wrote 1 records.
.memory/decisions.md: 1 moved
  moved .memory/records/dated.md, 2026-02-01: Dated
    summary: Yes.
  kept lines 7-9: text outside any entry
  done: the log keeps what can't be moved
`,
        );
        assert.equal(
            read(dir, DECISIONS_LOG),
            '# Decisions\n\n## Archive\n\nOld notes here.\n',
        );
    });
    it('keeps dates that are not real', async () => {
        const body = `### 31/02/2026: Feb

- **Decision**: No.

### 12/31/2026: US order

- **Decision**: No.

### DD/MM/YYYY: Decision title

- **Decision**: Filled in.
`;
        const dir = project(decisions(body));
        const before = snapshot(dir);
        const r = await run(dir, ['migrate', '--write']);
        assert.equal(r.code, 0, r.err);
        assert.equal(
            r.out,
            `Wrote 0 records.
.memory/decisions.md: 3 kept
  kept line 3, "### 31/02/2026: Feb": not a real date
  kept line 7, "### 12/31/2026: US order": not a real date
  kept line 11, "### DD/MM/YYYY: Decision title": not a real date
  done: the log keeps what can't be moved
`,
        );
        assert.equal(snapshot(dir), before);
    });
    it('moves a heading with no date with today', async () => {
        const dir = project(
            decisions('### No date here\n\n- **Decision**: Yes.\n'),
        );
        const first = today();
        const r = await run(dir, ['migrate']);
        const last = today();
        assert.ok(
            [first, last].some((day) =>
                r.out.includes(
                    `  move .memory/records/no-date-here.md, no date so ${day}: No date here\n`,
                ),
            ),
            r.out,
        );
    });
    it('keeps an entry with no title', async () => {
        const r = await run(
            project(decisions('### 2026-02-01:\n\n- **Decision**: Yes.\n')),
            ['migrate'],
        );
        assert.ok(
            r.out.includes('  keep line 3, "### 2026-02-01:": no title\n'),
            r.out,
        );
    });
    it('keeps a date with no separator after it', async () => {
        const r = await run(
            project(
                decisions('### 2026-02-01 Title\n\n- **Decision**: Yes.\n'),
            ),
            ['migrate'],
        );
        assert.ok(
            r.out.includes(
                '  keep line 3, "### 2026-02-01 Title": no separator after the date\n',
            ),
            r.out,
        );
    });
    it('keeps an entry whose record would not pass check', async () => {
        const r = await run(
            project(
                decisions(
                    '### 2026-02-01: **\n\n- **Context**:\n  ```\n  ```\n',
                ),
            ),
            ['migrate'],
        );
        assert.ok(
            r.out.includes(
                '  keep line 3, "### 2026-02-01: **": would not pass check: summary is empty\n',
            ),
            r.out,
        );
    });
});

describe('Fields', () => {
    it('turns fields into sections, prose first', async () => {
        const body = `### 2026-02-01: Fields

Some prose first.

- **Decision:** Use it.
- **context**: Because.
- **Owner**: Platform team.
- **Alternatives considered**:
- **Consequences**: Several.
  - One.
    - Deeper.
- **revisit when**: Never.
`;
        const { r, dir } = await migrated(decisions(body));
        assert.equal(r.code, 0, r.err);
        assert.equal(
            read(dir, '.memory/records/fields.md'),
            `${FRONT('fields', 'decision', 'Fields', 'Use it.', '2026-02-01')}
# Fields

Some prose first.

## Decision

Use it.

## Context

Because.

## Owner

Platform team.

## Consequences

Several.
- One.
  - Deeper.

## Revisit when

Never.
`,
        );
    });
    it('keeps a fenced block inside its field', async () => {
        const body =
            '### 2026-02-01: Fenced\n\n- **How to check**: Run this.\n```sh\n# comment\n### not a heading\n```\n- **Symptom**: Odd.\n';
        const { r, dir } = await migrated(pitfalls(body));
        assert.equal(r.code, 0, r.err);
        assert.deepEqual(recordIds(dir), ['fenced.md']);
        assert.ok(
            read(dir, '.memory/records/fenced.md').endsWith(
                '## How to check\n\nRun this.\n```sh\n# comment\n### not a heading\n```\n\n## Symptom\n\nOdd.\n',
            ),
        );
    });
    it('moves a prose-only entry', async () => {
        const { dir } = await migrated(
            decisions('### 2026-02-01: Prose\n\nJust a paragraph.\n'),
        );
        assert.equal(
            read(dir, '.memory/records/prose.md'),
            `${FRONT('prose', 'decision', 'Prose', 'Just a paragraph.', '2026-02-01')}\n# Prose\n\nJust a paragraph.\n`,
        );
    });
    it('keeps an entry with nothing under its heading', async () => {
        const r = await run(
            project(
                decisions(
                    '### 2026-02-01: Empty\n\n- **Decision**:\n- **Context**:\n',
                ),
            ),
            ['migrate'],
        );
        assert.ok(
            r.out.includes(
                '  keep line 3, "### 2026-02-01: Empty": nothing under the heading\n',
            ),
            r.out,
        );
        assert.ok(
            r.out.endsWith("  afterwards: the log keeps what can't be moved\n"),
            r.out,
        );
    });
});

/** The summary line the dry run gives each entry, in order. */
async function summaries(files: Record<string, string>): Promise<string[]> {
    const r = await run(project(files), ['migrate']);
    return r.out
        .split('\n')
        .filter((l) => l.startsWith('    summary: '))
        .map((l) => l.slice('    summary: '.length));
}

describe('Summaries', () => {
    it('come from the fields each type names, then fall back', async () => {
        assert.deepEqual(
            await summaries({
                ...pitfalls(`### 2026-02-01: A

- **Symptom**: Seen.
- **How to avoid it**: Avoid.

### 2026-02-01: B

- **Symptom**: Seen.
- **Cause**: Caused.

### 2026-02-01: C

- **Cause**: Caused.

### 2026-02-01: D

Prose only.
`),
                ...decisions(`### 2026-02-01: E

- **Context**: Context only.

### 2026-02-01: Title only

- **Context**:
  \`\`\`
  \`\`\`
`),
            }),
            [
                'Context only.',
                'Title only',
                'Avoid.',
                'Seen.',
                'Caused.',
                'Prose only.',
            ],
        );
    });
    it('drop fence lines, list markers and bold', async () => {
        assert.deepEqual(
            await summaries(
                decisions(`### 2026-02-01: Marked

- **Decision**: **Bold** start.
  - Item one.
  1. Numbered.
  2) Other.
  \`\`\`sh
  pnpm i
  \`\`\`
`),
            ),
            ['Bold start. Item one. Numbered. Other. pnpm i'],
        );
    });
    it('are cut at a space to at most 200 characters', async () => {
        const [cut] = await summaries(
            decisions(
                `### 2026-02-01: Long\n\n- **Decision**: ${'alpha '.repeat(50)}\n`,
            ),
        );
        assert.equal(cut, `${'alpha '.repeat(32)}alpha\u{2026}`);
    });
    it('are cut hard with no space, by code point', async () => {
        const [cut = ''] = await summaries(
            decisions(
                `### 2026-02-01: Wide\n\n- **Decision**: ${'\u{1F600}'.repeat(150)}${'\u{6F22}\u{5B57}'.repeat(60)}\n`,
            ),
        );
        assert.equal([...cut].length, 200);
        assert.ok(cut.endsWith('\u{2026}'));
        assert.ok(cut.startsWith('\u{1F600}'));
    });
    it('round-trip titles and summaries that need quoting', async () => {
        const title = '`pnpm` says "no" \\ here: really #1';
        const summary = '@scope/pkg: use "x" \\ y #2';
        const { r, dir } = await migrated(
            decisions(
                `### 2026-02-01: ${title}\n\n- **Decision**: ${summary}\n`,
            ),
        );
        assert.equal(r.code, 0, r.err);
        const checked = await run(dir, ['check']);
        assert.equal(checked.out, 'ok: 1 records\n');
        const listed = await run(dir, ['list']);
        assert.ok(listed.out.includes(`\t${title}\t${summary}\n`), listed.out);
        const [id = ''] = recordIds(dir);
        const got = await run(dir, ['get', id.replace(/\.md$/, '')]);
        assert.equal(got.code, 0, got.err);
        assert.ok(got.out.includes(`\n# ${title}\n`));
    });
});

describe('Ids', () => {
    it('come from the title, without accents, apostrophes or punctuation', async () => {
        const { dir } = await migrated(
            decisions(
                '### 2026-02-01: Caf\u{E9}\u{2019}s "Big" Plan!\n\n- **Decision**: Yes.\n',
            ),
        );
        assert.deepEqual(recordIds(dir), ['cafes-big-plan.md']);
    });
    it('are cut to 60 characters at a hyphen', async () => {
        const { dir } = await migrated(
            decisions(
                '### 2026-02-01: One two three four five six seven eight nine ten eleven twelve thirteen\n\n- **Decision**: Yes.\n',
            ),
        );
        assert.deepEqual(recordIds(dir), [
            'one-two-three-four-five-six-seven-eight-nine-ten-eleven.md',
        ]);
    });
    it('fall back to the type and date', async () => {
        const { dir } = await migrated(
            decisions(
                '### 2026-02-01: \u{6C7A}\u{5B9A}\n\n- **Decision**: Yes.\n',
            ),
        );
        assert.deepEqual(recordIds(dir), ['decision-2026-02-01.md']);
    });
    it('get a number when taken by a file, this log or the other log', async () => {
        const dir = project({
            '.memory/records/use-pnpm.md': `${FRONT('use-pnpm', 'convention', 'Something else', 'Other.', '2026-01-01')}\n# Something else\n`,
            ...decisions(
                '### 2026-02-01: Use pnpm\n\n- **Decision**: A.\n\n### 2026-02-02: Drop Yarn\n\n- **Decision**: B.\n\n### 2026-02-03: Drop Yarn\n\n- **Decision**: C.\n',
            ),
            ...pitfalls(
                '### 2026-02-04: Use pnpm\n\n- **Symptom**: D.\n\n### 2026-02-05: Drop Yarn\n\n- **Symptom**: E.\n',
            ),
        });
        const r = await run(dir, ['migrate', '--write']);
        assert.equal(r.code, 0, r.err);
        assert.deepEqual(recordIds(dir), [
            'drop-yarn-2.md',
            'drop-yarn-3.md',
            'drop-yarn.md',
            'use-pnpm-2.md',
            'use-pnpm-3.md',
            'use-pnpm.md',
        ]);
        assert.ok(read(dir, '.memory/records/drop-yarn-3.md').includes('E.'));
        assert.ok(read(dir, '.memory/records/use-pnpm-3.md').includes('D.'));
        assert.equal((await run(dir, ['check'])).out, 'ok: 6 records\n');
    });
});

describe('Entries already in records', () => {
    it('are reported, not duplicated, and removed from the log with --write', async () => {
        const dir = project({
            '.memory/records/use-pnpm.md': `${FRONT('use-pnpm', 'decision', 'Use pnpm', 'A.', '2026-12-01')}\n# Use pnpm\n\n## Decision\n\nA.\n`,
            ...decisions('### 01/12/2026: Use pnpm\n\n- **Decision**: A.\n'),
        });
        const dry = await run(dir, ['migrate']);
        assert.equal(
            dry.out,
            `${DRY}
.memory/decisions.md: 1 already in records
  already in records .memory/records/use-pnpm.md: Use pnpm
  afterwards: the log is deleted
`,
        );
        const r = await run(dir, ['migrate', '--write']);
        assert.equal(
            r.out,
            `Wrote 0 records.
.memory/decisions.md: 1 already in records
  removed, already in records .memory/records/use-pnpm.md: Use pnpm
  done: the log is deleted
`,
        );
        assert.deepEqual(recordIds(dir), ['use-pnpm.md']);
        assert.ok(!exists(dir, DECISIONS_LOG));
    });
    it('a second --write changes nothing', async () => {
        const { dir } = await migrated(
            decisions(
                '### 2026-02-01: Moves\n\n- **Decision**: Yes.\n\n### 31/02/2026: Stays\n\n- **Decision**: No.\n',
            ),
        );
        const before = snapshot(dir);
        const dry = await run(dir, ['migrate']);
        assert.equal(
            dry.out,
            `${DRY}
.memory/decisions.md: 1 to keep
  keep line 3, "### 31/02/2026: Stays": not a real date
  afterwards: the log keeps what can't be moved
`,
        );
        const r = await run(dir, ['migrate', '--write']);
        assert.equal(r.code, 0, r.err);
        assert.equal(snapshot(dir), before);
    });
    it('a run cut off before the log was rewritten moves nothing twice', async () => {
        const log = decisions(
            '### 2026-02-01: Moves\n\n- **Decision**: Yes.\n\n### 2026-02-02: Also\n\n- **Decision**: Yes.\n',
        );
        const { dir: done } = await migrated(log);
        const dir = project(log);
        cpSync(join(done, '.memory/records'), join(dir, '.memory/records'), {
            recursive: true,
        });
        const dry = await run(dir, ['migrate']);
        assert.ok(dry.out.includes(': 2 already in records\n'), dry.out);
        const r = await run(dir, ['migrate', '--write']);
        assert.ok(r.out.startsWith('Wrote 0 records.\n'), r.out);
        assert.deepEqual(recordIds(dir), ['also.md', 'moves.md']);
        assert.ok(!exists(dir, DECISIONS_LOG));
    });
});

describe('A log that keeps entries', () => {
    const kept = '### 31/02/2026: Stays\r\n\r\n- **Decision**: No.\r\n\r\n';
    const moved = '### 2026-02-01: Goes\r\n\r\n- **Decision**: Yes.\r\n\r\n';
    const outside = '## Notes\r\n\r\nLoose text.\r\n';
    const head = '\u{FEFF}# Decisions\r\n\r\n';
    it('loses only the moved lines, byte for byte, BOM and CRLF kept', async () => {
        const dir = project({
            [DECISIONS_LOG]: `${head}${kept}${moved}${outside}`,
            '.memory/.decisions.md.shield-migrate': 'stale',
        });
        const r = await run(dir, ['migrate', '--write']);
        assert.equal(r.code, 0, r.err);
        assert.ok(
            r.out.includes("  done: the log keeps what can't be moved\n"),
            r.out,
        );
        assert.ok(
            r.out.includes('  kept lines 11-13: text outside any entry\n'),
            r.out,
        );
        assert.equal(read(dir, DECISIONS_LOG), `${head}${kept}${outside}`);
        assert.deepEqual(readdirSync(join(dir, '.memory')).sort(), [
            'decisions.md',
            'records',
        ]);
    });
});

describe('A log whose rewrite must keep more than its lines', () => {
    it('keeps the BOM when the first line moves', async () => {
        const kept = '### 31/02/2026: Stays\n\n- **Decision**: No.\n';
        const dir = project({
            [DECISIONS_LOG]: `\u{FEFF}### 2026-02-01: Goes\n\n- **Decision**: Yes.\n\n${kept}`,
        });
        const r = await run(dir, ['migrate', '--write']);
        assert.equal(r.code, 0, r.err);
        assert.equal(read(dir, DECISIONS_LOG), `\u{FEFF}${kept}`);
    });
    it("keeps the log's file mode", async () => {
        const body =
            '### 2026-02-01: Goes\n\n- **Decision**: Yes.\n\n### 31/02/2026: Stays\n\n- **Symptom**: No.\n';
        const dir = project({ ...decisions(body), ...pitfalls(body) });
        chmodSync(join(dir, DECISIONS_LOG), 0o600);
        chmodSync(join(dir, PITFALLS_LOG), 0o666);
        const r = await run(dir, ['migrate', '--write']);
        assert.equal(r.code, 0, r.err);
        assert.ok(!read(dir, DECISIONS_LOG).includes('Goes'));
        assert.equal(statSync(join(dir, DECISIONS_LOG)).mode & 0o777, 0o600);
        assert.equal(statSync(join(dir, PITFALLS_LOG)).mode & 0o777, 0o666);
    });
});

describe('Headings outside any entry', () => {
    it('keep the log and are listed as kept', async () => {
        const log = BLANK_DECISIONS.replace(
            '## Template',
            '#### Never deploy on Fridays\n\n## Template',
        );
        const dir = project({ [DECISIONS_LOG]: log });
        const dry = await run(dir, ['migrate']);
        assert.equal(
            dry.out,
            `${DRY}
.memory/decisions.md: nothing to move
  keep line 5: text outside any entry
  afterwards: the log keeps what can't be moved
`,
        );
        const before = snapshot(dir);
        const r = await run(dir, ['migrate', '--write']);
        assert.equal(r.code, 0, r.err);
        assert.equal(snapshot(dir), before);
    });
});

describe('A record with the same title but other text', () => {
    it('never takes the place of a dateless entry', async () => {
        const dir = project({
            '.memory/records/testing.md': `${FRONT('testing', 'pitfall', 'Testing', 'Flaky end-to-end tests.', '2026-12-01')}\n# Testing\n\n## Symptom\n\nFlaky end-to-end tests.\n`,
            ...pitfalls(
                '### Testing\n\n- **Symptom**: Temporary folders leak.\n',
            ),
        });
        const r = await run(dir, ['migrate', '--write']);
        assert.equal(r.code, 0, r.err);
        assert.ok(
            r.out.includes('  moved .memory/records/testing-2.md, '),
            r.out,
        );
        assert.ok(
            read(dir, '.memory/records/testing-2.md').includes(
                'Temporary folders leak.',
            ),
        );
        assert.ok(read(dir, '.memory/records/testing.md').includes('Flaky'));
    });
    it('never takes the place of a dated entry', async () => {
        const dir = project({
            '.memory/records/use-pnpm.md': `${FRONT('use-pnpm', 'decision', 'Use pnpm', 'Edited.', '2026-12-01')}\n# Use pnpm\n\n## Decision\n\nEdited.\n`,
            ...decisions('### 01/12/2026: Use pnpm\n\n- **Decision**: A.\n'),
        });
        const dry = await run(dir, ['migrate']);
        assert.ok(
            dry.out.includes(
                '  move .memory/records/use-pnpm-2.md, 2026-12-01: Use pnpm\n',
            ),
            dry.out,
        );
        assert.ok(!dry.out.includes('already in records'), dry.out);
    });
    it('a rerun on a later day matches each entry to its own record', async () => {
        const log = decisions(
            '### Use pnpm\n\n- **Decision**: A.\n\n### 2026-02-01: Use pnpm\n\n- **Decision**: B.\n',
        );
        const { r: first, dir: done } = await migrated(log);
        assert.equal(first.code, 0, first.err);
        const dir = project(log);
        cpSync(join(done, '.memory/records'), join(dir, '.memory/records'), {
            recursive: true,
        });
        const dateless = join(dir, '.memory/records/use-pnpm.md');
        writeFileSync(
            dateless,
            readFileSync(dateless, 'utf8').replace(
                /created: .*\nupdated: .*\n/,
                'created: 2026-01-01\nupdated: 2026-01-01\n',
            ),
        );
        const dry = await run(dir, ['migrate']);
        assert.ok(
            dry.out.includes('.memory/decisions.md: 2 already in records\n'),
            dry.out,
        );
        const r = await run(dir, ['migrate', '--write']);
        assert.ok(r.out.startsWith('Wrote 0 records.\n'), r.out);
        assert.deepEqual(recordIds(dir), ['use-pnpm-2.md', 'use-pnpm.md']);
        assert.ok(!exists(dir, DECISIONS_LOG));
    });
});

describe('The same entry with and without a date', () => {
    it('a rerun on a later day matches the dated one first', async () => {
        const log = decisions(
            '### Use pnpm\n\n- **Decision**: A.\n\n### 2026-02-01: Use pnpm\n\n- **Decision**: A.\n',
        );
        const { r: first, dir: done } = await migrated(log);
        assert.equal(first.code, 0, first.err);
        const dir = project(log);
        cpSync(join(done, '.memory/records'), join(dir, '.memory/records'), {
            recursive: true,
        });
        const dateless = join(dir, '.memory/records/use-pnpm.md');
        writeFileSync(
            dateless,
            readFileSync(dateless, 'utf8').replace(
                /created: .*\nupdated: .*\n/,
                'created: 2026-01-01\nupdated: 2026-01-01\n',
            ),
        );
        const dry = await run(dir, ['migrate']);
        assert.ok(
            dry.out.includes('.memory/decisions.md: 2 already in records\n'),
            dry.out,
        );
        const r = await run(dir, ['migrate', '--write']);
        assert.ok(r.out.startsWith('Wrote 0 records.\n'), r.out);
        assert.deepEqual(recordIds(dir), ['use-pnpm-2.md', 'use-pnpm.md']);
    });
});

describe('A # line that is not the shipped title', () => {
    for (const [name, log, line, left] of [
        [
            'an edited title',
            '# Decisions (older ones are in the Confluence ENG space)\n\n### 2026-02-01: Use pnpm\n\n- **Decision**: Yes.\n',
            1,
            '# Decisions (older ones are in the Confluence ENG space)\n\n',
        ],
        [
            'a note in place of a title',
            '### 2026-02-01: Use pnpm\n\n- **Decision**: Yes.\n\n# Redis was removed in 2025, never bring it back\n',
            5,
            '# Redis was removed in 2025, never bring it back\n',
        ],
    ] satisfies [string, string, number, string][])
        it(`keeps the log for ${name}`, async () => {
            const dir = project({ [DECISIONS_LOG]: log });
            const dry = await run(dir, ['migrate']);
            assert.ok(
                dry.out.includes(
                    `  keep line ${line}: text outside any entry\n`,
                ),
                dry.out,
            );
            assert.ok(
                dry.out.endsWith(
                    "  afterwards: the log keeps what can't be moved\n",
                ),
                dry.out,
            );
            const r = await run(dir, ['migrate', '--write']);
            assert.equal(r.code, 0, r.err);
            assert.equal(read(dir, DECISIONS_LOG), left);
            assert.deepEqual(recordIds(dir), ['use-pnpm.md']);
        });
    it('still deletes a log whose only other line is the shipped title', async () => {
        const { r, dir } = await migrated({
            [PITFALLS_LOG]:
                '# Pitfalls\n\n### 2026-02-01: Watch mode\n\n- **Symptom**: Hangs.\n',
        });
        assert.ok(r.out.includes('  done: the log is deleted\n'), r.out);
        assert.ok(!exists(dir, PITFALLS_LOG));
    });
});

describe('A dateless entry', () => {
    it('matches a record with its type and title on any date', async () => {
        const dir = project({
            '.memory/records/use-pnpm.md': `${FRONT('use-pnpm', 'decision', 'Use pnpm', 'A.', '2026-12-10')}\n# Use pnpm\n\n## Decision\n\nA.\n`,
            ...decisions('### Use pnpm\n\n- **Decision**: A.\n'),
        });
        const dry = await run(dir, ['migrate']);
        assert.ok(
            dry.out.includes(
                '  already in records .memory/records/use-pnpm.md: Use pnpm\n',
            ),
            dry.out,
        );
    });
});

describe('Safety', () => {
    it('rewrites a log where chmod is refused', async () => {
        const preload = join(work, 'no-chmod.mjs');
        writeFileSync(
            preload,
            `import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
fs.fchmodSync = () => {
    throw Object.assign(new Error('not permitted'), { code: 'EPERM' });
};
syncBuiltinESMExports();
`,
        );
        const dir = project(
            decisions(
                '### 2026-02-01: Goes\n\n- **Decision**: Yes.\n\n### 31/02/2026: Stays\n\n- **Decision**: No.\n',
            ),
        );
        chmodSync(join(dir, DECISIONS_LOG), 0o666);
        const r = await run(dir, ['migrate', '--write'], {}, [
            '--import',
            preload,
        ]);
        assert.equal(r.code, 0, r.out + r.err);
        assert.ok(!read(dir, DECISIONS_LOG).includes('Goes'));
        assert.ok(read(dir, DECISIONS_LOG).includes('Stays'));
    });
    it('skips a log that is not UTF-8', async () => {
        const bytes = Buffer.from(
            '# Decisions\n\n### 2026-02-01: Caf\u{E9}\n\n- **Decision**: Yes.\n',
            'latin1',
        );
        const dir = project({ [DECISIONS_LOG]: bytes });
        const dry = await run(dir, ['migrate']);
        assert.equal(
            dry.out,
            `${DRY}
.memory/decisions.md: skipped, it isn't UTF-8; move its entries by hand
`,
        );
        const r = await run(dir, ['migrate', '--write']);
        assert.equal(r.code, 0, r.err);
        assert.ok(readFileSync(join(dir, DECISIONS_LOG)).equals(bytes));
        assert.ok(!exists(dir, '.memory/records'));
    });
    it('removes a record it only partly wrote', async () => {
        const preload = join(work, 'short-write.mjs');
        writeFileSync(
            preload,
            `import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const original = fs.writeFileSync;
fs.writeFileSync = (target, data, options) => {
    if (typeof target !== 'number') return original(target, data, options);
    fs.writeSync(target, 'partial');
    throw Object.assign(new Error('no space left'), { code: 'ENOSPC' });
};
syncBuiltinESMExports();
`,
        );
        const log = decisions(
            '### 2026-02-01: Use pnpm\n\n- **Decision**: Yes.\n',
        );
        const dir = project(log);
        const r = await run(dir, ['migrate', '--write'], {}, [
            '--import',
            preload,
        ]);
        assert.equal(r.code, 1, r.err);
        assert.ok(
            r.out.includes(
                '  failed .memory/records/use-pnpm.md: ENOSPC; the entry stays in its log\n',
            ),
            r.out,
        );
        assert.deepEqual(recordIds(dir), []);
        assert.equal(read(dir, DECISIONS_LOG), log[DECISIONS_LOG]);
    });
    it('skips a symlinked log and never touches its target', async () => {
        const dir = project({
            'outside.md': DECISIONS,
            [PITFALLS_LOG]: BLANK_PITFALLS,
        });
        symlinkSync('../outside.md', join(dir, DECISIONS_LOG));
        const r = await run(dir, ['migrate', '--write']);
        assert.equal(r.code, 0, r.err);
        assert.ok(
            r.out.includes(
                ".memory/decisions.md: skipped, it's a symbolic link; move its entries by hand\n",
            ),
            r.out,
        );
        assert.ok(!r.out.includes('Use pnpm'));
        assert.equal(read(dir, 'outside.md'), DECISIONS);
        assert.ok(lstatSync(join(dir, DECISIONS_LOG)).isSymbolicLink());
        assert.ok(!exists(dir, PITFALLS_LOG));
        assert.ok(!exists(dir, '.memory/records'));
    });
    for (const [name, link] of [
        ['.memory/records', '.memory/records'],
        ['.memory', '.memory'],
    ])
        it(`--write refuses a symlinked ${name} and writes nothing`, async () => {
            const dir = project({ 'elsewhere/.keep': '' });
            if (link === '.memory') {
                mkdirSync(join(dir, 'real'));
                writeFileSync(join(dir, 'real/decisions.md'), DECISIONS);
                symlinkSync('real', join(dir, '.memory'));
            } else {
                mkdirSync(join(dir, '.memory'));
                writeFileSync(join(dir, DECISIONS_LOG), DECISIONS);
                symlinkSync('../elsewhere', join(dir, link));
            }
            const before = snapshot(dir);
            const r = await run(dir, ['migrate', '--write']);
            assert.equal(r.code, 1);
            assert.equal(r.out, '');
            assert.equal(
                r.err,
                ".memory/records isn't a folder shield can write to\n",
            );
            assert.equal(snapshot(dir), before);
        });
    it('never follows a dangling symlink at a record path', async () => {
        const dir = project(
            decisions('### 2026-02-01: Use pnpm\n\n- **Decision**: Yes.\n'),
        );
        mkdirSync(join(dir, '.memory/records'));
        symlinkSync(
            '../../target.md',
            join(dir, '.memory/records/use-pnpm.md'),
        );
        const r = await run(dir, ['migrate', '--write']);
        assert.equal(r.code, 0, r.err);
        assert.ok(!exists(dir, 'target.md'));
        assert.ok(exists(dir, '.memory/records/use-pnpm-2.md'));
    });
    it('reports a record it could not write and keeps the entry', async (t) => {
        if (process.getuid?.() === 0) {
            t.skip('root ignores folder permissions');
            return;
        }
        const log = decisions(
            '### 2026-02-01: Use pnpm\n\n- **Decision**: Yes.\n',
        );
        const dir = project(log);
        mkdirSync(join(dir, '.memory/records'));
        chmodSync(join(dir, '.memory/records'), 0o555);
        try {
            const r = await run(dir, ['migrate', '--write']);
            assert.equal(r.code, 1);
            assert.ok(
                r.out.includes(
                    '  failed .memory/records/use-pnpm.md: EACCES; the entry stays in its log\n',
                ),
                r.out,
            );
            assert.equal(read(dir, DECISIONS_LOG), log[DECISIONS_LOG]);
        } finally {
            chmodSync(join(dir, '.memory/records'), 0o755);
        }
    });
});

describe('migrate output and usage', () => {
    it('cuts long output with a line saying how many more', async () => {
        const body = Array.from(
            { length: 40 },
            (_, i) => `### 2026-02-01: Entry ${i}\n\n- **Decision**: Yes.\n`,
        ).join('\n');
        const r = await run(project(decisions(body)), ['migrate'], {
            SHIELD_MEMORY_MAX_BYTES: '600',
        });
        assert.equal(r.code, 0, r.err);
        assert.ok(Buffer.byteLength(r.out) <= 600, String(r.out.length));
        assert.match(
            r.out.trimEnd().split('\n').at(-1) ?? '',
            /^… \d+ more lines$/,
        );
        assert.ok(r.out.startsWith(`${DRY}\n`));
    });
    for (const args of [
        ['migrate', '--bogus'],
        ['migrate', 'x'],
        ['migrate', '--write', '--write'],
    ])
        it(`${args.join(' ')} prints the usage and exits 2`, async () => {
            const r = await run(project(), args);
            assert.equal(r.code, 2);
            assert.equal(r.out, '');
            assert.ok(r.err.includes('  migrate [--write]\n'), r.err);
        });
});
