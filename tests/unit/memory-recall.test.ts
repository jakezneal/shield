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
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, describe, it } from 'node:test';

const SCRIPT = resolve(
    import.meta.dirname,
    '../../.agents/scripts/shield-memory.mjs',
);

const work = realpathSync(mkdtempSync(join(tmpdir(), 'shield-recall-')));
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

interface Fields {
    type?: string;
    title?: string;
    summary?: string;
    status?: string;
    priority?: string;
    updated?: string;
    tags?: string;
    applies_to?: string;
    superseded_by?: string;
    body?: string;
}

function rec(id: string, f: Fields = {}): string {
    const front = [
        'schema_version: 1',
        `id: ${id}`,
        `type: ${f.type ?? 'decision'}`,
        `title: ${f.title ?? 'Plain'}`,
        `summary: ${f.summary ?? 'Nothing much.'}`,
        `status: ${f.status ?? 'active'}`,
        `priority: ${f.priority ?? 'normal'}`,
        'created: 2026-12-01',
        `updated: ${f.updated ?? '2026-12-01'}`,
        'last_verified:',
        `tags: ${f.tags ?? '[]'}`,
        `applies_to: ${f.applies_to ?? '[]'}`,
        'related: []',
        'supersedes: []',
        `superseded_by: ${f.superseded_by ?? ''}`,
    ];
    return `---\n${front.join('\n')}\n---\n\n${f.body ?? `# ${f.title ?? 'Plain'}\n`}`;
}

function records(all: Record<string, Fields>): Record<string, string> {
    return Object.fromEntries(
        Object.entries(all).map(([id, f]) => [
            `.memory/records/${id}.md`,
            rec(id, f),
        ]),
    );
}

const RUN = '.shield/runs/2026-12-11-task';
const plan = (sections: Record<string, string>): string =>
    Object.entries(sections)
        .map(([name, text]) => `## ${name}\n\n${text}\n`)
        .join('\n');

const HEADER = 'id\ttype\tstatus\tpriority\tupdated\ttitle\tsummary\twhy';
/** Rows of the Matched table: id to why. */
function matched(out: string): [string, string][] {
    const lines = out.split('\n');
    const start = lines.indexOf(HEADER);
    if (start === -1) return [];
    const found: [string, string][] = [];
    for (const line of lines.slice(start + 1)) {
        const cells = line.split('\t');
        if (cells.length !== 8) break;
        found.push([cells[0] ?? '', cells[7] ?? '']);
    }
    return found;
}
const shownIds = (out: string): string[] => matched(out).map(([id]) => id);
const whyOf = (out: string, id: string): string | undefined =>
    matched(out).find(([found]) => found === id)?.[1];
/** Ids printed in full under Must follow. */
const inFull = (out: string): string[] =>
    [...out.matchAll(/^==> \.memory\/records\/(.+)\.md <==$/gm)].map(
        (m) => m[1] ?? '',
    );
const firstLine = (out: string): string => out.split('\n')[0] ?? '';
const line = (out: string, start: string): string | undefined =>
    out.split('\n').find((l) => l.startsWith(start));

describe('recall and search usage', () => {
    const dir = project();
    for (const args of [
        ['recall', '--bogus'],
        ['recall', '--role', '../x'],
        ['recall', '--role', 'a/b'],
        ['recall', '--role', 'x_y'],
        ['recall', '--role', ' '],
        ['recall', '--role'],
        ['recall', '--run'],
        ['recall', '--limit', '0'],
        ['recall', '--limit', '201'],
        ['recall', '--limit', 'ten'],
        ['recall', '--budget', '499'],
        ['recall', '--budget', '6001'],
        ['recall', '--path', '/etc'],
        ['recall', '--path', 'src/../secret'],
        ['recall', 'stray'],
        ['search'],
        ['search', '--all'],
        ['search', 'word', '--limit', '0'],
        ['search', 'word', '--type', 'feature'],
        ['search', 'word', '--path', '/abs'],
        ['search', 'word', '--bogus'],
    ])
        it(`exits 2 for ${args.join(' ')}`, async () => {
            const r = await run(dir, args);
            assert.equal(r.code, 2, r.out);
            assert.ok(r.err.includes('Usage:'), r.err);
            assert.equal(r.out, '');
        });
    it('lists both commands in the usage', async () => {
        const r = await run(dir, []);
        assert.ok(
            r.err.includes(
                'recall [--role <role>] [--run <run folder>] [--path <path>]... [--query <words>] [--limit <n>] [--budget <tokens>]',
            ),
            r.err,
        );
        assert.ok(
            r.err.includes(
                'search <words>... [--path <path>]... [--type <type>] [--tag <tag>] [--all] [--limit <n>] [--budget <tokens>]',
            ),
            r.err,
        );
    });
    it('ignores case and treats spaces as hyphens in --role', async () => {
        const r = await run(dir, ['recall', '--role', 'Product Owner']);
        assert.equal(r.code, 0, r.err);
        assert.ok(
            firstLine(r.out).startsWith('Memory for product-owner: '),
            r.out,
        );
    });
    for (const [given, id] of [
        ['designer', 'designer'],
        ['information-architect', 'information-architect'],
        ['ux-designer', 'ux-designer'],
        ['seo-and-analytics-analyst', 'seo-and-analytics-analyst'],
        ['SEO and Analytics Analyst', 'seo-and-analytics-analyst'],
        ['technical-auditor', 'technical-auditor'],
    ])
        it(`gives --role ${given} the default strategy`, async () => {
            const r = await run(dir, ['recall', '--role', given!]);
            assert.equal(r.code, 0, r.err);
            assert.ok(
                firstLine(r.out).startsWith(
                    `Memory for ${id} (default strategy): `,
                ),
                r.out,
            );
        });
    it('labels no strategy of its own as the default', async () => {
        for (const role of ['developer', 'editor']) {
            const r = await run(dir, ['recall', '--role', role]);
            assert.ok(!firstLine(r.out).includes('(default strategy)'), r.out);
        }
        const r = await run(dir, ['recall']);
        assert.ok(!firstLine(r.out).includes('(default strategy)'), r.out);
    });
});

