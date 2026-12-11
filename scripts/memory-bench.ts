// Development helper for shield's own source; it is not installed.
//
//   node scripts/memory-bench.ts [--markdown]
//
// Runs the cases in tests/fixtures/memory-bench/ through the memory script's
// recall and search, against the corpus written out as records, and prints, per
// case and in totals for recall and for search apart: matched and shown records,
// the records cut by the limit or budget (named, or only counted), how many
// expected records were shown or named, how many shown records were relevant
// (precision), critical coverage, and about how many tokens the reading cost
// against the baseline. The cost is the command's output plus `get` of the
// expected records it didn't print in full. The baseline is what rule 2 read
// before: `list`, then `get` of the expected records and every active critical
// one. A search is a follow-up to a recall, so its saving says little alone and
// is kept out of the recall totals.
//
// The script's stopword list was tuned on these fixtures, so the token figures
// flatter it; real runs are measured separately (MEM1 run 4). The key-word
// constants (main words and the rare share) were chosen on a real project,
// measured locally, and only aggregate numbers were recorded. `first 10` counts
// the expected records in the first 10 rows or printed in full; a case's `top`
// records must be there.
import { execFileSync } from 'node:child_process';
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const ROOT = resolve(import.meta.dirname, '..');
const SCRIPT = join(ROOT, '.agents/scripts/shield-memory.mjs');
const FIXTURES = join(ROOT, 'tests/fixtures/memory-bench');
const HEADER = 'id\ttype\tstatus\tpriority\tupdated\ttitle\tsummary\twhy';

const Corpus = z.array(
    z.object({
        id: z.string(),
        type: z.string(),
        status: z.string(),
        priority: z.string(),
        tags: z.array(z.string()),
        applies_to: z.array(z.string()),
        title: z.string(),
        summary: z.string(),
        body: z.string(),
        updated: z.string(),
        supersedes: z.array(z.string()).optional(),
        superseded_by: z.string().optional(),
    }),
);
type RecordData = z.infer<typeof Corpus>[number];

const Cases = z.array(
    z.object({
        name: z.string().regex(/^[a-z0-9-]+$/),
        role: z.string().optional(),
        command: z.enum(['recall', 'search']).optional(),
        files: z
            .object({
                brief: z.string().optional(),
                ticket: z.string().optional(),
                plan: z.string().optional(),
            })
            .optional(),
        planFile: z
            .string()
            .regex(/^[a-z0-9-]+\.md$/)
            .optional(),
        paths: z.array(z.string()).optional(),
        query: z.string().optional(),
        words: z.array(z.string()).optional(),
        expected: z.array(z.string()),
        mandatory: z.array(z.string()),
        stretch: z.array(z.string()),
        top: z.array(z.string()).optional(),
    }),
);
type Case = z.infer<typeof Cases>[number];

export interface CaseResult {
    name: string;
    role: string;
    command: 'recall' | 'search';
    planBytes: number;
    matched: number;
    cut: number;
    named: number;
    shown: number;
    expectedFound: number;
    expected: number;
    firstTen: number;
    relevantShown: number;
    criticalInFull: number;
    mandatory: number;
    stretchFound: number;
    stretch: number;
    tokens: number;
    baselineTokens: number;
    missingExpected: string[];
    missingMandatory: string[];
    missingTop: string[];
}

export type Totals = Omit<
    CaseResult,
    | 'name'
    | 'role'
    | 'command'
    | 'planBytes'
    | 'missingExpected'
    | 'missingMandatory'
    | 'missingTop'
>;

export interface BenchReport {
    cases: CaseResult[];
    recall: Totals;
    search: Totals;
}

const MORE =
    /^More matched \(get them, or raise --limit or --budget\): (.*?)(?: and (\d+) more)?$/m;
const FIRST = 10;
const COUNTED = /^(\d+) more matched; raise --limit or --budget$/m;

const tokens = (text: string): number => Math.ceil(Buffer.byteLength(text) / 4);

