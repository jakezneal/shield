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
import { basename, join, resolve } from 'node:path';
import { after, describe, it } from 'node:test';

const SCRIPT = resolve(
    import.meta.dirname,
    '../../.agents/scripts/shield-backlog.mjs',
);

const work = realpathSync(mkdtempSync(join(tmpdir(), 'shield-backlog-')));
const project = join(work, 'project');
const exports = join(work, 'exports');
mkdirSync(project);
mkdirSync(exports);

after(() => rmSync(work, { recursive: true, force: true }));

interface Result {
    code: number;
    out: string;
    err: string;
    ms: number;
}

function run(
    args: string[],
    env: Record<string, string> = {},
): Promise<Result> {
    const started = Date.now();
    return new Promise((done) => {
        execFile(
            process.execPath,
            [SCRIPT, ...args],
            {
                cwd: project,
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
                    ms: Date.now() - started,
                }),
        );
    });
}

let count = 0;
function file(name: string, text: string, dir = exports): string {
    count += 1;
    const sub = join(dir, String(count));
    mkdirSync(sub);
    const path = join(sub, name);
    writeFileSync(path, text);
    return path;
}

const firstLine = (out: string): string => out.split('\n')[0] ?? '';
const csvCell = (value: string): string => `"${value.replace(/"/g, '""')}"`;
const csv = (rows: string[][], end = '\n'): string =>
    rows.map((r) => r.map(csvCell).join(',')).join(end) + end;
const absent = (out: string, words: string[]): void => {
    for (const word of words) assert.ok(!out.includes(word), word);
};

const JIRA_HEADERS = [
    'Summary',
    'Issue key',
    'Issue id',
    'Issue Type',
    'Status',
    'Status Category',
    'Priority',
    'Assignee',
    'Reporter',
    'Creator',
    'Watchers',
    'Watchers',
    'Labels',
    'Labels',
    'Sprint',
    'Inward issue link (Blocks)',
    'Outward issue link (Relates)',
    'Custom field (Story Points)',
    'Parent',
    'Parent summary',
    'Created',
    'Updated',
    'Description',
    'Comment',
    'Assignee Id',
];

const jiraRow = (fields: Record<string, string>): string[] =>
    JIRA_HEADERS.map((h) => fields[h] ?? '');

const JIRA = [
    JIRA_HEADERS,
    [
        'Checkout fails, sometimes',
        'ABC-1',
        '98765',
        'Story',
        'To Do',
        'To Do',
        'High',
        'Jane Assignee',
        'Bob Reporter',
        'Carol Creator',
        'Dan Watcher',
        'Erin Watcher',
        'payments',
        'mobile',
        'Sprint 4',
        'ABC-9',
        'ABC-7',
        '5',
        'ABC-100',
        'Checkout epic',
        '01/Dec/26 9:00 AM',
        '05/Dec/26 2:00 PM',
        'Steps:\n1. Pay "twice"\n\nAsk jane.doe@example.com or [~accountid:557058:abc123] or [~fred]',
        'Secret comment text',
        '557058:zzz999',
    ],
    jiraRow({
        Summary: 'Already shipped',
        'Issue key': 'ABC-2',
        Status: 'In Review',
        'Status Category': 'Done',
    }),
    jiraRow({ Summary: 'Dropped', 'Issue key': 'ABC-3', Status: "Won't Do" }),
];