describe('recall reads only a run folder', () => {
    const refusedRun = async (dir: string, arg: string) => {
        const r = await run(dir, ['recall', '--run', arg]);
        assert.equal(r.code, 1, r.out);
        assert.equal(r.err, `refused: ${arg} isn't a run folder\n`);
        assert.equal(r.out, '');
    };
    it('refuses folders outside .shield/runs, the runs folder and nested folders', async () => {
        const dir = project({
            'elsewhere/plan.md': '`src/a.ts`\n',
            [`${RUN}/inner/plan.md`]: '`src/a.ts`\n',
        });
        for (const arg of [
            'elsewhere',
            '.shield/runs',
            '.shield',
            `${RUN}/inner`,
            '.shield/runs/missing',
        ])
            await refusedRun(dir, arg);
    });
    it('refuses a symlinked run folder and each symlinked parent', async () => {
        const target = project({ [`${RUN}/plan.md`]: '`src/a.ts`\n' });
        const linkedRun = project({ '.shield/runs/.keep': '' });
        symlinkSync(join(target, RUN), join(linkedRun, RUN));
        await refusedRun(linkedRun, RUN);
        const linkedRuns = project({ '.shield/.keep': '' });
        symlinkSync(
            join(target, '.shield/runs'),
            join(linkedRuns, '.shield/runs'),
        );
        await refusedRun(linkedRuns, RUN);
        const linkedShield = project();
        symlinkSync(join(target, '.shield'), join(linkedShield, '.shield'));
        await refusedRun(linkedShield, RUN);
    });
    it('ignores a symlinked plan.md', async () => {
        const dir = project({
            'outside.md': '## Steps\n\n`src/api/users.ts`\n',
            [`${RUN}/brief.md`]: 'Brief.\n',
        });
        symlinkSync(join(dir, 'outside.md'), join(dir, RUN, 'plan.md'));
        const r = await run(dir, [
            'recall',
            '--role',
            'developer',
            '--run',
            RUN,
        ]);
        assert.equal(r.code, 0, r.err);
        assert.ok(firstLine(r.out).includes(': 0 paths, '), r.out);
    });
    it('accepts an absolute path to a run folder', async () => {
        const dir = project({
            [`${RUN}/plan.md`]: plan({ Steps: 'Change `src/api/users.ts`.' }),
        });
        const r = await run(dir, [
            'recall',
            '--role',
            'developer',
            '--run',
            join(dir, RUN),
        ]);
        assert.equal(r.code, 0, r.err);
        assert.ok(
            firstLine(r.out).includes(': 1 paths (src/api/users.ts), '),
            r.out,
        );
    });
    it('takes paths only from backticked path spans', async () => {
        const dir = project({
            [`${RUN}/plan.md`]: plan({
                Steps: [
                    '`src/a.ts:12-30` and `README.md:4`',
                    '`https://example.com/x.ts` `<id>` `--flag` `/etc/passwd`',
                    '`../up/x.ts` `pnpm test` `plain` `a b/c.ts`',
                ].join('\n'),
            }),
        });
        const r = await run(dir, [
            'recall',
            '--role',
            'developer',
            '--run',
            RUN,
        ]);
        assert.ok(
            firstLine(r.out).includes(': 2 paths (src/a.ts, README.md), '),
            r.out,
        );
    });
    it("reads only the role's files and sections", async () => {
        const dir = project({
            ...records({
                'web-thing': { applies_to: '[src/web]' },
                'api-thing': { applies_to: '[src/api]' },
            }),
            [`${RUN}/brief.md`]: '`src/web/brief.ts`\n',
            [`${RUN}/plan.md`]: plan({
                Outcome: 'Change the users endpoint.',
                'Acceptance criteria': '`src/web/ac.ts`',
                Steps: '`src/api/users.ts`',
            }),
        });
        const r = await run(dir, [
            'recall',
            '--role',
            'developer',
            '--run',
            RUN,
        ]);
        assert.ok(firstLine(r.out).includes(': 1 paths (src/api/users.ts), '));
        assert.deepEqual(shownIds(r.out), ['api-thing']);
        assert.equal(line(r.out, 'Not matched: '), 'Not matched: web-thing');
    });
    it('reads a plan.md without the named sections whole', async () => {
        const dir = project({
            [`${RUN}/plan.md`]: '# Plan\n\nChange `src/api/users.ts`.\n',
        });
        const r = await run(dir, ['recall', '--role', 'tester', '--run', RUN]);
        assert.ok(firstLine(r.out).includes(': 1 paths (src/api/users.ts), '));
    });
    it('ignores headings inside code fences when finding sections', async () => {
        const dir = project({
            [`${RUN}/plan.md`]: plan({
                Steps: '```\n## Memory\n```\n\n`src/after/fence.ts`',
            }),
        });
        const r = await run(dir, [
            'recall',
            '--role',
            'developer',
            '--run',
            RUN,
        ]);
        assert.ok(firstLine(r.out).includes('(src/after/fence.ts)'), r.out);
    });
    it('never prints run-file text', async () => {
        const secret = 'Zqxsentinelword';
        const dir = project({
            ...records({ 'a-record': { title: 'Users endpoint' } }),
            [`${RUN}/brief.md`]: `${secret} users\n`,
            [`${RUN}/ticket.md`]: `${secret}\n`,
            [`${RUN}/plan.md`]: plan({ Outcome: `${secret} users endpoint` }),
        });
        const r = await run(dir, ['recall', '--run', RUN]);
        assert.equal(r.code, 0, r.err);
        assert.ok(!r.out.toLowerCase().includes(secret.toLowerCase()), r.out);
        assert.deepEqual(shownIds(r.out), ['a-record']);
    });
});

