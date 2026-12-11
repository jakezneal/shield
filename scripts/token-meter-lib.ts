// Development only: it is not installed.
//
// Transcripts are private. Nothing read from one reaches the output or an error
// message, apart from counts, role ids, model ids and scenario ids.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { z } from 'zod';
import { catalogue } from '../catalogue.ts';
import { Die } from '../src/die.ts';
import { isObject } from '../src/guards.ts';

export const CONFIRMED_VERSION = '2.1.331';

interface Price {
    input: number;
    write5m: number;
    write1h: number;
    read: number;
    output: number;
}

/** Prices that depend on how many tokens a request's prompt has, cache reads and writes included. */
interface Tiered {
    promptsUpTo: number;
    short: Price;
    long: Price;
}

const MODEL_PRICES: Record<string, Price | Tiered> = {
    'claude-opus-5-5': {
        input: 4,
        write5m: 5,
        write1h: 8,
        read: 0.2,
        output: 20,
    },
    'claude-sonnet-5-5': {
        input: 2,
        write5m: 2.5,
        write1h: 4,
        read: 0.1,
        output: 10,
    },
    'claude-haiku-5-5': {
        promptsUpTo: 100_000,
        short: {
            input: 0.1,
            write5m: 0.125,
            write1h: 0.2,
            read: 0.01,
            output: 0.5,
        },
        long: {
            input: 0.5,
            write5m: 0.625,
            write1h: 1,
            read: 0.05,
            output: 2.5,
        },
    },
};

/** List prices in USD per million tokens. */
export const PRICES = { date: '2026-12-05', models: MODEL_PRICES };

export type Count = number | 'unknown';

export interface Usage {
    turns: Count;
    input: Count;
    cacheWrites: Count;
    cacheReads: Count;
    output: Count;
    cost: Count;
}

const MemoryKind = {
    Script: 'script',
    Records: 'records',
    OlderLogs: 'olderLogs',
    RunCopy: 'runCopy',
    Other: 'other',
} as const;
type MemoryKindType = (typeof MemoryKind)[keyof typeof MemoryKind];

const KIND_ORDER = Object.values(MemoryKind);

/** Bytes of tool results that read memory, by kind. */
export interface Memory extends Record<MemoryKindType, Count> {
    calls: Count;
    bytes: Count;
    /** Estimated tokens of cache reads the results cost later: tokens times the responses after. */
    carried: Count;
}

export interface Row extends Usage {
    role: string;
    round: Count | '-';
    model: string;
    resumed: number | '-';
    dispatches: number | '-';
    planWords: Count | '-';
    memory: Memory;
}

export interface Findings {
    blocker: number;
    major: number;
    minor: number;
    unclassified: number;
}

export interface Report {
    rows: Row[];
    dispatcher: Row;
    byRole: Row[];
    total: Row;
    fixRounds: Count;
    /** From brief.md: none without a line, unknown for a name the catalogue doesn't have. */
    scenario: string;
    findings: { name: string; counts: Findings | 'unknown' }[];
    notes: string[];
}

const lineSchema = z.object({ type: z.string() });
const assistantSchema = z.object({
    message: z.object({
        id: z.string(),
        model: z.string(),
        usage: z.record(z.string(), z.unknown()).optional(),
        content: z.unknown(),
    }),
});
const agentSchema = z.object({
    id: z.string(),
    input: z.object({ subagent_type: z.string(), prompt: z.string() }),
});
const textBlocksSchema = z.array(
    z.object({ type: z.literal('text'), text: z.string() }),
);
const metaSchema = z.object({
    toolUseId: z.string(),
    agentType: z.string(),
    spawnDepth: z.unknown().optional(),
});

/** The only reasons a refusal gives, keyed by the path of a Zod issue. */
const REASONS: Record<string, string> = {
    type: 'a line has no string type',
    message: 'a response has no message',
    'message.id': 'a response has no message id',
    'message.model': 'a response has no model',
    'message.usage': "a response's usage is not an object",
    id: 'a dispatch has no id',
    input: 'a dispatch has no input',
    'input.subagent_type': 'a dispatch has no subagent type',
    'input.prompt': 'a dispatch has no prompt',
    toolUseId: 'a meta file has no toolUseId',
    agentType: 'a meta file has no agentType',
};