function recordText(r: RecordData): string {
    const links = (ids: string[]) =>
        `[${ids.map((id) => `"[[${id}]]"`).join(', ')}]`;
    return [
        '---',
        'schema_version: 1',
        `id: ${r.id}`,
        `type: ${r.type}`,
        `title: ${JSON.stringify(r.title)}`,
        `summary: ${JSON.stringify(r.summary)}`,
        `status: ${r.status}`,
        `priority: ${r.priority}`,
        `created: ${r.updated}`,
        `updated: ${r.updated}`,
        'last_verified:',
        `tags: [${r.tags.join(', ')}]`,
        `applies_to: [${r.applies_to.map((p) => JSON.stringify(p)).join(', ')}]`,
        'related: []',
        `supersedes: ${links(r.supersedes ?? [])}`,
        `superseded_by:${r.superseded_by === undefined ? '' : ` "[[${r.superseded_by}]]"`}`,
        '---',
        '',
        r.body,
    ].join('\n');
}

function memory(dir: string, args: string[]): string {
    return execFileSync(process.execPath, [SCRIPT, ...args], {
        cwd: dir,
        encoding: 'utf8',
        env: { PATH: process.env.PATH ?? '' },
        maxBuffer: 16 * 1024 * 1024,
    });
}

function rowIds(out: string): string[] {
    const lines = out.split('\n');
    const start = lines.indexOf(HEADER);
    if (start === -1) return [];
    const ids: string[] = [];
    for (const line of lines.slice(start + 1)) {
        const cells = line.split('\t');
        if (cells.length !== 8) break;
        ids.push(cells[0] ?? '');
    }
    return ids;
}

function runCase(
    dir: string,
    c: Case,
    critical: string[],
    list: string,
): CaseResult {
    const command = c.command ?? 'recall';
    const files =
        c.planFile === undefined
            ? c.files
            : {
                  ...c.files,
                  plan: readFileSync(join(FIXTURES, c.planFile), 'utf8'),
              };
    const args: string[] = [command];
    if (command === 'search') args.push(...(c.words ?? []));
    else {
        if (c.role !== undefined) args.push('--role', c.role);
        if (files !== undefined) {
            const run = `.shield/runs/${c.name}`;
            mkdirSync(join(dir, run), { recursive: true });
            for (const [name, text] of Object.entries(files))
                if (text !== undefined)
                    writeFileSync(join(dir, run, `${name}.md`), text);
            args.push('--run', run);
        }
        if (c.query !== undefined) args.push('--query', c.query);
    }
    for (const path of c.paths ?? []) args.push('--path', path);
    const out = memory(dir, args);
    const inFull = [
        ...out.matchAll(/^==> \.memory\/records\/(.+)\.md <==$/gm),
    ].map((m) => m[1] ?? '');
    const rows = rowIds(out);
    const shown = new Set([...inFull, ...rows]);
    const more = MORE.exec(out);
    const named = (more?.[1] ?? '').split(', ').filter((id) => id !== '');
    const unnamed = Number(more?.[2] ?? 0);
    const first = new Set([...inFull, ...rows.slice(0, FIRST)]);
    const found = new Set([...shown, ...named]);
    const relevant = new Set([...c.expected, ...c.mandatory, ...c.stretch]);
    const toGet = c.expected.filter((id) => !inFull.includes(id));
    const after = toGet.length === 0 ? '' : memory(dir, ['get', ...toGet]);
    const baselineGet = [...new Set([...c.expected, ...critical])];
    const baseline =
        list +
        (baselineGet.length === 0 ? '' : memory(dir, ['get', ...baselineGet]));
    return {
        name: c.name,
        role: command === 'search' ? '-' : (c.role ?? 'dispatcher'),
        command,
        planBytes: Buffer.byteLength(files?.plan ?? ''),
        matched: Number(/^Matched: (\d+) of/m.exec(out)?.[1] ?? 0),
        cut: named.length + unnamed + Number(COUNTED.exec(out)?.[1] ?? 0),
        named: named.length,
        shown: shown.size,
        expectedFound: c.expected.filter((id) => found.has(id)).length,
        expected: c.expected.length,
        firstTen: c.expected.filter((id) => first.has(id)).length,
        relevantShown: [...shown].filter((id) => relevant.has(id)).length,
        criticalInFull: c.mandatory.filter((id) => inFull.includes(id)).length,
        mandatory: c.mandatory.length,
        stretchFound: c.stretch.filter((id) => shown.has(id)).length,
        stretch: c.stretch.length,
        tokens: tokens(out) + tokens(after),
        baselineTokens: tokens(baseline),
        missingExpected: c.expected.filter((id) => !found.has(id)),
        missingMandatory: c.mandatory.filter((id) => !inFull.includes(id)),
        missingTop: (c.top ?? []).filter((id) => !first.has(id)),
    };
}