describe('recall matching', () => {
    it('matches paths in both directions', async () => {
        const dir = project(
            records({
                folder: { applies_to: '[src/api]' },
                file: { applies_to: '[src/api/users.ts]' },
                other: { applies_to: '[src/web]' },
            }),
        );
        const one = await run(dir, ['recall', '--path', 'src/api/users.ts']);
        assert.deepEqual(shownIds(one.out).sort(), ['file', 'folder']);
        assert.equal(whyOf(one.out, 'folder'), 'path src/api');
        const two = await run(dir, ['recall', '--path', 'src/api']);
        assert.deepEqual(shownIds(two.out).sort(), ['file', 'folder']);
        assert.equal(whyOf(two.out, 'file'), 'path src/api/users.ts');
    });
    it('matches modules at the module depth', async () => {
        const files = records({
            token: { applies_to: '[src/api/auth/token.ts]' },
            web: { applies_to: '[src/web/page.ts]' },
            readme: { applies_to: '[CHANGELOG.md]' },
        });
        const two = await run(project(files), [
            'recall',
            '--path',
            'src/api/users.ts',
        ]);
        assert.deepEqual(shownIds(two.out), ['token']);
        assert.equal(whyOf(two.out, 'token'), 'module src/api');
        const one = await run(
            project({
                ...files,
                '.memory/workflow.md': '## Memory\n\n- Module depth: 1\n',
            }),
            ['recall', '--path', 'src/api/users.ts'],
        );
        assert.deepEqual(shownIds(one.out).sort(), ['token', 'web']);
        assert.equal(whyOf(one.out, 'web'), 'module src');
        const root = await run(project(files), [
            'recall',
            '--path',
            'README.md',
        ]);
        assert.deepEqual(shownIds(root.out), []);
    });
    it('drops stopwords, folds plurals and splits tags on hyphens', async () => {
        const dir = project(
            records({
                token: { title: 'Token expiry' },
                query: { title: 'Query builder' },
                the: { title: 'The and for' },
                classy: { title: 'Class status analysis' },
                limit: { tags: '[rate-limit]' },
            }),
        );
        const r = await run(dir, [
            'recall',
            '--query',
            'the tokens queries limits class status analysis',
        ]);
        assert.deepEqual(shownIds(r.out).sort(), [
            'classy',
            'limit',
            'query',
            'token',
        ]);
        assert.equal(whyOf(r.out, 'token'), 'key token');
        assert.equal(whyOf(r.out, 'limit'), 'key limit');
        assert.equal(whyOf(r.out, 'classy'), 'key class, status, analysis');
    });
    it('matches bodies only for --query words', async () => {
        const files = records({
            zebra: {
                body: '# Plain\n\nThe zebra crossing.\n<!-- hidden -->\n',
            },
            hidden: { body: '# Plain\n\n<!-- giraffe -->\n' },
        });
        const fromPlan = await run(
            project({
                ...files,
                [`${RUN}/plan.md`]: plan({ Steps: 'zebra giraffe' }),
            }),
            ['recall', '--role', 'developer', '--run', RUN],
        );
        assert.deepEqual(shownIds(fromPlan.out), []);
        const query = await run(project(files), [
            'recall',
            '--query',
            'zebras giraffe',
        ]);
        assert.deepEqual(shownIds(query.out), ['zebra']);
        assert.equal(whyOf(query.out, 'zebra'), 'key zebra');
    });
    it('names the scope of a record matched on words only', async () => {
        const dir = project(
            records({
                billing: {
                    title: 'Billing rounding',
                    applies_to: '[src/billing]',
                },
            }),
        );
        const r = await run(dir, [
            'recall',
            '--path',
            'src/api/users.ts',
            '--query',
            'billing',
        ]);
        assert.equal(
            whyOf(r.out, 'billing'),
            'key billing; scoped to src/billing',
        );
    });
    it('joins every reason in the why column', async () => {
        const dir = project(
            records({
                auth: {
                    title: 'Token expiry',
                    tags: '[auth]',
                    applies_to: '[src/api]',
                },
            }),
        );
        const r = await run(dir, [
            'recall',
            '--path',
            'src/api/auth.ts',
            '--query',
            'token auth',
        ]);
        assert.equal(whyOf(r.out, 'auth'), 'path src/api; key token, auth');
    });
});