function refuse(label: string, reason: string, line?: number): never {
    const at = line === undefined ? '' : `, line ${line}`;
    throw new Die(
        `${label}: unrecognised Claude Code transcript format (${reason}${at}). Confirmed on Claude Code ${CONFIRMED_VERSION}.`,
        2,
    );
}

function check<T>(
    schema: z.ZodType<T>,
    value: unknown,
    label: string,
    line: number,
): T {
    const result = schema.safeParse(value);
    if (result.success) return result.data;
    const path = result.error.issues[0]?.path.join('.') ?? '';
    return refuse(label, REASONS[path] ?? 'unexpected shape', line);
}

function readText(path: string, label: string): string {
    try {
        return readFileSync(path, 'utf8');
    } catch {
        throw new Die(`${label}: cannot be read`, 2);
    }
}

function parseObject(
    text: string,
    label: string,
    what: string,
    line: number,
): Record<string, unknown> {
    let value: unknown;
    try {
        value = JSON.parse(text);
    } catch {
        // never the parser's message: it quotes the input
        return refuse(label, `${what} is not JSON`, line);
    }
    if (!isObject(value) || Array.isArray(value))
        return refuse(label, `${what} is not an object`, line);
    return value;
}

interface ToolUse {
    id: unknown;
    name: string;
    input: unknown;
    line: number;
}

interface Response {
    id: string;
    model: string;
    usage: Record<string, unknown>;
    hasUsage: boolean;
    tools: ToolUse[];
}

interface Transcript {
    /** One per message id, in order of first appearance. */
    responses: Response[];
    /** Tool result text by tool use id. It is only ever counted, never printed. */
    results: Map<string, string>;
    otherVersion: boolean;
}

/** Null for a shape the meter doesn't recognise. */
function resultText(content: unknown): string | null {
    if (typeof content === 'string') return content;
    const parsed = textBlocksSchema.safeParse(content);
    return parsed.success ? parsed.data.map((b) => b.text).join('\n') : null;
}

function collectResults(message: unknown, results: Map<string, string>): void {
    if (!isObject(message) || !Array.isArray(message.content)) return;
    for (const block of message.content) {
        if (!isObject(block) || block.type !== 'tool_result') continue;
        const text = resultText(block.content);
        if (typeof block.tool_use_id === 'string' && text !== null)
            results.set(block.tool_use_id, text);
    }
}

function readTranscript(path: string, label: string): Transcript {
    const responses = new Map<string, Response>();
    const results = new Map<string, string>();
    let otherVersion = false;
    readText(path, label)
        .split('\n')
        .forEach((text, index) => {
            if (text.trim() === '') return;
            const n = index + 1;
            const line = parseObject(text, label, 'a line', n);
            const { type } = check(lineSchema, line, label, n);
            if (
                line.version !== undefined &&
                line.version !== CONFIRMED_VERSION
            )
                otherVersion = true;
            if (type === 'user') collectResults(line.message, results);
            if (type !== 'assistant' || line.isApiErrorMessage) return;
            if (isObject(line.message) && line.message.model === '<synthetic>')
                return;
            const { message } = check(assistantSchema, line, label, n);
            let response = responses.get(message.id);
            if (!response) {
                response = {
                    id: message.id,
                    model: message.model,
                    usage: {},
                    hasUsage: false,
                    tools: [],
                };
                responses.set(message.id, response);
            }
            // one response is split over several lines, each repeating its usage
            if (message.usage) {
                response.usage = message.usage;
                response.hasUsage = true;
            }
            if (!Array.isArray(message.content)) return;
            for (const block of message.content) {
                if (isObject(block) && block.type === 'tool_use')
                    response.tools.push({
                        id: block.id,
                        name: String(block.name),
                        input: block.input,
                        line: n,
                    });
            }
        });
    return { responses: [...responses.values()], results, otherVersion };
}

interface Dispatch {
    toolUseId: string;
    role: string;
    round: Count;
    run: string | null;
}