describe('shield-backlog.mjs', () => {
    it('prints usage and exits 2 with no arguments', async () => {
        const r = await run([]);
        assert.equal(r.code, 2);
        assert.match(
            r.err,
            /Usage: node \.agents\/scripts\/shield-backlog\.mjs <file>/,
        );
        assert.equal(r.out, '');
    });

    describe('a Jira CSV export', () => {
        let r: Result;
        it('parses quoting, CRLF and a BOM, and counts open and closed items', async () => {
            r = await run([file('jira.csv', `﻿${csv(JIRA, '\r\n')}`)]);
            assert.equal(r.code, 0, r.err);
            assert.equal(
                firstLine(r.out),
                'backlog csv items 3 open 1 closed 2 shown 1 not-shown 0',
            );
            assert.ok(
                r.out.includes(
                    '\nABC-1 | Story | To Do | High | Checkout fails, sometimes\n',
                ),
                r.out,
            );
        });
        it('joins repeated headers and keeps only the backlog fields', () => {
            assert.ok(
                r.out.includes(
                    '  labels: payments, mobile; parent: ABC-100, Checkout epic; links: in (Blocks) ABC-9, out (Relates) ABC-7; estimate: 5; sprint: Sprint 4; created: 01/Dec/26 9:00 AM; updated: 05/Dec/26 2:00 PM\n',
                ),
                r.out,
            );
        });
        it('collapses the description and masks emails and mentions', () =>
            assert.ok(
                r.out.includes(
                    '  Steps: 1. Pay "twice" Ask [email removed] or [person] or [person]\n',
                ),
                r.out,
            ));
        it("never prints people's columns or closed items", () =>
            absent(r.out, [
                'Jane',
                'Bob',
                'Carol',
                'Watcher',
                'Secret comment',
                'jane.doe',
                'abc123',
                'zzz999',
                'fred',
                '98765',
                'ABC-2',
                'ABC-3',
                'Already shipped',
                '\r',
                '﻿',
            ]));
    });

    it('reads TSV, in file order', async () => {
        const r = await run([
            file(
                'board.tsv',
                'Key\tTitle\tState\tTags\tAssignee\nT-2\tSecond\tTodo\tui\tJane Doe\nT-1\tFirst\tDoing\t\tJane Doe\n',
            ),
        ]);
        assert.equal(r.code, 0, r.err);
        assert.equal(
            r.out,
            'backlog tsv items 2 open 2 closed 0 shown 2 not-shown 0\nT-2 | - | Todo | - | Second\n  labels: ui\nT-1 | - | Doing | - | First\n',
        );
    });

    it('leaves out every done-like status', async () => {
        const closed = [
            'Done',
            'closed',
            'Resolved',
            "Won't Do",
            'Won’t Fix',
            'Cancelled',
            'Canceled',
            'REJECTED',
            ' Duplicate ',
        ];
        const rows = [
            ['Key', 'Summary', 'Status'],
            ...closed.map((s, i) => [`C-${i}`, `Closed ${i}`, s]),
            ['O-1', 'Still open', 'Selected for Development'],
        ];
        const r = await run([file('statuses.csv', csv(rows))]);
        assert.equal(
            firstLine(r.out),
            `backlog csv items 10 open 1 closed 9 shown 1 not-shown 0`,
        );
        assert.ok(!r.out.includes('C-'), r.out);
    });

    it('reads a Trello board export without members, actions or closed cards', async () => {
        const board = {
            name: 'Client board',
            members: [
                { id: 'mem1', fullName: 'Jane Doe', username: 'janedoe' },
            ],
            actions: [
                {
                    memberCreator: { fullName: 'Jane Doe' },
                    data: { text: 'Secret comment text' },
                },
            ],
            lists: [
                { id: 'l1', name: 'Backlog', closed: false },
                { id: 'l2', name: 'Old ideas', closed: true },
            ],
            labels: [{ id: 'g1', name: 'Bug', color: 'red' }],
            cards: [
                {
                    idShort: 7,
                    name: 'Card one',
                    idList: 'l1',
                    idLabels: ['g1'],
                    idMembers: ['mem1'],
                    desc: 'Ask janedoe@example.com',
                    due: '2027-01-05T12:00:00.000Z',
                    dateLastActivity: '2026-12-01T10:00:00.000Z',
                    closed: false,
                },
                {
                    idShort: 8,
                    name: 'Archived card',
                    idList: 'l1',
                    closed: true,
                },
                { idShort: 9, name: 'In a closed list', idList: 'l2' },
            ],
        };
        const r = await run([file('board.json', JSON.stringify(board))]);
        assert.equal(r.code, 0, r.err);
        assert.equal(
            r.out,
            'backlog trello items 3 open 1 closed 2 shown 1 not-shown 0\n7 | - | Backlog | - | Card one\n  labels: Bug; due: 2027-01-05T12:00:00.000Z; updated: 2026-12-01T10:00:00.000Z\n  Ask [email removed]\n',
        );
    });

    it('reads a Trello CSV export, leaving out archived cards', async () => {
        const rows = [
            [
                'Card ID',
                'Card Name',
                'Card URL',
                'Card Description',
                'Labels',
                'Members',
                'List Name',
                'Archived',
            ],
            [
                'a1b2',
                'Live card',
                'https://trello.com/c/xyz/1',
                'Text',
                'Bug (red)',
                'Jane Doe',
                'To do',
                'false',
            ],
            ['c3d4', 'Gone card', '', '', '', 'Jane Doe', 'To do', 'TRUE'],
        ];
        const r = await run([file('trello.csv', csv(rows))]);
        assert.equal(
            firstLine(r.out),
            'backlog csv items 2 open 1 closed 1 shown 1 not-shown 0',
        );
        assert.ok(r.out.includes('a1b2 | - | To do | - | Live card'), r.out);
        absent(r.out, ['Jane', 'trello.com', 'Gone card']);
    });

    it('reads a JSON array, printing nested names', async () => {
        const items = [
            {
                key: 'L-1',
                title: 'Do the thing',
                status: { name: 'Todo', id: 'st1' },
                priority: { value: 'Urgent' },
                labels: [{ name: 'api' }, { name: 'auth' }],
                estimate: 3,
                assignee: { name: 'Jane Doe', email: 'jane@example.com' },
                comments: [{ body: 'Secret comment text' }],
            },
            {
                key: 'L-2',
                title: 'Finished',
                statusCategory: { name: 'Done' },
            },
            'not an item',
        ];
        const r = await run([file('items.json', JSON.stringify(items))]);
        assert.equal(r.code, 0, r.err);
        assert.equal(
            r.out,
            'backlog json items 2 open 1 closed 1 shown 1 not-shown 0\nL-1 | - | Todo | Urgent | Do the thing\n  labels: api, auth; estimate: 3\n',
        );
    });

    it('prints Markdown and text as given, masked', async () => {
        const text =
            '# Backlog\n\n- Login: ask ops@example.com\n- Export, from [~accountid:abc]\n';
        const r = await run([file('backlog.md', text)]);
        assert.equal(r.code, 0, r.err);
        assert.equal(
            r.out,
            'backlog text items 3 open 3 closed 0 shown 3 not-shown 0\n# Backlog\n\n- Login: ask [email removed]\n- Export, from [person]\n',
        );
    });

    it('stops text before 25,000 characters', async () => {
        const line = 'x'.repeat(99);
        const r = await run([file('long.txt', `${line}\n`.repeat(2000))]);
        const [head, ...rest] = r.out.split('\n');
        const shown = Number(/ shown (\d+) /.exec(head ?? '')?.[1]);
        assert.ok(r.out.length < 25_000, String(r.out.length));
        assert.equal(rest.filter((l) => l !== '').length, shown);
        assert.equal(
            head,
            `backlog text items 2000 open 2000 closed 0 shown ${shown} not-shown ${2000 - shown}`,
        );
        assert.ok(shown > 200, String(shown));
    });

    describe('caps', () => {
        it('prints at most 100 open items', async () => {
            const rows = [['Key', 'Summary', 'Status']];
            for (let i = 1; i <= 250; i++)
                rows.push([`K-${i}`, `Item ${i}`, 'Open']);
            rows.push(['K-X', 'Closed one', 'Done']);
            const r = await run([file('many.csv', csv(rows))]);
            assert.equal(
                firstLine(r.out),
                'backlog csv items 251 open 250 closed 1 shown 100 not-shown 150',
            );
            assert.ok(r.out.includes('\nK-100 |'));
            assert.ok(!r.out.includes('\nK-101 |'));
        });
        it('cuts descriptions to 300 characters and other values to 200, after masking', async () => {
            const rows = [
                ['Key', 'Summary', 'Labels', 'Description'],
                [
                    'K-1',
                    `${'İ'.repeat(190)} long.name@example.com tail`,
                    'l'.repeat(300),
                    `${'d'.repeat(270)} first.last.longer.name@example-company.com\n\n${'e'.repeat(600)}`,
                ],
            ];
            const r = await run([file('long.csv', csv(rows))]);
            const lines = r.out.split('\n');
            const title = lines[1]!.split(' | ')[4]!;
            assert.equal(title.length, 200);
            assert.ok(title.startsWith(`${'İ'.repeat(190)} [email`), title);
            assert.ok(title.endsWith('...'));
            assert.equal(lines[2], `  labels: ${'l'.repeat(197)}...`);
            assert.equal(lines[3]!.length, 2 + 300);
            assert.ok(lines[3]!.includes(' [email removed] eee'), lines[3]);
            absent(r.out, ['long.n', 'first.l', 'example']);
        });
        it('stops before 25,000 characters and counts the rest as not shown', async () => {
            const rows = [
                ['Key', 'Summary', 'Labels', 'Sprint', 'Parent', 'Description'],
            ];
            for (let i = 1; i <= 200; i++)
                rows.push([
                    `K-${i}`,
                    's'.repeat(300),
                    'l'.repeat(300),
                    'p'.repeat(300),
                    'e'.repeat(300),
                    'd'.repeat(500),
                ]);
            const r = await run([file('wide.csv', csv(rows))]);
            const shown = Number(/ shown (\d+) /.exec(firstLine(r.out))?.[1]);
            assert.ok(r.out.length < 25_000, String(r.out.length));
            assert.ok(shown > 0 && shown < 100, String(shown));
            assert.equal(
                firstLine(r.out),
                `backlog csv items 200 open 200 closed 0 shown ${shown} not-shown ${200 - shown}`,
            );
            assert.equal(r.out.match(/^K-\d+ \|/gm)?.length, shown);
        });
    });

    it('stays fast on hostile input', async () => {
        const hostile = [
            'a'.repeat(2_000_000),
            `${'c'.repeat(1_000_000)}@`,
            '@'.repeat(500_000),
            'b.'.repeat(500_000),
            '[~'.repeat(500_000),
            `x@${'y'.repeat(1_000_000)}`,
        ].join(' ');
        const r = await run([
            file('hostile.csv', `Key,Description\nH-1,"${hostile}`),
        ]);
        assert.equal(r.code, 0, r.err);
        assert.ok(r.ms < 5000, String(r.ms));
        assert.equal(
            firstLine(r.out),
            'backlog csv items 1 open 1 closed 0 shown 1 not-shown 0',
        );
    });

    describe('stays linear on malformed shapes', () => {
        const fast = async (name: string, text: string): Promise<Result> => {
            const r = await run([file(name, text)]);
            assert.equal(r.code, 0, r.err);
            assert.ok(r.ms < 5000, String(r.ms));
            return r;
        };
        it('a header row far wider than its rows', async () => {
            const n = 100_000;
            const r = await fast(
                'ragged.csv',
                `${','.repeat(n)}\n${'x\n'.repeat(n)}`,
            );
            assert.equal(
                firstLine(r.out),
                `backlog csv items ${n} open ${n} closed 0 shown 100 not-shown ${n - 100}`,
            );
        });
        it('one row under many repeated Labels headers', async () => {
            const n = 150_000;
            const header = Array.from({ length: n }, () => 'Labels').join(',');
            const row = Array.from({ length: n }, (_, i) => `label${i}`).join(
                ',',
            );
            const r = await fast('labels.csv', `${header}\n${row}\n`);
            assert.match(r.out, /\n {2}labels: label0, label1, /);
        });
        it('a JSON item with many link keys', async () => {
            const item = Object.fromEntries(
                Array.from({ length: 150_000 }, (_, i) => [
                    `Inward issue link ${i}`,
                    `ABC-${i}`,
                ]),
            );
            const r = await fast('links.json', JSON.stringify([item]));
            assert.match(r.out, /\n {2}links: in 0 ABC-0, in 1 ABC-1, /);
        });
    });

    describe('masking', () => {
        let r: Result;
        it('masks addresses in any script, zero-width tricks and @mentions', async () => {
            const rows = [
                ['Key', 'Summary', 'Description'],
                [
                    'M-1',
                    'Ask jose@exámple.com and józef.kowalski@example.com',
                    [
                        'rené.dupont@exemple.fr',
                        'user@пример.рф',
                        'a\u{1D49C}b@example.com',
                        'john\u200B@example.com',
                        'thanks @janedoe.',
                        '(@bob_smith)',
                        'mail me@x',
                    ].join(' '),
                ],
            ];
            r = await run([file('unicode.csv', csv(rows))]);
            assert.equal(r.code, 0, r.err);
            assert.ok(
                r.out.includes(
                    'M-1 | - | - | - | Ask [email removed] and [email removed]\n',
                ),
                r.out,
            );
            assert.ok(
                r.out.includes(
                    '  [email removed] [email removed] [email removed] [email removed] thanks [person]. ([person]) mail me@x\n',
                ),
                r.out,
            );
        });
        it('leaves no part of a masked name or address', () =>
            absent(r.out, [
                'jose',
                'jó',
                'rené',
                'dupont',
                'пример',
                '\u{1D49C}',
                'john',
                'janedoe',
                'bob_smith',
                '\u200B',
            ]));
        it('masks @mentions in a Trello description and in text', async () => {
            const board = {
                lists: [{ id: 'l1', name: 'To do' }],
                cards: [
                    {
                        idShort: 1,
                        name: 'Card',
                        idList: 'l1',
                        desc: '@janedoe please check with ann@example.com',
                    },
                ],
            };
            const trello = await run([
                file('mentions.json', JSON.stringify(board)),
            ]);
            assert.ok(
                trello.out.includes(
                    '  [person] please check with [email removed]\n',
                ),
                trello.out,
            );
            const text = await run([file('mentions.md', '- ask @janedoe\n')]);
            assert.ok(text.out.endsWith('\n- ask [person]\n'), text.out);
        });
    });

    describe('masking edge cases', () => {
        const description = async (
            name: string,
            text: string,
        ): Promise<string> => {
            const r = await run([
                file(
                    name,
                    csv([
                        ['Key', 'Description'],
                        ['E-1', text],
                    ]),
                ),
            ]);
            assert.equal(r.code, 0, r.err);
            return r.out.split('\n')[2] ?? '';
        };
        it('stops an address where text without spaces goes on', async () => {
            const cases = [
                [
                    '連絡はjohn@example.comまで2日以内に',
                    '連絡は[email removed]まで2日以内に',
                ],
                ['ติดต่อjohn@example.comภายใน2วัน', 'ติดต่อ[email removed]ภายใน2วัน'],
                [
                    '请发邮件到john@example.com或致电400-123',
                    '请发邮件到[email removed]或致电400-123',
                ],
                ['user@例子.中国', '[email removed]'],
                ['see john@example.com2', 'see [email removed]'],
                ['mail info@例え.jp now', 'mail [email removed] now'],
                ['mail user@example.中国 now', 'mail [email removed] now'],
                [
                    'mail info@サーバー.example.com now',
                    'mail [email removed] now',
                ],
                ['jane@例え.jpまで', '[email removed]まで'],
            ];
            for (const [given, wanted] of cases)
                assert.equal(
                    await description('spaceless.csv', given!),
                    `  ${wanted}`,
                );
        });
        it('keeps apostrophes in addresses, and masks @names after any sign', async () => {
            const out = await description(
                'signs.csv',
                "sean.o'brien@contoso.com mary-jane.o'neill@contoso.ie _@janedoe_ .@carol -@dave mail me@x",
            );
            assert.equal(
                out,
                '  [email removed] [email removed] _[person]_ .[person] -[person] mail me@x',
            );
        });
    });

    describe('joined fields', () => {
        const labels = async (values: string[]): Promise<string> => {
            const r = await run([
                file(
                    'labels.csv',
                    csv([
                        ['Key', ...values.map(() => 'Labels')],
                        ['J-1', ...values],
                    ]),
                ),
            ]);
            assert.equal(r.code, 0, r.err);
            return r.out.split('\n')[2] ?? '';
        };
        it('end with ... when a value was left out', async () =>
            assert.equal(
                await labels([
                    `a${' '.repeat(150)}b`,
                    `c${' '.repeat(150)}d`,
                    'e',
                ]),
                '  labels: a b, c d, ...',
            ));
        it('end with ... when the cut drops the last value', async () => {
            const out = await labels([
                'a'.repeat(97),
                'b'.repeat(97),
                'c',
                'd',
            ]);
            assert.ok(out.endsWith('...'), out);
            assert.equal(out.length, '  labels: '.length + 200);
        });
    });

    describe('the output fits the shell tool in bytes', () => {
        it('for a Cyrillic export', async () => {
            const rows = [['Key', 'Summary', 'Description']];
            for (let i = 1; i <= 150; i++)
                rows.push([
                    `R-${i}`,
                    `Задача номер ${i}`,
                    'Описание задачи. '.repeat(20),
                ]);
            const r = await run([file('russian.csv', csv(rows))]);
            const shown = Number(/ shown (\d+) /.exec(firstLine(r.out))?.[1]);
            assert.ok(
                Buffer.byteLength(r.out) < 25_000,
                String(Buffer.byteLength(r.out)),
            );
            assert.ok(shown > 10 && shown < 100, String(shown));
        });
        it('for Chinese text', async () => {
            const r = await run([
                file('chinese.txt', `${'任务说明'.repeat(25)}\n`.repeat(500)),
            ]);
            const shown = Number(/ shown (\d+) /.exec(firstLine(r.out))?.[1]);
            assert.ok(
                Buffer.byteLength(r.out) < 25_000,
                String(Buffer.byteLength(r.out)),
            );
            assert.ok(shown > 10 && shown < 500, String(shown));
        });
    });

    it('keeps the 20 MB limit when the size override is not a positive number', async () => {
        const big = file('huge.csv', `Key\n${'A'.repeat(21 * 1024 * 1024)}\n`);
        for (const value of ['abc', '0', '-5', '']) {
            const r = await run([big], { SHIELD_BACKLOG_MAX_BYTES: value });
            assert.equal(r.code, 1, value);
            assert.match(r.err, /over 20 MB/, value);
        }
    });

    describe('refusals', () => {
        const refused = async (
            args: string[],
            pattern: RegExp,
            env: Record<string, string> = {},
        ): Promise<void> => {
            const r = await run(args, env);
            assert.equal(r.code, 1, r.out);
            assert.equal(r.out, '');
            assert.match(r.err, pattern);
            assert.equal(r.err.trimEnd().split('\n').length, 1, r.err);
        };
        const INSIDE = /inside the folder shield is installed in/;

        it('a file inside the current folder', () =>
            refused([file('in.csv', 'Key\nA-1\n', project)], INSIDE));
        it('a file inside it through ..', () => {
            const path = file('in.csv', 'Key\nA-1\n', project);
            const through = `${exports}/../${basename(project)}/${basename(join(path, '..'))}/in.csv`;
            return refused([through], INSIDE);
        });
        it('a link outside to a file inside', () => {
            const target = file('target.csv', 'Key\nA-1\n', project);
            const link = join(exports, 'link.csv');
            symlinkSync(target, link);
            return refused([link], INSIDE);
        });
        it('a missing file', () =>
            refused([join(exports, 'missing.csv')], /wasn't found/));
        it('a folder', () => {
            const dir = join(exports, 'folder.csv');
            mkdirSync(dir);
            return refused([dir], /isn't a file/);
        });
        it('a spreadsheet, asking for CSV', () =>
            refused([file('sheet.xlsx', 'PK')], /save it as CSV/));
        it('another kind of file', () =>
            refused(
                [file('notes.pdf', '%PDF')],
                /\.csv, \.tsv, \.json, \.md or \.txt/,
            ));
        it('a file over the size limit', () =>
            refused(
                [file('big.csv', 'Key\n' + 'A-1\n'.repeat(100))],
                /over 100 bytes/,
                {
                    SHIELD_BACKLOG_MAX_BYTES: '100',
                },
            ));
        it('JSON that is not valid', () =>
            refused([file('bad.json', '{"cards": [')], /isn't valid JSON/));
        it('JSON that is neither a Trello board nor a list of items', () =>
            refused(
                [file('other.json', '{"issues": []}')],
                /Trello board export or a list of items/,
            ));
    });
});