describe('recall sections', () => {
    const long = `# Rule\n\n${'Always do this. '.repeat(200)}\n`;
    it('prints critical records in full whatever the limit and budget', async () => {
        const dir = project(
            records({
                'crit-one': { priority: 'critical', body: long },
                'crit-two': { priority: 'critical', body: long },
                'crit-three': { priority: 'critical', body: long },
            }),
        );
        const r = await run(dir, ['recall', '--limit', '1', '--budget', '500']);
        assert.equal(r.code, 0, r.err);
        assert.deepEqual(inFull(r.out).sort(), [
            'crit-one',
            'crit-three',
            'crit-two',
        ]);
        assert.ok(r.out.includes(long), 'a body was cut');
        assert.match(
            r.out,
            /^Must follow \(critical\): 3 records, about \d+ tokens$/m,
        );
    });
    it('prints scoped critical records only where they apply, and names the rest', async () => {
        const files = records({
            'crit-billing': {
                priority: 'critical',
                applies_to: '[src/billing]',
            },
            'crit-auth': {
                priority: 'critical',
                applies_to: '[src/api/auth/token.ts]',
            },
            'crit-all': { priority: 'critical' },
        });
        const api = await run(project(files), [
            'recall',
            '--path',
            'src/api/users.ts',
        ]);
        assert.deepEqual(inFull(api.out).sort(), ['crit-all', 'crit-auth']);
        assert.equal(
            line(api.out, 'Critical elsewhere'),
            'Critical elsewhere (get if your work reaches it): crit-billing (src/billing)',
        );
        assert.ok(!shownIds(api.out).includes('crit-billing'));
        const none = await run(project(files), ['recall']);
        assert.deepEqual(inFull(none.out).sort(), [
            'crit-all',
            'crit-auth',
            'crit-billing',
        ]);
        assert.equal(line(none.out, 'Critical elsewhere'), undefined);
    });
    it('leaves out draft, superseded and archived records', async () => {
        const dir = project(
            records({
                'crit-draft': { priority: 'critical', status: 'draft' },
                'crit-old': {
                    priority: 'critical',
                    status: 'superseded',
                    superseded_by: 'a-record',
                },
                'old-match': { title: 'Token', status: 'archived' },
                'a-record': { title: 'Token' },
            }),
        );
        const r = await run(dir, ['recall', '--query', 'token']);
        assert.deepEqual(inFull(r.out), []);
        assert.deepEqual(shownIds(r.out), ['a-record']);
        assert.ok(!r.out.includes('crit-'), r.out);
        assert.ok(!r.out.includes('old-match'), r.out);
        assert.ok(r.out.includes('Matched: 1 of 1 active records'), r.out);
    });
    it('orders path, module, words then body, and ties by priority, keywords, updated and id', async () => {
        const dir = project(
            records({
                'body-hit': { body: '# Plain\n\nuser\n' },
                'words-one': { title: 'User' },
                'words-two': { title: 'User session' },
                'words-high': { title: 'User', priority: 'high' },
                'words-new': { title: 'User', updated: '2026-12-09' },
                'module-hit': { applies_to: '[src/api/auth/x.ts]' },
                'path-hit': { applies_to: '[src/api/users.ts]' },
            }),
        );
        const r = await run(dir, [
            'recall',
            '--path',
            'src/api/users.ts',
            '--query',
            'user session',
        ]);
        assert.deepEqual(shownIds(r.out), [
            'path-hit',
            'module-hit',
            'words-high',
            'words-two',
            'words-new',
            'words-one',
            'body-hit',
        ]);
    });
    it('stops at the limit and names the records it cut', async () => {
        const dir = project(
            records({
                'a-one': { title: 'User' },
                'a-two': { title: 'User' },
                'a-three': { title: 'User' },
                unrelated: {},
            }),
        );
        const r = await run(dir, ['recall', '--query', 'user', '--limit', '2']);
        assert.deepEqual(shownIds(r.out), ['a-one', 'a-three']);
        assert.equal(
            line(r.out, 'More matched'),
            'More matched (get them, or raise --limit or --budget): a-two',
        );
        assert.equal(line(r.out, 'Not matched: '), 'Not matched: unrelated');
        assert.ok(r.out.includes('Matched: 3 of 4 active records'), r.out);
    });
    it('names an unscoped word match cut behind more path matches than the limit', async () => {
        const all: Record<string, Fields> = {
            'pnpm-only': {
                title: 'Install with pnpm only',
                priority: 'high',
            },
        };
        for (let i = 0; i < 40; i += 1)
            all[`api-${String(i).padStart(2, '0')}`] = {
                applies_to: '[src/api]',
            };
        const r = await run(project(records(all)), [
            'recall',
            '--path',
            'src/api/users.ts',
            '--query',
            'pnpm',
        ]);
        assert.equal(shownIds(r.out).length, 30);
        assert.ok(!shownIds(r.out).includes('pnpm-only'));
        assert.match(
            line(r.out, 'More matched') ?? '',
            /^More matched \(get them, or raise --limit or --budget\): .*api-39, pnpm-only$/,
        );
    });
    const longIds = (prefix: string, n: number): string[] =>
        Array.from(
            { length: n },
            (_, i) => `${prefix}-${String(i).padStart(3, '0')}`,
        );
    const matchedIds = longIds('a-matched-record-with-a-long-id', 60);
    const unmatchedIds = longIds('an-unmatched-record-with-a-long-id', 60);
    const userRecords = (ids: string[]): Record<string, Fields> =>
        Object.fromEntries(ids.map((id) => [id, { title: 'User' }]));
    const plainRecords = (ids: string[]): Record<string, Fields> =>
        Object.fromEntries(ids.map((id) => [id, {}]));
    it('names the cut records when their ids exceed the budget', async () => {
        const r = await run(project(records(userRecords(matchedIds))), [
            'recall',
            '--query',
            'user',
            '--budget',
            '500',
        ]);
        const shown = shownIds(r.out);
        assert.ok(shown.length > 0 && shown.length < 60, r.out);
        assert.equal(
            line(r.out, 'More matched'),
            `More matched (get them, or raise --limit or --budget): ${matchedIds.slice(shown.length).join(', ')}`,
        );
    });
    it('names some cut records and counts the rest when the output cap is near', async () => {
        const dir = project(
            records({
                ...userRecords(matchedIds),
                ...plainRecords(unmatchedIds),
            }),
        );
        const r = await run(
            dir,
            ['recall', '--query', 'user', '--limit', '2'],
            { SHIELD_MEMORY_MAX_BYTES: '1500' },
        );
        assert.equal(r.code, 0, r.err);
        assert.ok(Buffer.byteLength(r.out) <= 1500, r.out);
        const more =
            /^More matched \(get them, or raise --limit or --budget\): (.+) and (\d+) more$/m.exec(
                r.out,
            );
        assert.ok(more !== null, r.out);
        const named = (more[1] ?? '').split(', ');
        assert.deepEqual(named, matchedIds.slice(2, 2 + named.length));
        assert.equal(named.length + Number(more[2]), 58);
        assert.ok(
            r.out.includes(
                '\n60 active records not matched; list shows them\n',
            ),
            r.out,
        );
    });
    it('still names the cut and unmatched records when a critical record is too long to fit', async () => {
        const all: Record<string, Fields> = {
            'crit-huge': {
                priority: 'critical',
                body: `# Rule\n\n${'Always do this first. '.repeat(1400)}\n`,
            },
            ...userRecords(matchedIds.slice(0, 40)),
            ...plainRecords(unmatchedIds.slice(0, 20)),
        };
        const r = await run(project(records(all)), [
            'recall',
            '--query',
            'user',
            '--limit',
            '5',
        ]);
        assert.equal(r.code, 0, r.err);
        assert.ok(
            r.out.includes(
                '\nLonger than the room left, printed anyway (read the output in full): crit-huge\n',
            ),
            r.out.slice(0, 400),
        );
        assert.equal(
            line(r.out, 'More matched'),
            `More matched (get them, or raise --limit or --budget): ${matchedIds.slice(5, 40).join(', ')}`,
        );
        assert.equal(
            line(r.out, 'Not matched: '),
            `Not matched: ${unmatchedIds.slice(0, 20).join(', ')}`,
        );
    });
    it('keeps only the room a short Not matched line needs when More matched is named', async () => {
        const dir = project(
            records({ ...userRecords(matchedIds.slice(0, 10)), u: {} }),
        );
        const args = ['recall', '--query', 'user', '--limit', '1'];
        const roomy = await run(dir, args);
        assert.equal(line(roomy.out, 'Not matched: '), 'Not matched: u');
        const exact = await run(dir, args, {
            SHIELD_MEMORY_MAX_BYTES: String(Buffer.byteLength(roomy.out)),
        });
        assert.equal(exact.out, roomy.out);
    });
    it('counts the cut records when not one id fits the output cap', async () => {
        const r = await run(
            project(records(userRecords(matchedIds))),
            ['recall', '--query', 'user', '--limit', '1'],
            { SHIELD_MEMORY_MAX_BYTES: '400' },
        );
        assert.equal(r.code, 0, r.err);
        assert.ok(Buffer.byteLength(r.out) <= 400, r.out);
        assert.ok(
            r.out.includes('\n59 more matched; raise --limit or --budget\n'),
            r.out,
        );
    });
    const crowded = (): Record<string, string> => {
        const all: Record<string, Fields> = {};
        for (let i = 0; i < 14; i += 1)
            all[`crit-${String(i).padStart(2, '0')}`] = {
                priority: 'critical',
                body: `# Rule\n\n${'Always do this first. '.repeat(80)}\n`,
            };
        for (let i = 0; i < 80; i += 1)
            all[`user-record-with-a-longer-id-${String(i).padStart(2, '0')}`] =
                { title: 'User', summary: 'A summary of moderate length.' };
        return records(all);
    };
    const crits = Array.from(
        { length: 14 },
        (_, i) => `crit-${String(i).padStart(2, '0')}`,
    );
    it('keeps recall within 25,000 bytes at the defaults and names the rest first', async () => {
        const r = await run(project(crowded()), ['recall', '--query', 'user']);
        assert.equal(r.code, 0, r.err);
        assert.ok(
            Buffer.byteLength(r.out) <= 25_000,
            String(Buffer.byteLength(r.out)),
        );
        const lines = r.out.split('\n');
        const header = lines.findIndex((l) => l.startsWith('Must follow'));
        assert.match(
            lines[header] ?? '',
            /^Must follow \(critical\): 14 records, /,
        );
        const printed = inFull(r.out);
        assert.ok(printed.length > 6 && printed.length < 14, r.out);
        assert.equal(
            lines[header + 1],
            `Get these now (critical, too long to print here): ${crits.filter((id) => !printed.includes(id)).join(', ')}`,
        );
        assert.ok(shownIds(r.out).length > 0, r.out);
    });
    it('stays within the bound at the largest limit and budget, apart from one record it notes', async () => {
        const r = await run(project(crowded()), [
            'recall',
            '--query',
            'user',
            '--limit',
            '200',
            '--budget',
            '6000',
        ]);
        assert.equal(r.code, 0, r.err);
        const printed = inFull(r.out);
        assert.ok(printed.length >= 1 && printed.length < 14, r.out);
        const lines = r.out.split('\n');
        const header = lines.findIndex((l) => l.startsWith('Must follow'));
        assert.equal(
            lines[header + 1],
            `Get these now (critical, too long to print here): ${crits.filter((id) => !printed.includes(id)).join(', ')}`,
        );
        const note = lines.indexOf(
            'Longer than the room left, printed anyway (read the output in full): crit-00',
        );
        if (note === -1)
            assert.ok(
                Buffer.byteLength(r.out) <= 25_000,
                String(Buffer.byteLength(r.out)),
            );
        else {
            assert.equal(note, header + 2);
            assert.deepEqual(printed, ['crit-00']);
            const record = r.out.slice(
                r.out.indexOf('==> '),
                r.out.indexOf('Matched: '),
            );
            assert.ok(
                Buffer.byteLength(r.out) - Buffer.byteLength(record) <= 25_000,
                String(Buffer.byteLength(r.out)),
            );
        }
    });
    it('prints more critical records in full when few rows match', async () => {
        const all: Record<string, Fields> = {};
        for (let i = 0; i < 14; i += 1)
            all[`crit-${String(i).padStart(2, '0')}`] = {
                priority: 'critical',
                body: `# Rule\n\n${'Always do this first. '.repeat(80)}\n`,
            };
        all['one-user'] = { title: 'User' };
        const r = await run(project(records(all)), [
            'recall',
            '--query',
            'user',
        ]);
        assert.equal(r.code, 0, r.err);
        assert.ok(Buffer.byteLength(r.out) <= 25_000);
        assert.ok(inFull(r.out).length >= 9, String(inFull(r.out).length));
        assert.equal(line(r.out, 'Longer than the room left'), undefined);
    });
    it('says which --query words it ignored', async () => {
        const r = await run(project(records({ a: { title: 'Token' } })), [
            'recall',
            '--query',
            'the token ui 42',
        ]);
        assert.equal(
            line(r.out, 'Ignored words'),
            'Ignored words (too common, too short or numbers): the, ui, 42',
        );
    });
    it('names unmatched records when their ids exceed the budget', async () => {
        const ids = longIds('an-unmatched-record-with-a-long-id', 200);
        const r = await run(project(records(plainRecords(ids))), [
            'recall',
            '--budget',
            '500',
        ]);
        assert.equal(r.code, 0, r.err);
        assert.equal(
            line(r.out, 'Not matched: '),
            `Not matched: ${ids.join(', ')}`,
        );
    });
    it('names some unmatched records and counts the rest when the output cap is near', async () => {
        const dir = project(records(plainRecords(unmatchedIds)));
        const r = await run(dir, ['recall'], {
            SHIELD_MEMORY_MAX_BYTES: '1200',
        });
        assert.equal(r.code, 0, r.err);
        assert.ok(Buffer.byteLength(r.out) <= 1200, r.out);
        const not = /^Not matched: (.+) and (\d+) more; list shows them$/m.exec(
            r.out,
        );
        assert.ok(not !== null, r.out);
        const named = (not[1] ?? '').split(', ');
        assert.deepEqual(named, unmatchedIds.slice(0, named.length));
        assert.equal(named.length + Number(not[2]), 60);
        const none = await run(dir, ['recall'], {
            SHIELD_MEMORY_MAX_BYTES: '200',
        });
        assert.ok(
            none.out.includes(
                '\n60 active records not matched; list shows them\n',
            ),
            none.out,
        );
    });
    it('ends with the footers, and prints No records. when there are none', async () => {
        const dir = project({
            '.memory/records/broken.md': 'no frontmatter\n',
            '.memory/pitfalls.md': '# Pitfalls\n\nTabs break the build.\n',
        });
        const r = await run(dir, ['recall']);
        assert.equal(r.code, 0, r.err);
        assert.deepEqual(r.out.trimEnd().split('\n').slice(1), [
            'No records.',
            'Unreadable, run check: .memory/records/broken.md',
            'Older log, nothing left to move, only text outside entries: .memory/pitfalls.md (read it too)',
        ]);
    });
    it('names an older log with an entry as not yet moved', async () => {
        const dir = project({
            '.memory/pitfalls.md':
                '# Pitfalls\n\nOur own intro.\n\n### 01/12/2026: Tabs\n\nTabs break the build.\n',
        });
        const r = await run(dir, ['recall']);
        assert.equal(
            r.out.trimEnd().split('\n').at(-1),
            'Older log, not yet moved into records: .memory/pitfalls.md (read it too)',
        );
    });
    it('describes the task on the first line', async () => {
        const dir = project({
            ...records({ 'a-record': {} }),
            [`${RUN}/brief.md`]: 'Rework the users endpoint.\n',
            [`${RUN}/plan.md`]: plan({
                Outcome:
                    '`a/1.ts` `a/2.ts` `a/3.ts` `a/4.ts` `a/5.ts` `a/6.ts`',
            }),
        });
        const r = await run(dir, ['recall', '--run', RUN]);
        assert.equal(
            firstLine(r.out),
            'Memory for the Dispatcher: 6 paths (a/1.ts, a/2.ts, a/3.ts, a/4.ts, a/5.ts, …), 3 keywords from brief.md, plan.md; module depth 2, limit 30, budget 3000 tokens',
        );
    });
});