function toDispatch(use: ToolUse, label: string): Dispatch {
    const { id, input } = check(agentSchema, use, label, use.line);
    const role = /^shield-([a-z-]+)$/.exec(input.subagent_type)?.[1] ?? 'other';
    const round = /Round:\s*(\d+)/.exec(input.prompt)?.[1];
    const folder = /Run folder:\s*`?([^`\s]+)/.exec(input.prompt)?.[1];
    const run = folder ? basename(folder.replace(/[/.,;:]+$/, '')) : null;
    return {
        toolUseId: id,
        role,
        round: round === undefined ? 'unknown' : Number(round),
        run,
    };
}

interface Session {
    main: Transcript;
    dispatches: Dispatch[];
    /** toolUseId to agent id and transcript path (null when the file is missing). */
    agents: Map<string, { agentId: string; path: string | null }>;
    metas: { agentId: string; toolUseId: string; nested: boolean }[];
    label: string;
}

function readSession(path: string, label: string): Session {
    const main = readTranscript(path, label);
    if (!main.responses.some((r) => r.hasUsage))
        refuse(label, 'no response has usage');
    const uses = main.responses
        .flatMap((r) => r.tools)
        .filter((t) => t.name === 'Agent');
    const dispatches = uses.map((use) => toDispatch(use, label));
    const agents: Session['agents'] = new Map();
    const metas: Session['metas'] = [];
    const folder = join(path.replace(/\.jsonl$/, ''), 'subagents');
    const hasFolder = existsSync(folder) && statSync(folder).isDirectory();
    if (uses.length > 0 && !hasFolder)
        refuse(
            label,
            'it has dispatches but no subagents folder',
            uses[0]!.line,
        );
    if (hasFolder) {
        for (const name of readdirSync(folder).sort()) {
            const agentId = /^agent-(.+)\.meta\.json$/.exec(name)?.[1];
            if (agentId === undefined) continue;
            const metaLabel = `${label}, meta file`;
            const meta = check(
                metaSchema,
                parseObject(
                    readText(join(folder, name), metaLabel),
                    metaLabel,
                    'a meta file',
                    1,
                ),
                metaLabel,
                1,
            );
            const file = join(folder, `agent-${agentId}.jsonl`);
            agents.set(meta.toolUseId, {
                agentId,
                path: existsSync(file) ? file : null,
            });
            metas.push({
                agentId,
                toolUseId: meta.toolUseId,
                nested:
                    typeof meta.spawnDepth === 'number' && meta.spawnDepth > 1,
            });
        }
    }
    return { main, dispatches, agents, metas, label };
}

const count = (value: unknown): Count =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0
        ? value
        : 'unknown';

const add = (values: Count[]): Count =>
    values.reduce<Count>(
        (sum, v) =>
            sum === 'unknown' || v === 'unknown' ? 'unknown' : sum + v,
        0,
    );

function costOf({ model, usage }: Response): Count {
    if (!Object.hasOwn(PRICES.models, model)) return 'unknown';
    const listed = PRICES.models[model]!;
    let price: Price;
    if ('promptsUpTo' in listed) {
        const prompt = add(
            [
                usage.input_tokens,
                usage.cache_creation_input_tokens,
                usage.cache_read_input_tokens,
            ].map(count),
        );
        if (prompt === 'unknown') return 'unknown';
        price = prompt > listed.promptsUpTo ? listed.long : listed.short;
    } else {
        price = listed;
    }
    const { speed, inference_geo: geo, server_tool_use: server } = usage;
    if (speed !== undefined && speed !== null && speed !== 'standard')
        return 'unknown';
    if (geo !== undefined && geo !== null && geo !== 'global') return 'unknown';
    // server tools such as web search are charged per use, which the table does not price
    if (Object.values(server ?? {}).some((n) => typeof n === 'number' && n > 0))
        return 'unknown';
    const split = isObject(usage.cache_creation) ? usage.cache_creation : {};
    const parts = [
        [usage.input_tokens, price.input],
        [split.ephemeral_5m_input_tokens, price.write5m],
        [split.ephemeral_1h_input_tokens, price.write1h],
        [usage.cache_read_input_tokens, price.read],
        [usage.output_tokens, price.output],
    ] satisfies [unknown, number][];
    return add(
        parts.map(([tokens, rate]) => {
            const n = count(tokens);
            return n === 'unknown' ? n : (n * rate) / 1_000_000;
        }),
    );
}