function totals(results: CaseResult[]): Totals {
    const sum = (key: keyof Totals) => results.reduce((n, r) => n + r[key], 0);
    return {
        matched: sum('matched'),
        cut: sum('cut'),
        named: sum('named'),
        shown: sum('shown'),
        expectedFound: sum('expectedFound'),
        expected: sum('expected'),
        firstTen: sum('firstTen'),
        relevantShown: sum('relevantShown'),
        criticalInFull: sum('criticalInFull'),
        mandatory: sum('mandatory'),
        stretchFound: sum('stretchFound'),
        stretch: sum('stretch'),
        tokens: sum('tokens'),
        baselineTokens: sum('baselineTokens'),
    };
}

export function runBench(): BenchReport {
    const corpus = Corpus.parse(
        JSON.parse(readFileSync(join(FIXTURES, 'corpus.json'), 'utf8')),
    );
    const cases = Cases.parse(
        JSON.parse(readFileSync(join(FIXTURES, 'cases.json'), 'utf8')),
    );
    const dir = mkdtempSync(join(tmpdir(), 'shield-memory-bench-'));
    try {
        mkdirSync(join(dir, '.memory/records'), { recursive: true });
        for (const r of corpus)
            writeFileSync(
                join(dir, `.memory/records/${r.id}.md`),
                recordText(r),
            );
        const critical = corpus
            .filter((r) => r.status === 'active' && r.priority === 'critical')
            .map((r) => r.id);
        const list = memory(dir, ['list']);
        const results = cases.map((c) => runCase(dir, c, critical, list));
        return {
            cases: results,
            recall: totals(results.filter((r) => r.command === 'recall')),
            search: totals(results.filter((r) => r.command === 'search')),
        };
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

const ratio = (part: number, whole: number): string =>
    whole === 0 ? '-' : `${part}/${whole}`;
const percent = (part: number, whole: number): string =>
    whole === 0 ? '-' : `${Math.round((part / whole) * 100)}%`;

export function render(report: BenchReport, markdown: boolean): string {
    const header = [
        'case',
        'role',
        'matched',
        'cut',
        'named',
        'shown',
        'expected',
        'first 10',
        'precision',
        'critical',
        'stretch',
        'tokens',
        'baseline',
        'saving',
    ];
    const cells = (name: string, role: string, r: Totals) => [
        name,
        role,
        String(r.matched),
        String(r.cut),
        String(r.named),
        String(r.shown),
        ratio(r.expectedFound, r.expected),
        ratio(r.firstTen, r.expected),
        percent(r.relevantShown, r.shown),
        ratio(r.criticalInFull, r.mandatory),
        ratio(r.stretchFound, r.stretch),
        String(r.tokens),
        String(r.baselineTokens),
        percent(r.baselineTokens - r.tokens, r.baselineTokens),
    ];
    const rows = [
        ...report.cases.map((r) => cells(r.name, r.role, r)),
        cells('recall total', '-', report.recall),
        cells('search total', '-', report.search),
    ];
    if (markdown) {
        const line = (row: string[]) => `| ${row.join(' | ')} |`;
        return `${[line(header), `|${header.map(() => '---').join('|')}|`, ...rows.map(line)].join('\n')}\n`;
    }
    const widths = header.map((h, i) =>
        Math.max(h.length, ...rows.map((r) => r[i]!.length)),
    );
    return `${[header, ...rows]
        .map((row) =>
            row
                .map((c, i) =>
                    i < 2 ? c.padEnd(widths[i]!) : c.padStart(widths[i]!),
                )
                .join('  ')
                .trimEnd(),
        )
        .join('\n')}\n`;
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
    const args = process.argv.slice(2);
    if (args.some((a) => a !== '--markdown')) {
        process.stderr.write(
            'usage: node scripts/memory-bench.ts [--markdown]\n',
        );
        process.exitCode = 2;
    } else process.stdout.write(render(runBench(), args.length > 0));
}