/** Distinct made-up words with letters only, so none is a stopword or a number. */
const madeUp = (n: number, stem = 'qz'): string[] =>
    Array.from(
        { length: n },
        (_, i) =>
            `${stem}${String.fromCharCode(97 + Math.floor(i / 26))}${String.fromCharCode(97 + (i % 26))}`,
    );

describe('recall main and key words', () => {
    it('says on the first line when the 50 most used words are main', async () => {
        const dir = project({
            ...records({ 'a-record': {} }),
            [`${RUN}/plan.md`]: plan({ Outcome: madeUp(61).join(' ') }),
        });
        const r = await run(dir, [
            'recall',
            '--role',
            'developer',
            '--run',
            RUN,
        ]);
        assert.equal(
            firstLine(r.out),
            'Memory for developer: 0 paths, 61 keywords (the 50 most used are main) from plan.md; module depth 2, limit 30, budget 3000 tokens',
        );
        const few = await run(
            project({
                ...records({ 'a-record': {} }),
                [`${RUN}/plan.md`]: plan({ Outcome: madeUp(50).join(' ') }),
            }),
            ['recall', '--role', 'developer', '--run', RUN],
        );
        assert.ok(firstLine(few.out).includes(', 50 keywords from plan.md;'));
    });
    it('ranks a record with more key words above records with more common words', async () => {
        const dir = project(
            records({
                'common-a': { title: 'Report export schedule' },
                'common-b': { title: 'Report export schedule' },
                'common-c': { title: 'Report export schedule' },
                rare: { title: 'Cron daylight' },
            }),
        );
        const r = await run(dir, [
            'recall',
            '--query',
            'cron daylight report export schedule',
        ]);
        assert.deepEqual(shownIds(r.out), [
            'rare',
            'common-a',
            'common-b',
            'common-c',
        ]);
        assert.equal(whyOf(r.out, 'rare'), 'key cron, daylight');
        assert.equal(
            whyOf(r.out, 'common-a'),
            'words report, export, schedule',
        );
    });
    it('puts key words after the path and before words, tags and body', async () => {
        const dir = project(
            records({
                target: {
                    title: 'Cron daylight report',
                    tags: '[scheduling]',
                    applies_to: '[src/jobs]',
                },
                'other-a': { title: 'Report', tags: '[scheduling]' },
                'other-b': { title: 'Report', tags: '[scheduling]' },
            }),
        );
        const r = await run(dir, [
            'recall',
            '--path',
            'src/jobs/run.ts',
            '--query',
            'cron daylight report scheduling',
        ]);
        assert.equal(
            whyOf(r.out, 'target'),
            'path src/jobs; key cron, daylight; words report; tag scheduling',
        );
    });
    it('counts a word in at most 1 in 20 records, and at least 2, as key', async () => {
        const at = (n: number): Record<string, Fields> => {
            const all: Record<string, Fields> = {};
            for (let i = 0; i < 3; i += 1)
                all[`sprocket-${i}`] = { title: 'Sprocket' };
            for (let i = 0; i < 4; i += 1)
                all[`widget-${i}`] = { title: 'Widget' };
            for (let i = 0; i < 2; i += 1) all[`gear-${i}`] = { title: 'Gear' };
            for (let i = 9; i < n; i += 1)
                all[`filler-${String(i).padStart(2, '0')}`] = {};
            return all;
        };
        const query = ['recall', '--query', 'sprocket widget gear'];
        const sixty = await run(project(records(at(60))), query);
        assert.equal(whyOf(sixty.out, 'sprocket-0'), 'key sprocket');
        assert.equal(whyOf(sixty.out, 'widget-0'), 'words widget');
        assert.equal(whyOf(sixty.out, 'gear-0'), 'key gear');
        const twenty = await run(project(records(at(20))), query);
        assert.equal(whyOf(twenty.out, 'sprocket-0'), 'words sprocket');
        assert.equal(whyOf(twenty.out, 'gear-0'), 'key gear');
    });
    it('takes main words by use, ties by first use, and --query words always', async () => {
        const twice = madeUp(55);
        const [early, late] = [twice[0] ?? '', twice[51] ?? ''];
        const dir = project({
            ...records({
                'r-early': { title: early },
                'r-late': { title: late },
                'r-lonely': { title: 'Lonely' },
                'r-solo': { title: 'Solo' },
            }),
            [`${RUN}/plan.md`]: plan({
                Outcome: `${twice.join(' ')} lonely ${twice.join(' ')}`,
            }),
        });
        const r = await run(dir, [
            'recall',
            '--role',
            'developer',
            '--run',
            RUN,
            '--query',
            'solo',
        ]);
        assert.ok(
            firstLine(r.out).includes(
                ', 57 keywords (the 50 most used are main) from plan.md, --query;',
            ),
            r.out,
        );
        assert.equal(whyOf(r.out, 'r-early'), `key ${early}`);
        assert.equal(whyOf(r.out, 'r-late'), `words ${late}`);
        assert.equal(whyOf(r.out, 'r-lonely'), 'words lonely');
        assert.equal(whyOf(r.out, 'r-solo'), 'key solo');
    });
});