function sumResponses(responses: Response[]): Usage {
    const field = (name: string): Count =>
        add(responses.map((r) => count(r.usage[name])));
    return {
        turns: responses.length,
        input: field('input_tokens'),
        cacheWrites: field('cache_creation_input_tokens'),
        cacheReads: field('cache_read_input_tokens'),
        output: field('output_tokens'),
        cost: add(responses.map(costOf)),
    };
}

const NO_USAGE = {
    turns: 'unknown',
    input: 'unknown',
    cacheWrites: 'unknown',
    cacheReads: 'unknown',
    output: 'unknown',
    cost: 'unknown',
} satisfies Usage;

/** Model ids only: anything else a transcript holds in that field is not printed. */
function modelsOf(responses: Response[]): string {
    const ids = responses.map((r) =>
        /^claude-[a-z0-9-]{1,60}$/.test(r.model) ? r.model : 'other',
    );
    return [...new Set(ids)].join('+') || 'unknown';
}

function runRefs(input: unknown): string[] {
    return [
        ...(JSON.stringify(input) ?? '').matchAll(
            /\.shield\/runs\/(\d{4}-\d{2}-\d{2}-[A-Za-z0-9-]+)/g,
        ),
    ].map((m) => m[1]!);
}

/** Words in what an agent's tool calls on this run's plan returned. */
function planWordsOf(transcripts: Transcript[], slug: string): Count {
    const uses = new Map(
        transcripts
            .flatMap((t) => t.responses)
            .flatMap((r) => r.tools)
            .map((use) => [String(use.id), use]),
    );
    const results = new Map(transcripts.flatMap((t) => [...t.results]));
    const counted = [...uses].filter(
        ([, use]) =>
            JSON.stringify(use.input)?.includes('plan.md') &&
            runRefs(use.input).every((ref) => ref === slug),
    );
    return add(
        counted.map(([id, use]) => {
            let text = results.get(id);
            // Claude Code saves an oversized result to a file and keeps only a preview
            if (text === undefined || text.startsWith('<persisted-output>'))
                return 'unknown';
            // Read numbers each line, and the numbers are not the plan's words
            if (use.name === 'Read')
                text = text.replace(/^[ \t]*\d+(\t|\u2192)/gm, '');
            return text.split(/\s+/).filter(Boolean).length;
        }),
    );
}

const NO_MEMORY = {
    calls: 'unknown',
    script: 'unknown',
    records: 'unknown',
    olderLogs: 'unknown',
    runCopy: 'unknown',
    other: 'unknown',
    bytes: 'unknown',
    carried: 'unknown',
} satisfies Memory;