describe('recall leaves run files out of task paths', () => {
    it('refuses run-file names, .shield paths and run logs, and keeps the rest', async () => {
        const refused = [
            'brief.md',
            'ticket.md',
            'plan.md',
            'plan-v2.md',
            'design.md',
            'ia.md',
            'ux.md',
            'seo.md',
            'summary.md',
            'answers-1.md',
            'develop-0.md',
            'escalate-1.md',
            'review-2.md',
            'test-1.md',
            'acceptance-1.md',
            'memory-product-owner.md',
            'memory-seo-and-analytics-analyst.md',
            '.shield/runs/x/plan.md',
            'logs/developer-0-1.log',
        ];
        const dir = project({
            [`${RUN}/plan.md`]: plan({
                Steps: [...refused, 'docs/plan.md', 'src/brief.md', 'notes.md']
                    .map((p) => `\`${p}\``)
                    .join(' '),
            }),
        });
        const r = await run(dir, [
            'recall',
            '--role',
            'developer',
            '--run',
            RUN,
        ]);
        assert.ok(
            firstLine(r.out).includes(
                ': 3 paths (docs/plan.md, src/brief.md, notes.md), ',
            ),
            r.out,
        );
        const given = await run(dir, ['recall', '--path', 'brief.md']);
        assert.ok(
            firstLine(given.out).includes(': 1 paths (brief.md), '),
            given.out,
        );
    });
    it('prints every critical record when a plan names only run files', async () => {
        const dir = project({
            ...records({
                'crit-billing': {
                    priority: 'critical',
                    applies_to: '[src/billing]',
                },
                'crit-all': { priority: 'critical' },
            }),
            [`${RUN}/plan.md`]: plan({ Steps: 'Read `brief.md` first.' }),
        });
        const r = await run(dir, [
            'recall',
            '--role',
            'developer',
            '--run',
            RUN,
        ]);
        assert.deepEqual(inFull(r.out).sort(), ['crit-all', 'crit-billing']);
    });
});

describe('recall strategies', () => {
    const files = {
        ...records({
            'cache-pitfall': { type: 'pitfall', title: 'Cache warmup' },
            'cache-decision': { type: 'decision', title: 'Cache warmup' },
        }),
        [`${RUN}/brief.md`]: 'Cache warmup.\n',
        [`${RUN}/plan.md`]: plan({ Steps: 'Cache warmup.' }),
    };
    it("orders tied records by the role's types", async () => {
        const tester = await run(project(files), [
            'recall',
            '--role',
            'tester',
            '--run',
            RUN,
        ]);
        assert.deepEqual(shownIds(tester.out), [
            'cache-pitfall',
            'cache-decision',
        ]);
        const architect = await run(project(files), [
            'recall',
            '--role',
            'architect',
            '--run',
            RUN,
        ]);
        assert.deepEqual(shownIds(architect.out), [
            'cache-decision',
            'cache-pitfall',
        ]);
    });
    it('orders tied records by the default types for a role without a strategy', async () => {
        const order = [
            'decision',
            'convention',
            'architecture',
            'pitfall',
            'knowledge',
        ];
        const r = await run(
            project({
                ...records(
                    Object.fromEntries(
                        order.map((type) => [
                            `cache-${type}`,
                            { type, title: 'Cache warmup' },
                        ]),
                    ),
                ),
                [`${RUN}/brief.md`]: 'Cache warmup.\n',
            }),
            ['recall', '--role', 'designer', '--run', RUN],
        );
        assert.deepEqual(
            shownIds(r.out),
            order.map((type) => `cache-${type}`),
        );
    });
    const everywhere = {
        [`${RUN}/brief.md`]: '`b/brief.ts`\n',
        [`${RUN}/ticket.md`]: '`t/ticket.ts`\n',
        [`${RUN}/plan.md`]: plan({
            Outcome: '`p/outcome.ts`',
            'Acceptance criteria': '`p/ac.ts`',
            Steps: '`p/steps.ts`',
            Verification: '`p/verification.ts`',
            Background: '`p/background.ts`',
            Design: '`p/design.ts`',
        }),
    };
    for (const [role, paths] of [
        ['architect', 'b/brief.ts, t/ticket.ts'],
        ['developer', 't/ticket.ts, p/outcome.ts, p/steps.ts'],
        ['reviewer', 't/ticket.ts, p/outcome.ts, p/ac.ts, p/steps.ts'],
        ['writer', 't/ticket.ts, p/outcome.ts, p/steps.ts'],
        ['editor', 't/ticket.ts, p/outcome.ts, p/ac.ts, p/steps.ts'],
        ['tester', 't/ticket.ts, p/ac.ts, p/steps.ts, p/verification.ts'],
        ['product-owner', 'b/brief.ts, t/ticket.ts, p/outcome.ts, p/ac.ts'],
        ['product-manager', 'b/brief.ts, t/ticket.ts, p/outcome.ts, p/ac.ts'],
        ...[
            'designer',
            'information-architect',
            'ux-designer',
            'seo-and-analytics-analyst',
        ].map((role) => [
            role,
            'b/brief.ts, t/ticket.ts, p/outcome.ts, p/ac.ts, p/design.ts',
        ]),
    ])
        it(`the ${role} reads only its own run text`, async () => {
            const r = await run(project(everywhere), [
                'recall',
                '--role',
                role!,
                '--run',
                RUN,
            ]);
            assert.ok(firstLine(r.out).includes(` paths (${paths}), `), r.out);
        });
    it('the Dispatcher reads the brief, ticket and Outcome', async () => {
        const r = await run(project(everywhere), ['recall', '--run', RUN]);
        assert.ok(
            firstLine(r.out).includes(
                '3 paths (b/brief.ts, t/ticket.ts, p/outcome.ts), ',
            ),
            r.out,
        );
    });
});