function memoryKind(
    use: ToolUse,
    saved: Map<string, MemoryKindType>,
): MemoryKindType | null {
    if (!isObject(use.input)) return null;
    const input = use.input;
    const fields = (...keys: string[]): string =>
        keys
            .map((key) => input[key])
            .filter((v): v is string => typeof v === 'string')
            .join('\n');
    let named: string;
    if (use.name === 'Bash') {
        named = fields('command');
        if (/\bnode\s+["']?(?:[^\s;&|"']*\/)?shield-memory\.mjs\b/.test(named))
            return MemoryKind.Script;
    } else if (use.name === 'Read') {
        named = fields('file_path');
        const inherited = saved.get(named);
        if (inherited) return inherited;
    } else if (use.name === 'Grep') {
        named = fields('path', 'glob');
    } else if (use.name === 'Glob') {
        named = fields('pattern', 'path');
    } else {
        return null;
    }
    if (named.includes('.memory/records')) return MemoryKind.Records;
    if (/\.memory\/(?:decisions|pitfalls)\.md/.test(named))
        return MemoryKind.OlderLogs;
    if (/\.shield\/runs\/[^/\s"']+\/memory-[a-z-]+\.md/.test(named))
        return MemoryKind.RunCopy;
    if (/(?:^|[\s/"'=])\.memory(?![\w.-])/.test(named)) return MemoryKind.Other;
    return null;
}

/** What an agent's tool calls read from memory, with the responses in the order they were made. */
function memoryOf(responses: Response[], results: Map<string, string>): Memory {
    let calls = 0;
    const memory: Memory = {
        calls,
        script: 0,
        records: 0,
        olderLogs: 0,
        runCopy: 0,
        other: 0,
        bytes: 0,
        carried: 0,
    };
    const counted = new Set<string>();
    // a persisted preview names the file that holds the rest, and a later Read of it is memory too
    const saved = new Map<string, MemoryKindType>();
    responses.forEach((response, index) => {
        for (const use of response.tools) {
            const id = String(use.id);
            const kind = counted.has(id) ? null : memoryKind(use, saved);
            if (kind === null) continue;
            counted.add(id);
            calls++;
            const text = results.get(id);
            if (text === undefined) {
                memory[kind] = 'unknown';
                memory.carried = 'unknown';
                continue;
            }
            const size = Buffer.byteLength(text);
            memory[kind] = add([memory[kind], size]);
            memory.carried = add([
                memory.carried,
                Math.round(size / 4) * (responses.length - 1 - index),
            ]);
            if (text.startsWith('<persisted-output>')) {
                const path = /saved to:\s*(\S+)/.exec(text)?.[1];
                if (path) saved.set(path, kind);
            }
        }
    });
    memory.calls = calls;
    memory.bytes = add(KIND_ORDER.map((kind) => memory[kind]));
    return memory;
}

function rowFor(
    role: string,
    round: Row['round'],
    resumed: Row['resumed'],
    responses: Response[] | null,
    planWords: Row['planWords'],
    results: Map<string, string>,
): Row {
    const dispatches = role === 'dispatcher' ? '-' : 1;
    if (!responses)
        return {
            role,
            round,
            model: 'unknown',
            resumed,
            dispatches,
            planWords,
            memory: NO_MEMORY,
            ...NO_USAGE,
        };
    // with nothing to count, the tokens are not known to be zero
    const usage =
        responses.length > 0
            ? sumResponses(responses)
            : { ...NO_USAGE, turns: 0 };
    return {
        role,
        round,
        model: modelsOf(responses),
        resumed,
        dispatches,
        planWords,
        memory: memoryOf(responses, results),
        ...usage,
    };
}

function sumRows(role: string, rows: Row[]): Row {
    const column = (key: keyof Usage): Count => add(rows.map((r) => r[key]));
    const memoryColumn = (key: Exclude<keyof Memory, 'calls'>): Count =>
        add(rows.map((r) => r.memory[key]));
    return {
        role,
        round: '-',
        model: '-',
        planWords: '-',
        // the dispatcher is never resumed, so its own total stays "-"
        resumed: rows.every((r) => r.resumed === '-')
            ? '-'
            : rows.reduce((n, r) => n + (r.resumed === '-' ? 0 : r.resumed), 0),
        dispatches: rows.every((r) => r.dispatches === '-')
            ? '-'
            : rows.reduce(
                  (n, r) => n + (r.dispatches === '-' ? 0 : r.dispatches),
                  0,
              ),
        memory: {
            calls: add(rows.map((r) => r.memory.calls)),
            script: memoryColumn('script'),
            records: memoryColumn('records'),
            olderLogs: memoryColumn('olderLogs'),
            runCopy: memoryColumn('runCopy'),
            other: memoryColumn('other'),
            bytes: memoryColumn('bytes'),
            carried: memoryColumn('carried'),
        },
        turns: column('turns'),
        input: column('input'),
        cacheWrites: column('cacheWrites'),
        cacheReads: column('cacheReads'),
        output: column('output'),
        cost: column('cost'),
    };
}

/** An estimate: a main-session response doesn't say which run it belongs to. */
function dispatcherResponses(responses: Response[], slug: string): Response[] {
    let current: string | null = null;
    const seen = responses.map((response) => {
        const refs = response.tools.flatMap((t) => runRefs(t.input));
        current = refs.at(-1) ?? current;
        return { response, own: refs.includes(slug), current };
    });
    const first = seen.findIndex((s) => s.own);
    if (first === -1) return [];
    const last = seen.findLastIndex((s) => s.own);
    return seen
        .slice(first, last + 1)
        .filter((s) => s.current === slug)
        .map((s) => s.response);
}

const FindingLetter = { review: 'R', test: 'T', acceptance: 'P' } as const;
type FindingLetterType = (typeof FindingLetter)[keyof typeof FindingLetter];

const Severity = {
    Blocker: 'blocker',
    Major: 'major',
    Minor: 'minor',
} as const;
type SeverityType = (typeof Severity)[keyof typeof Severity];

function isSeverity(word: string): word is SeverityType {
    return Object.values(Severity).some((severity) => severity === word);
}

/**
 * Unknown without a Findings section, or with an entry that covers a range of ids,
 * which has no reliable count. Only ids with the report's own letter count: others
 * refer to another report's findings.
 */
export function countFindings(
    markdown: string,
    letter: FindingLetterType,
): Findings | 'unknown' {
    // unindented, plain, bold, a list item or the text of a heading below Findings
    const entry = new RegExp(`^(?:[-*] |\\d+\\. )?(?:\\*\\*)?${letter}\\d+\\b`);
    const range = new RegExp(
        `${entry.source}\\s*(?:to\\b|-|\u2013)\\s*${letter}?\\d`,
    );
    const counts = {
        blocker: 0,
        major: 0,
        minor: 0,
        unclassified: 0,
    } satisfies Findings;
    const severity = /\b(blocker|major|minor)\b/i;
    let level = 0; // of the Findings heading we are under, or 0
    let found = false;
    let fenced = false;
    let open = false; // an entry still waiting for its severity
    const close = () => {
        if (open) counts.unclassified++;
        open = false;
    };
    const record = (word: string) => {
        const lowered = word.toLowerCase();
        if (isSeverity(lowered)) counts[lowered]++;
        open = false;
    };
    for (const line of markdown.split('\n')) {
        if (/^\s*```/.test(line)) fenced = !fenced;
        const heading = fenced ? null : /^(#{1,6})\s+(.*?)\s*$/.exec(line);
        if (heading) {
            const depth = heading[1]!.length;
            if (level && depth <= level) {
                close();
                level = 0;
            }
            if (!level && heading[2]!.toLowerCase() === 'findings') {
                level = depth;
                found = true;
            }
            if (!level || depth <= level) continue;
        }
        if (!level || fenced) continue;
        const text = heading ? heading[2]! : line;
        if (range.test(text)) return 'unknown';
        if (entry.test(text)) {
            close();
            open = true;
            const word = severity.exec(text)?.[1];
            if (word) record(word);
        } else if (open) {
            const rest = /^\s*(?:- )?\*\*Severity(?:\*\*:|:\*\*)(.*)/i.exec(
                line,
            )?.[1];
            const word =
                rest === undefined ? undefined : severity.exec(rest)?.[1];
            if (word) record(word);
        }
    }
    close();
    return found ? counts : 'unknown';
}

const ORDER = Object.keys(FindingLetter);

function readScenario(folder: string): string {
    const brief = join(folder, 'brief.md');
    if (!existsSync(brief)) return 'none';
    const name = /^Scenario: (.*)$/m.exec(readText(brief, 'run folder, brief'));
    if (!name || name[1] === 'none') return 'none';
    return catalogue.scenarios.some((s) => s.id === name[1])
        ? name[1]!
        : 'unknown';
}

function readRun(folder: string): {
    rounds: number[];
    findings: Report['findings'];
} {
    let names: string[];
    try {
        names = readdirSync(folder);
    } catch {
        throw new Die('run folder: cannot be read', 2);
    }
    const reports = names
        .flatMap((file) => {
            const m = /^(develop|review|test|acceptance)-(\d+)\.md$/.exec(file);
            return m ? [{ file, kind: m[1]!, round: Number(m[2]) }] : [];
        })
        .sort(
            (a, b) =>
                ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) ||
                a.round - b.round,
        );
    const findings = reports
        .filter(
            (r): r is typeof r & { kind: keyof typeof FindingLetter } =>
                r.kind !== 'develop',
        )
        .map((r) => {
            const name = `${r.kind}-${r.round}`;
            return {
                name,
                counts: countFindings(
                    readText(join(folder, r.file), `run folder, ${name}`),
                    FindingLetter[r.kind],
                ),
            };
        });
    return { rounds: reports.map((r) => r.round), findings };
}

/** Subagents whose tokens no row may hold: unjoined meta files, and nested subagents. */
function subagentNotes(sessions: Session[]): string[] {
    const joined = new Set(
        sessions.flatMap((s) => s.dispatches.map((d) => d.toolUseId)),
    );
    const metas = [
        ...new Map(
            sessions.flatMap((s) => s.metas).map((m) => [m.agentId, m]),
        ).values(),
    ];
    const unjoined = metas.filter((m) => !joined.has(m.toolUseId)).length;
    const nested = metas.filter((m) => m.nested).length;
    if (unjoined === 0 && nested === 0) return [];
    return [
        `note: subagent meta files that join no dispatch: ${unjoined}; with spawnDepth above 1: ${nested}. Their tokens may be missing from this report.`,
    ];
}

export function measure(runFolder: string, sessionPaths: string[]): Report {
    const slug = basename(resolve(runFolder));
    const { rounds, findings } = readRun(runFolder);
    const sessions = sessionPaths.map((path, i) =>
        readSession(path, `session ${i + 1}`),
    );
    let otherVersion = sessions.some((s) => s.main.otherVersion);

    // a resumed session may repeat earlier history, so everything is counted by id
    const dispatches = new Map<string, Dispatch>();
    const sends = new Map<string, string>();
    const dispatcher = new Map<string, Response>();
    const mainResults = new Map(sessions.flatMap((s) => [...s.main.results]));
    for (const session of sessions) {
        for (const d of session.dispatches)
            if (d.run === slug) dispatches.set(d.toolUseId, d);
        for (const use of session.main.responses.flatMap((r) => r.tools)) {
            const to = isObject(use.input) ? use.input.to : undefined;
            if (use.name === 'SendMessage' && typeof to === 'string')
                sends.set(String(use.id), to);
        }
        for (const response of dispatcherResponses(
            session.main.responses,
            slug,
        ))
            dispatcher.set(response.id, response);
    }
    if (dispatches.size === 0)
        throw new Die(
            'no dispatch in the given transcripts names this run folder',
            1,
        );

    const rows = [...dispatches.values()].map((d) => {
        const agentIds = new Set<string>();
        const files: { path: string; label: string }[] = [];
        for (const s of sessions) {
            const agent = s.agents.get(d.toolUseId);
            if (agent) agentIds.add(agent.agentId);
        }
        for (const s of sessions) {
            for (const agent of s.agents.values()) {
                if (agentIds.has(agent.agentId) && agent.path)
                    files.push({
                        path: agent.path,
                        label: `${s.label}, subagent file`,
                    });
            }
        }
        const resumed = [...sends.values()].filter((to) =>
            agentIds.has(to),
        ).length;
        if (files.length === 0)
            return rowFor(d.role, d.round, resumed, null, 'unknown', new Map());
        const responses = new Map<string, Response>();
        const transcripts = files.map((file) =>
            readTranscript(file.path, file.label),
        );
        for (const transcript of transcripts) {
            otherVersion ||= transcript.otherVersion;
            for (const response of transcript.responses)
                responses.set(response.id, response);
        }
        return rowFor(
            d.role,
            d.round,
            resumed,
            [...responses.values()],
            responses.size > 0 ? planWordsOf(transcripts, slug) : 'unknown',
            new Map(transcripts.flatMap((t) => [...t.results])),
        );
    });

    const main = rowFor(
        'dispatcher',
        '-',
        '-',
        dispatcher.size > 0 ? [...dispatcher.values()] : null,
        '-',
        mainResults,
    );
    const all = [...rows, main];
    const roles = [...new Set(all.map((r) => r.role))];
    const known = [
        ...rounds,
        ...[...dispatches.values()]
            .map((d) => d.round)
            .filter((r) => r !== 'unknown'),
    ];
    return {
        rows,
        dispatcher: main,
        byRole: roles.map((role) =>
            sumRows(
                role,
                all.filter((r) => r.role === role),
            ),
        ),
        total: sumRows('total', all),
        fixRounds: known.length > 0 ? Math.max(...known) : 'unknown',
        scenario: readScenario(runFolder),
        findings,
        notes: [
            ...(otherVersion
                ? [
                      `note: some lines are not from Claude Code ${CONFIRMED_VERSION}, the version this format was confirmed on`,
                  ]
                : []),
            ...subagentNotes(sessions),
        ],
    };
}

function table(header: string[], rows: string[][], markdown: boolean): string {
    if (markdown) {
        const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
        return [
            line(header),
            `|${header.map(() => '---').join('|')}|`,
            ...rows.map(line),
        ].join('\n');
    }
    const widths = header.map((h, i) =>
        Math.max(h.length, ...rows.map((r) => r[i]!.length)),
    );
    const left = new Set(['role', 'model']);
    return [header, ...rows]
        .map((cells) =>
            cells
                .map((c, i) =>
                    left.has(header[i]!)
                        ? c.padEnd(widths[i]!)
                        : c.padStart(widths[i]!),
                )
                .join('  ')
                .trimEnd(),
        )
        .join('\n');
}

const USAGE_HEADER = [
    'turns',
    'resumed',
    'input',
    'cache writes',
    'cache reads',
    'output',
    'cost',
];

function usageCells(r: Row): string[] {
    const cost = r.cost === 'unknown' ? r.cost : `$${r.cost.toFixed(2)}`;
    return [r.turns, r.resumed, r.input, r.cacheWrites, r.cacheReads, r.output]
        .map(String)
        .concat(cost);
}

const MEMORY_HEADER = [
    'role',
    'dispatches',
    'calls',
    'script',
    'records',
    'older logs',
    'run copy',
    'other',
    'memory bytes',
    'carried',
    'share %',
];

function memoryCells(r: Row): string[] {
    const prompt = add([r.input, r.cacheWrites, r.cacheReads]);
    const { carried } = r.memory;
    const share =
        prompt === 'unknown' || prompt === 0 || carried === 'unknown'
            ? 'unknown'
            : ((carried / prompt) * 100).toFixed(1);
    const { calls, script, records, olderLogs, runCopy, other, bytes } =
        r.memory;
    return [
        r.dispatches,
        calls,
        script,
        records,
        olderLogs,
        runCopy,
        other,
        bytes,
        carried,
        share,
    ].map(String);
}

export function render(report: Report, markdown: boolean): string {
    const rows = [...report.rows, report.dispatcher];
    const findings = report.findings.map(({ name, counts }) =>
        counts === 'unknown'
            ? `${name}: unknown`
            : `${name}: blocker ${counts.blocker}, major ${counts.major}, minor ${counts.minor}, unclassified ${counts.unclassified}`,
    );
    const downstream = add(
        report.rows
            .filter((r) => r.role !== 'architect')
            .map((r) => (r.planWords === '-' ? 'unknown' : r.planWords)),
    );
    const blocks = [
        table(
            [
                'role',
                'round',
                'model',
                ...USAGE_HEADER,
                'plan words',
                'memory bytes',
            ],
            rows.map((r) => [
                r.role,
                String(r.round),
                r.model,
                ...usageCells(r),
                String(r.planWords),
                String(r.memory.bytes),
            ]),
            markdown,
        ),
        table(
            ['role', ...USAGE_HEADER],
            [...report.byRole, report.total].map((r) => [
                r.role,
                ...usageCells(r),
            ]),
            markdown,
        ),
        table(
            MEMORY_HEADER,
            [...report.byRole, report.total].map((r) => [
                r.role,
                ...memoryCells(r),
            ]),
            markdown,
        ),
        [
            `Scenario: ${report.scenario}`,
            `Fix rounds: ${report.fixRounds}`,
            ...findings,
            `Plan words read downstream: ${downstream}`,
        ]
            .map((l) => (markdown ? `- ${l}` : l))
            .join('\n'),
        [
            "The dispatcher row is an estimate: main-session responses between the run's first and last reference.",
            `Estimated cost at list prices of ${PRICES.date}, USD per million tokens. A subscription bills differently.`,
            "Memory bytes count tool results that read the memory folder, the memory script or a run's saved memory copy; carried estimates the cache reads they cost later in the same dispatch, at 4 bytes a token.",
        ].join(markdown ? ' ' : '\n'),
    ];
    return `${blocks.join('\n\n')}\n`;
}