describe('recall settings', () => {
    const many = records({
        'a-one': { title: 'User' },
        'a-two': { title: 'User' },
        'a-three': { title: 'User' },
    });
    it('uses workflow.md lines, and flags over them', async () => {
        const dir = project({
            ...many,
            '.memory/workflow.md':
                '# Workflow\n\n## Memory\n\n- Memory limit: 2\n  <!-- note -->\n- Memory budget: 1000\n- Module depth: 3\n\n## Notes\n\n- Memory limit: 1\n',
        });
        const r = await run(dir, ['recall', '--query', 'user']);
        assert.ok(
            firstLine(r.out).endsWith(
                'module depth 3, limit 2, budget 1000 tokens',
            ),
            r.out,
        );
        assert.equal(shownIds(r.out).length, 2);
        const flagged = await run(dir, [
            'recall',
            '--query',
            'user',
            '--limit',
            '5',
            '--budget',
            '600',
        ]);
        assert.ok(
            firstLine(flagged.out).endsWith('limit 5, budget 600 tokens'),
            flagged.out,
        );
        assert.equal(shownIds(flagged.out).length, 3);
    });
    it('ignores an invalid line and says so', async () => {
        const dir = project({
            '.memory/workflow.md':
                '## Memory\n\n- Memory limit: 500\n- Memory budget: lots\n- Module depth: 0\n',
        });
        const r = await run(dir, ['recall']);
        assert.equal(r.code, 0, r.err);
        assert.ok(
            firstLine(r.out).endsWith(
                'module depth 2, limit 30, budget 3000 tokens',
            ),
        );
        for (const expected of [
            'Ignored .memory/workflow.md "- Memory limit: 500"; using 30',
            'Ignored .memory/workflow.md "- Memory budget: lots"; using 3000',
            'Ignored .memory/workflow.md "- Module depth: 0"; using 2',
        ])
            assert.ok(r.out.includes(`\n${expected}\n`), r.out);
    });
    it('ignores a symlinked workflow.md', async () => {
        const dir = project({
            'elsewhere.md': '## Memory\n\n- Memory limit: 2\n',
        });
        mkdirSync(join(dir, '.memory'));
        symlinkSync(
            join(dir, 'elsewhere.md'),
            join(dir, '.memory/workflow.md'),
        );
        const r = await run(dir, ['recall']);
        assert.ok(firstLine(r.out).endsWith('limit 30, budget 3000 tokens'));
    });
});

describe('search', () => {
    const files = records({
        zebra: { body: '# Plain\n\nThe zebra crossing.\n' },
        'zebra-pitfall': {
            type: 'pitfall',
            title: 'Zebra stripes',
            tags: '[stripes]',
        },
        'old-zebra': {
            title: 'Zebra',
            status: 'superseded',
            superseded_by: 'zebra',
        },
        'crit-zebra': { title: 'Zebra rule', priority: 'critical' },
        'api-thing': { applies_to: '[src/api]' },
        unrelated: {},
    });
    it('matches bodies, prints no Must follow section and counts the rest', async () => {
        const r = await run(project(files), ['search', 'zebras']);
        assert.equal(r.code, 0, r.err);
        assert.deepEqual(shownIds(r.out), [
            'crit-zebra',
            'zebra-pitfall',
            'zebra',
        ]);
        assert.equal(whyOf(r.out, 'zebra'), 'key zebra');
        assert.ok(!r.out.includes('Must follow'), r.out);
        assert.equal(
            r.out.trimEnd().split('\n').at(-1),
            '2 other active records not matched',
        );
    });
    it('filters by type and tag, and --all adds other statuses', async () => {
        const typed = await run(project(files), [
            'search',
            'zebra',
            '--type',
            'pitfall',
        ]);
        assert.deepEqual(shownIds(typed.out), ['zebra-pitfall']);
        const tagged = await run(project(files), [
            'search',
            '--tag',
            'stripes',
        ]);
        assert.deepEqual(shownIds(tagged.out), ['zebra-pitfall']);
        const all = await run(project(files), ['search', 'zebra', '--all']);
        assert.ok(shownIds(all.out).includes('old-zebra'), all.out);
    });
    it('says which words it ignored', async () => {
        const r = await run(project(files), [
            'search',
            'change',
            'ui',
            'zebra',
        ]);
        assert.equal(
            r.out.split('\n')[0],
            'Ignored words (too common, too short or numbers): change, ui',
        );
        const none = await run(project(files), ['search', 'zebra']);
        assert.equal(line(none.out, 'Ignored words'), undefined);
    });
    it('lists a body word that many titles hold under body, not key', async () => {
        const dir = project(
            records({
                'stripe-a': { title: 'Stripe' },
                'stripe-b': { title: 'Stripe' },
                'stripe-c': { title: 'Stripe' },
                inside: { body: '# Plain\n\nA stripe.\n' },
            }),
        );
        const r = await run(dir, ['search', 'stripe']);
        assert.equal(whyOf(r.out, 'inside'), 'body stripe');
        assert.equal(whyOf(r.out, 'stripe-a'), 'words stripe');
    });
    it('names the records it cut past the budget', async () => {
        const ids = Array.from(
            { length: 60 },
            (_, i) =>
                `a-matched-record-with-a-long-id-${String(i).padStart(3, '0')}`,
        );
        const r = await run(
            project(
                records(
                    Object.fromEntries(
                        ids.map((id) => [id, { title: 'User' }]),
                    ),
                ),
            ),
            ['search', 'user', '--budget', '500'],
        );
        const shown = shownIds(r.out);
        assert.ok(shown.length > 0 && shown.length < 60, r.out);
        assert.equal(
            line(r.out, 'More matched'),
            `More matched (get them, or raise --limit or --budget): ${ids.slice(shown.length).join(', ')}`,
        );
    });
    it('matches --path by path and module', async () => {
        const r = await run(project(files), [
            'search',
            '--path',
            'src/api/users.ts',
        ]);
        assert.deepEqual(shownIds(r.out), ['api-thing']);
        assert.equal(whyOf(r.out, 'api-thing'), 'path src/api');
    });
});
