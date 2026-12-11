// Every fixture is synthetic and built at run time; nothing here comes from a real transcript.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, describe, it } from 'node:test';
import { catalogue } from '../../catalogue.ts';
import {
    countFindings,
    measure,
    PRICES,
    render,
} from '../../scripts/token-meter-lib.ts';

const root = resolve(import.meta.dirname, '../..');
const cli = join(root, 'scripts/token-meter.ts');
const MARKER = 'MARKER-c0ffee';
const SLUG = '2026-01-02-alpha';
const OTHER = '2026-01-03-beta';
const scratch: string[] = [];
after(() =>
    scratch.forEach((dir) => rmSync(dir, { recursive: true, force: true })),
);

type Json = Record<string, unknown>;

function usage(over: Json = {}): Json {
    return {
        input_tokens: 10,
        cache_creation_input_tokens: 100,
        cache_read_input_tokens: 1000,
        output_tokens: 5,
        cache_creation: {
            ephemeral_5m_input_tokens: 100,
            ephemeral_1h_input_tokens: 0,
        },
        speed: 'standard',
        inference_geo: 'global',
        ...over,
    };
}

function assistant(
    id: string,
    content: Json[] = [],
    over: { model?: string; usage?: Json; line?: Json } = {},
): Json {
    return {
        type: 'assistant',
        version: '2.1.331',
        ...over.line,
        message: {
            id,
            model: over.model ?? 'claude-sonnet-5-5',
            usage: over.usage ?? usage(),
            content,
        },
    };
}

const text = (value: string): Json => ({ type: 'text', text: value });
const tool = (id: string, name: string, input: Json): Json => ({
    type: 'tool_use',
    id,
    name,
    input,
});
const result = (id: string, content: unknown): Json => ({
    type: 'user',
    version: '2.1.331',
    message: {
        content: [{ type: 'tool_result', tool_use_id: id, content }],
    },
});
const planFile = (slug = SLUG): string =>
    `/${MARKER}/.shield/runs/${slug}/plan.md`;
const dispatch = (id: string, role: string, round: number, slug = SLUG): Json =>
    tool(id, 'Agent', {
        subagent_type: `shield-${role}`,
        description: MARKER,
        prompt: `${MARKER}\nRun folder: \`/${MARKER}/.shield/runs/${slug}/\`\nRound: ${round}.\n${MARKER}`,
    });

interface Agent {
    toolUseId: string;
    role: string;
    lines: Json[] | null;
}

interface Fixture {
    main: (Json | string)[];
    agents?: Agent[];
    reports?: Record<string, string>;
    meta?: (agent: Agent) => Json;
}

const jsonl = (lines: (Json | string)[]) =>
    lines
        .map((l) => (typeof l === 'string' ? l : JSON.stringify(l)))
        .join('\n') + '\n';

function build(
    fixture: Fixture,
    slug = SLUG,
): { run: string; session: string } {
    const dir = mkdtempSync(join(tmpdir(), `${MARKER}-`));
    scratch.push(dir);
    const run = join(dir, 'runs', MARKER, slug);
    mkdirSync(run, { recursive: true });
    for (const [name, body] of Object.entries(fixture.reports ?? {}))
        writeFileSync(join(run, name), body);
    const session = join(dir, `${MARKER}.jsonl`);
    writeFileSync(session, jsonl(fixture.main));
    if (fixture.agents) {
        // the subagents folder sits in a folder named after the session file
        const subagents = join(dir, MARKER, 'subagents');
        mkdirSync(subagents, { recursive: true });
        fixture.agents.forEach((agent, i) => {
            const meta = fixture.meta?.(agent) ?? {
                toolUseId: agent.toolUseId,
                agentType: `shield-${agent.role}`,
                description: MARKER,
            };
            writeFileSync(
                join(subagents, `agent-a${i}.meta.json`),
                JSON.stringify(meta),
            );
            if (agent.lines)
                writeFileSync(
                    join(subagents, `agent-a${i}.jsonl`),
                    jsonl(agent.lines),
                );
        });
    }
    return { run, session };
}

function simple(lines: Json[], extra: Partial<Fixture> = {}): Fixture {
    return {
        main: [assistant('m1', [dispatch('t1', 'developer', 0)])],
        agents: [{ toolUseId: 't1', role: 'developer', lines }],
        ...extra,
    };
}

function report(fixture: Fixture) {
    const { run, session } = build(fixture);
    return measure(run, [session]);
}

function runCli(args: string[]) {
    return spawnSync(
        process.execPath,
        ['--disable-warning=ExperimentalWarning', cli, ...args],
        { encoding: 'utf8' },
    );
}

describe('token meter rows', () => {
    it('gives rows only for the requested run, with role, round and model', () => {
        const r = report({
            main: [
                assistant('m1', [dispatch('t1', 'architect', 0)]),
                assistant('m2', [dispatch('t2', 'developer', 0, OTHER)]),
                assistant('m3', [dispatch('t3', 'reviewer', 2)]),
                assistant('m4', [
                    tool('t4', 'Agent', {
                        subagent_type: 'Explore',
                        prompt: `Run folder: .shield/runs/${SLUG}`,
                    }),
                ]),
            ],
            agents: [
                {
                    toolUseId: 't1',
                    role: 'architect',
                    lines: [assistant('a1', [], { model: 'claude-opus-5-5' })],
                },
                {
                    toolUseId: 't2',
                    role: 'developer',
                    lines: [assistant('b1')],
                },
                {
                    toolUseId: 't3',
                    role: 'reviewer',
                    lines: [
                        assistant('c1'),
                        assistant('c2', [], { model: 'claude-opus-5-5' }),
                    ],
                },
                { toolUseId: 't4', role: 'x', lines: [assistant('d1')] },
            ],
        });
        assert.deepEqual(
            r.rows.map((x) => [x.role, x.round, x.model, x.turns]),
            [
                ['architect', 0, 'claude-opus-5-5', 1],
                ['reviewer', 2, 'claude-sonnet-5-5+claude-opus-5-5', 2],
                ['other', 'unknown', 'claude-sonnet-5-5', 1],
            ],
        );
        assert.deepEqual(
            [r.byRole.at(-1)!.role, r.byRole.at(-1)!.resumed, r.total.resumed],
            ['dispatcher', '-', 0],
        );
        const turns = [...r.rows, r.dispatcher].map((x) => x.turns);
        assert.ok(turns.every((n) => typeof n === 'number'));
        assert.equal(
            r.total.turns,
            turns.reduce((sum, n) => sum + n, 0),
        );
    });

    it('counts a response split over lines once, and skips synthetic and error lines', () => {
        const r = report(
            simple([
                assistant('a1', [text('one')]),
                assistant('a1', [text('two')]),
                assistant('a1', [text('three')]),
                assistant('a2', [], { model: '<synthetic>' }),
                assistant('a3', [], { line: { isApiErrorMessage: true } }),
            ]),
        );
        const [row] = r.rows;
        assert.deepEqual(
            [
                row!.turns,
                row!.input,
                row!.cacheWrites,
                row!.cacheReads,
                row!.output,
            ],
            [1, 10, 100, 1000, 5],
        );
        assert.equal(row!.model, 'claude-sonnet-5-5');
    });

    it('adds a SendMessage continuation to the same row', () => {
        const r = report({
            main: [
                assistant('m1', [dispatch('t1', 'developer', 0)]),
                assistant('m2', [
                    tool('s1', 'SendMessage', { to: 'a0', message: MARKER }),
                ]),
            ],
            agents: [
                {
                    toolUseId: 't1',
                    role: 'developer',
                    lines: [
                        assistant('a1'),
                        {
                            type: 'user',
                            isMeta: true,
                            origin: { kind: 'coordinator' },
                            message: { content: MARKER },
                        },
                        assistant('a2'),
                    ],
                },
            ],
        });
        assert.equal(r.rows.length, 1);
        assert.deepEqual(
            [r.rows[0]!.turns, r.rows[0]!.resumed, r.rows[0]!.output],
            [2, 1, 10],
        );
    });

    it('counts a session given twice only once', () => {
        const { run, session } = build(simple([assistant('a1')]));
        const r = measure(run, [session, session]);
        assert.equal(r.rows.length, 1);
        assert.deepEqual([r.total.turns, r.dispatcher.turns], [2, 1]);
    });
});

describe('token meter missing values', () => {
    it('prints unknown for a missing usage field, in the row, total and cost', () => {
        const bare = usage();
        delete bare.cache_read_input_tokens;
        const r = report(
            simple([assistant('a1'), assistant('a2', [], { usage: bare })]),
        );
        const [row] = r.rows;
        assert.deepEqual(
            [row!.cacheReads, row!.cost, r.total.cacheReads, r.total.cost],
            ['unknown', 'unknown', 'unknown', 'unknown'],
        );
        assert.deepEqual(
            [row!.input, row!.cacheWrites, row!.output, r.total.output],
            [20, 200, 10, 15],
        );
        const out = render(r, false);
        assert.match(out, /^developer .* 200 +unknown +10 +unknown +0 +0$/m);
    });

    it('gives an unknown cost without a cache write split, or for an unpriced model, speed or region', () => {
        const noSplit = usage();
        delete noSplit.cache_creation;
        for (const line of [
            assistant('a1', [], { usage: noSplit }),
            assistant('a1', [], { model: 'claude-unpriced-1' }),
            assistant('a1', [], { usage: usage({ speed: 'fast' }) }),
            assistant('a1', [], { usage: usage({ inference_geo: 'us' }) }),
        ]) {
            const r = report(simple([line]));
            assert.deepEqual(
                [r.rows[0]!.cost, r.total.cost, r.rows[0]!.output],
                ['unknown', 'unknown', 5],
            );
        }
        assert.notEqual(
            report(
                simple([
                    assistant('a1', [], {
                        usage: usage({ inference_geo: null }),
                    }),
                ]),
            ).rows[0]!.cost,
            'unknown',
        );
    });

    it('makes the whole row unknown without a subagent file', () => {
        const r = report(
            simple([], {
                agents: [{ toolUseId: 't1', role: 'developer', lines: null }],
            }),
        );
        const [row] = r.rows;
        for (const value of [
            row!.model,
            row!.turns,
            row!.input,
            row!.cacheWrites,
            row!.cacheReads,
            row!.output,
            row!.cost,
            r.total.input,
        ]) {
            assert.equal(value, 'unknown');
        }
        assert.match(
            render(r, true),
            /^\| developer \| 0 \| unknown \| unknown \| 0 \| unknown \| unknown \| unknown \| unknown \| unknown \| unknown \| unknown \|$/m,
        );
    });
});

describe('token meter cost', () => {
    it('prices 5 minute and 1 hour cache writes separately', () => {
        const million = usage({
            input_tokens: 1_000_000,
            cache_creation_input_tokens: 2_000_000,
            cache_read_input_tokens: 10_000_000,
            output_tokens: 100_000,
            cache_creation: {
                ephemeral_5m_input_tokens: 1_000_000,
                ephemeral_1h_input_tokens: 1_000_000,
            },
        });
        const r = report(
            simple([
                assistant('a1', [], {
                    model: 'claude-opus-5-5',
                    usage: million,
                }),
            ]),
        );
        // 4 + 5 + 8 + 10 * 0.20 + 0.1 * 20
        assert.match(render(r, false), /^developer .*\$21\.00 +0 +0$/m);
    });
});

describe('token meter Haiku prices', () => {
    const haiku = (input: number) =>
        report(
            simple([
                assistant('a1', [], {
                    model: 'claude-haiku-5-5',
                    usage: usage({
                        input_tokens: input,
                        cache_creation_input_tokens: 0,
                        cache_read_input_tokens: 50_000,
                        output_tokens: 1_000_000,
                        cache_creation: {
                            ephemeral_5m_input_tokens: 0,
                            ephemeral_1h_input_tokens: 0,
                        },
                    }),
                }),
            ]),
        );

    it('uses the lower prices up to 100,000 prompt tokens, cache reads included', () => {
        // 50,000 * 0.10 + 50,000 * 0.01 + 1,000,000 * 0.50, per million
        assert.match(
            render(haiku(50_000), false),
            /^developer .*\$0\.51 +0 +0$/m,
        );
    });

    it('uses the higher prices over 100,000 prompt tokens', () => {
        // 50,001 * 0.50 + 50,000 * 0.05 + 1,000,000 * 2.50, per million
        assert.match(
            render(haiku(50_001), false),
            /^developer .*\$2\.53 +0 +0$/m,
        );
    });
});

describe('token meter scenario', () => {
    const scenarioOf = (brief?: string) =>
        report(
            simple([assistant('a1')], {
                reports: brief === undefined ? {} : { 'brief.md': brief },
            }),
        ).scenario;

    it('reports the scenario brief.md records, and none if it records none', () => {
        assert.equal(scenarioOf('Request: x\nScenario: copy\n'), 'copy');
        assert.equal(scenarioOf('Scenario: none\n'), 'none');
        assert.equal(scenarioOf('Request: x\n'), 'none');
        assert.equal(scenarioOf(), 'none');
    });

    it("prints unknown for a name the catalogue doesn't have, so nothing else from the run folder is printed", () => {
        assert.equal(scenarioOf('Scenario: secret plans\n'), 'unknown');
        assert.match(
            render(
                report(
                    simple([assistant('a1')], {
                        reports: { 'brief.md': 'Scenario: copy\n' },
                    }),
                ),
                false,
            ),
            /^Scenario: copy$/m,
        );
    });
});

describe('token meter unpriced charges', () => {
    it('gives an unknown cost when a server tool was used, since its charge is not priced', () => {
        const used = report(
            simple([
                assistant('a1', [], {
                    usage: usage({
                        server_tool_use: {
                            web_search_requests: 1,
                            web_fetch_requests: 0,
                        },
                    }),
                }),
            ]),
        );
        assert.deepEqual(
            [used.rows[0]!.cost, used.total.cost, used.rows[0]!.output],
            ['unknown', 'unknown', 5],
        );
        const idle = report(
            simple([
                assistant('a1', [], {
                    usage: usage({
                        server_tool_use: {
                            web_search_requests: 0,
                            web_fetch_requests: 0,
                        },
                    }),
                }),
            ]),
        );
        assert.notEqual(idle.rows[0]!.cost, 'unknown');
    });
});

describe('token meter unjoined subagents', () => {
    const depths: Record<string, number> = { t1: 1, nested: 2, orphan: 1 };
    const fixture = () =>
        simple([assistant('a1')], {
            agents: ['t1', 'nested', 'orphan'].map((toolUseId) => ({
                toolUseId,
                role: 'developer',
                lines: [assistant(`${toolUseId}-1`)],
            })),
            meta: (agent) => ({
                toolUseId: agent.toolUseId,
                agentType: MARKER,
                spawnDepth: depths[agent.toolUseId],
            }),
        });

    it('notes on stderr, in numbers only, meta files that join no dispatch or are nested', () => {
        const { run, session } = build(fixture());
        const result = runCli([run, session, session]);
        assert.equal(result.status, 0, result.stderr);
        assert.equal(
            result.stderr,
            'note: subagent meta files that join no dispatch: 2; with spawnDepth above 1: 1. Their tokens may be missing from this report.\n',
        );
        assert.ok(!result.stdout.includes(MARKER));
    });

    it('notes meta files in a session with no dispatch of its own', () => {
        const { run, session } = build(simple([assistant('a1')]));
        const other = build({
            main: [assistant('z1')],
            agents: [{ toolUseId: 'orphan', role: 'developer', lines: null }],
        });
        assert.match(
            measure(run, [session, other.session]).notes.join(),
            /join no dispatch: 1; with spawnDepth above 1: 0\./,
        );
    });

    it('says nothing when every meta file joins a dispatch at depth 1', () => {
        assert.deepEqual(report(simple([assistant('a1')])).notes, []);
    });
});

describe('token meter dispatcher row', () => {
    it("counts the run's window and drops responses that follow another run", () => {
        const ref = (id: string, slug: string) =>
            tool(id, 'Read', { file_path: `/x/.shield/runs/${slug}/plan.md` });
        const r = report({
            main: [
                assistant('m0'),
                assistant('m1', [ref('r1', SLUG)]),
                assistant('m2'),
                assistant('m3', [ref('r3', OTHER)]),
                assistant('m4'),
                assistant('m5', [dispatch('t1', 'developer', 0)]),
                assistant('m6'),
                assistant('m7', [ref('r7', SLUG)]),
                assistant('m8'),
            ],
            agents: [
                {
                    toolUseId: 't1',
                    role: 'developer',
                    lines: [assistant('a1')],
                },
            ],
        });
        assert.equal(r.dispatcher.turns, 5); // m1, m2, m5, m6, m7
        assert.match(render(r, false), /dispatcher row is an estimate/);
    });
});

describe('token meter plan words', () => {
    const readPlan = (id: string, slug = SLUG): Json =>
        tool(id, 'Read', { file_path: planFile(slug) });
    const words = (lines: Json[]) => report(simple(lines)).rows[0]!.planWords;

    it('counts the words of a numbered Read result without the line numbers', () => {
        assert.equal(
            words([
                assistant('a1', [readPlan('p1')]),
                result('p1', `1\t## ${MARKER}\n2\t\n  3\u2192two words\n4\t5`),
            ]),
            5,
        );
    });

    it('counts any tool that names the plan, with text blocks as results', () => {
        assert.equal(
            words([
                assistant('a1', [
                    tool('p1', 'Bash', {
                        command: `sed '/^## Background/q' "${planFile()}"`,
                    }),
                    tool('p2', 'Grep', { path: 'plan.md' }),
                    tool('p3', 'Bash', { command: 'ls' }),
                ]),
                result('p1', `1\t${MARKER} two`),
                result('p2', [text(MARKER), text('two three')]),
                result('p3', MARKER),
            ]),
            6,
        );
    });

    it("leaves out a tool use that names another run's plan", () => {
        assert.equal(
            words([
                assistant('a1', [
                    readPlan('p1', OTHER),
                    tool('p2', 'Bash', {
                        command: `cat ${planFile()} ${planFile(OTHER)}`,
                    }),
                ]),
                result('p1', MARKER),
                result('p2', MARKER),
            ]),
            0,
        );
    });

    it('gives unknown when a counted tool use has no recognised result', () => {
        for (const lines of [
            [],
            [result('p1', [{ type: 'image', source: MARKER }])],
            [{ type: 'user', message: { content: MARKER } }],
        ]) {
            const r = report(
                simple([assistant('a1', [readPlan('p1')]), ...lines]),
            );
            assert.equal(r.rows[0]!.planWords, 'unknown');
            assert.match(
                render(r, false),
                /^Plan words read downstream: unknown$/m,
            );
        }
    });

    it('gives unknown when a counted result was saved to a file and only previewed', () => {
        const preview = `<persisted-output>\nOutput too large. Preview:\n${MARKER}\n</persisted-output>`;
        for (const content of [preview, [text(preview)]]) {
            const r = report(
                simple([
                    assistant('a1', [
                        tool('p1', 'Bash', { command: `cat "${planFile()}"` }),
                        readPlan('p2'),
                    ]),
                    result('p1', content),
                    result('p2', '1\ttwo words'),
                ]),
            );
            assert.equal(r.rows[0]!.planWords, 'unknown');
            const out = render(r, false);
            assert.match(out, /^Plan words read downstream: unknown$/m);
            assert.ok(!out.includes(MARKER));
        }
    });

    it('counts a tool use and its result once across resumed transcripts', () => {
        const lines = [
            assistant('a1', [readPlan('p1')]),
            result('p1', 'one two'),
        ];
        const first = build(simple(lines));
        const second = build(simple(lines));
        assert.equal(
            measure(first.run, [first.session, second.session]).rows[0]!
                .planWords,
            2,
        );
    });

    it('adds every dispatch but the Architect downstream, and none for the dispatcher', () => {
        const dispatched = (
            toolUseId: string,
            role: string,
            body: string,
        ): Agent => ({
            toolUseId,
            role,
            lines: [
                assistant(`${toolUseId}-1`, [readPlan(`${toolUseId}-p`)]),
                result(`${toolUseId}-p`, body),
            ],
        });
        const r = report({
            main: [
                assistant('m1', [
                    dispatch('t1', 'architect', 0),
                    dispatch('t2', 'developer', 0),
                    dispatch('t3', 'tester', 0),
                    readPlan('p0'),
                ]),
                result('p0', 'not counted for the dispatcher'),
            ],
            agents: [
                dispatched('t1', 'architect', 'a b c d'),
                dispatched('t2', 'developer', 'a b'),
                dispatched('t3', 'tester', 'a b c'),
            ],
        });
        assert.deepEqual(
            [...r.rows, r.dispatcher].map((x) => x.planWords),
            [4, 2, 3, '-'],
        );
        const out = render(r, true);
        assert.match(out, /^\| role \|.*\| plan words \| memory bytes \|$/m);
        assert.match(out, /^\| architect \|.*\| 4 \| 0 \|$/m);
        assert.match(out, /^\| dispatcher \|.*\| - \| 0 \|$/m);
        assert.match(out, /^- Plan words read downstream: 5$/m);
    });
});

describe('token meter memory', () => {
    const bytes = (n: number) => 'a'.repeat(n);
    const memory = (lines: Json[]) => report(simple(lines)).rows[0]!.memory;
    const bash = (id: string, command: string): Json =>
        tool(id, 'Bash', { command });
    const readOf = (id: string, file_path: string): Json =>
        tool(id, 'Read', { file_path });

    it('classes each kind of memory read, and leaves out what only mentions memory', () => {
        const m = memory([
            assistant('a1', [
                bash('k1', 'node .agents/scripts/shield-memory.mjs recall'),
                readOf('k2', '/x/.memory/records/x.md'),
                bash('k3', 'sed -n 1,40p .memory/decisions.md'),
                readOf('k4', `/x/.shield/runs/${SLUG}/memory-tester.md`),
                tool('k5', 'Grep', { path: '.memory', pattern: 'x' }),
                bash('k6', 'cat .memory/project.md'),
                bash('n1', 'sed -n 1p .agents/scripts/shield-memory.mjs'),
                tool('n2', 'Grep', { pattern: '.memory' }),
                tool('n3', 'Write', {
                    file_path: '.memory/records/x.md',
                    content: '',
                }),
            ]),
            result('k1', bytes(10)),
            result('k2', bytes(20)),
            result('k3', bytes(30)),
            result('k4', bytes(40)),
            result('k5', bytes(50)),
            result('k6', bytes(60)),
            result('n1', bytes(1000)),
            result('n2', bytes(1000)),
            result('n3', bytes(1000)),
        ]);
        assert.deepEqual(
            [m.script, m.records, m.olderLogs, m.runCopy, m.other],
            [10, 20, 30, 40, 110],
        );
        assert.deepEqual([m.bytes, m.calls], [210, 6]);
    });

    it('counts a Glob and a quoted or relative script call, in bytes not characters', () => {
        const m = memory([
            assistant('a1', [
                tool('g1', 'Glob', { pattern: '.memory/records/*.md' }),
                bash(
                    'g2',
                    'cd x && node "./.agents/scripts/shield-memory.mjs" list',
                ),
                bash('g3', 'node ../shield-memory.mjs get a'),
            ]),
            result('g1', 'éé'),
            result('g2', 'ab'),
            result('g3', 'c'),
        ]);
        assert.deepEqual([m.records, m.script], [4, 3]);
    });

    it('takes the first match: records, then the script first of all', () => {
        const m = memory([
            assistant('a1', [
                bash('p1', 'cat .memory/records/x.md .memory/project.md'),
                bash(
                    'p2',
                    'node .agents/scripts/shield-memory.mjs get x; cat .memory/project.md',
                ),
            ]),
            result('p1', bytes(5)),
            result('p2', bytes(7)),
        ]);
        assert.deepEqual([m.script, m.records, m.other], [7, 5, 0]);
    });

    it('counts a preview, and a read of the file it names under the same kind', () => {
        const m = memory([
            assistant('a1', [bash('s1', 'cat .memory/decisions.md')]),
            result(
                's1',
                `<persisted-output>\nsaved to: /t/tool-results/one.txt\n${bytes(20)}\n</persisted-output>`,
            ),
            assistant('a2', [
                readOf('s2', '/t/tool-results/one.txt'),
                readOf('s3', '/t/tool-results/two.txt'),
            ]),
            result('s2', bytes(100)),
            result('s3', bytes(1000)),
        ]);
        const preview = Buffer.byteLength(
            `<persisted-output>\nsaved to: /t/tool-results/one.txt\n${bytes(20)}\n</persisted-output>`,
        );
        assert.equal(m.olderLogs, preview + 100);
        assert.equal(m.other, 0);
        assert.equal(m.calls, 2);
    });

    it('leaves out a code identifier that ends in memory, and gives unknown calls without a transcript', () => {
        const m = memory([
            assistant('a1', [
                bash('i1', 'grep -n "r.memory[" scripts/x.ts'),
                bash('i2', 'grep -n x r.memory;'),
                bash('i3', 'cat ./.memory/project.md'),
                bash('i4', 'ls "$X"/.memory'),
                bash('i5', 'echo p=.memory'),
            ]),
            result('i1', bytes(100)),
            result('i2', bytes(100)),
            result('i3', bytes(1)),
            result('i4', bytes(2)),
            result('i5', bytes(4)),
        ]);
        assert.deepEqual([m.other, m.calls], [7, 3]);
        const r = report({
            main: [assistant('m1', [dispatch('t1', 'developer', 0)])],
            agents: [{ toolUseId: 't1', role: 'developer', lines: null }],
        });
        assert.equal(r.rows[0]!.memory.calls, 'unknown');
        assert.equal(r.total.memory.calls, 'unknown');
    });

    it('gives unknown for a read with no recognised result, in the row, the role and the total', () => {
        for (const lines of [
            [],
            [result('u1', [{ type: 'image', source: MARKER }])],
        ]) {
            const r = report(
                simple([
                    assistant('a1', [
                        bash('u1', 'cat .memory/project.md'),
                        bash('u2', 'cat .memory/records/x.md'),
                    ]),
                    result('u2', bytes(8)),
                    ...lines,
                ]),
            );
            for (const row of [r.rows[0]!, r.byRole[0]!, r.total]) {
                assert.deepEqual(
                    [row.memory.other, row.memory.bytes, row.memory.carried],
                    ['unknown', 'unknown', 'unknown'],
                );
                assert.equal(row.memory.records, 8);
            }
            const out = render(r, false);
            assert.match(out, /^total .* unknown +unknown +unknown +unknown$/m);
        }
    });

    it('estimates carried and share from the responses after the read', () => {
        const r = report(
            simple([
                assistant('a1', [bash('c1', 'cat .memory/project.md')]),
                result('c1', bytes(400)),
                assistant('a2'),
                assistant('a3'),
            ]),
        );
        assert.equal(r.rows[0]!.memory.carried, 200);
        const out = render(r, true);
        assert.match(
            out,
            /^\| developer \| 1 \| 1 \| 0 \| 0 \| 0 \| 0 \| 400 \| 400 \| 200 \| 6\.0 \|$/m,
        );
        assert.match(
            out,
            /^\| total \| 1 \| 1 \| 0 \| 0 \| 0 \| 0 \| 400 \| 400 \| 200 \| 4\.5 \|$/m,
        );
    });

    it('gives zeros and a zero share for a role that read no memory', () => {
        const out = render(report(simple([assistant('a1')])), true);
        assert.match(
            out,
            /^\| developer \| 1 \| 0 \| 0 \| 0 \| 0 \| 0 \| 0 \| 0 \| 0 \| 0\.0 \|$/m,
        );
    });

    it('counts a read once across resumed transcripts', () => {
        const lines = [
            assistant('a1', [bash('c1', 'cat .memory/project.md')]),
            result('c1', bytes(9)),
        ];
        const first = build(simple(lines));
        const second = build(simple(lines));
        const r = measure(first.run, [first.session, second.session]);
        assert.deepEqual(
            [r.rows[0]!.memory.other, r.rows[0]!.memory.calls],
            [9, 1],
        );
    });

    it("counts the dispatcher's reads inside its window only", () => {
        const ref = (id: string, slug: string) =>
            tool(id, 'Read', { file_path: `/x/.shield/runs/${slug}/plan.md` });
        const r = report({
            main: [
                assistant('m0', [bash('d0', 'cat .memory/project.md')]),
                result('d0', bytes(5)),
                assistant('m1', [ref('r1', SLUG)]),
                assistant('m2', [bash('d2', 'cat .memory/project.md')]),
                result('d2', bytes(8)),
                assistant('m3', [ref('r3', OTHER)]),
                assistant('m4', [bash('d4', 'cat .memory/project.md')]),
                result('d4', bytes(9)),
                assistant('m5', [dispatch('t1', 'developer', 0)]),
            ],
            agents: [
                {
                    toolUseId: 't1',
                    role: 'developer',
                    lines: [assistant('a1')],
                },
            ],
        });
        const m = r.dispatcher.memory;
        assert.deepEqual([m.other, m.calls, m.carried], [8, 1, 2]);
    });

    it('accepts upper-case letters in the run name', () => {
        const slug = '2026-01-02-ABC-12-alpha';
        const r = (() => {
            const { run, session } = build(
                {
                    main: [
                        assistant('m1', [dispatch('t1', 'developer', 0, slug)]),
                    ],
                    agents: [
                        {
                            toolUseId: 't1',
                            role: 'developer',
                            lines: [
                                assistant('a1', [
                                    tool('p1', 'Read', {
                                        file_path: planFile(slug),
                                    }),
                                    tool('p2', 'Read', {
                                        file_path: planFile('2026-01-03-DEF-1'),
                                    }),
                                ]),
                                result('p1', 'one two'),
                                result('p2', 'x y z'),
                            ],
                        },
                    ],
                },
                slug,
            );
            return measure(run, [session]);
        })();
        assert.equal(r.dispatcher.turns, 1);
        assert.equal(r.rows[0]!.planWords, 2);
    });

    it('renders the table, and the output passes the baseline cell rule', () => {
        const r = report(
            simple([
                assistant('a1', [bash('c1', 'cat .memory/project.md')]),
                result('c1', bytes(4)),
            ]),
        );
        const out = render(r, true);
        assert.match(
            out,
            /^\| role \| dispatches \| calls \| script \| records \| older logs \| run copy \| other \| memory bytes \| carried \| share % \|$/m,
        );
        assert.match(out, /^\| dispatcher \| - \| 0 \|/m);
        assert.ok(!out.includes('/'));
        assert.ok(tableCells(`${readBaseline()}\n${out}`) > 0);
        assert.match(
            render(r, false),
            /^role +dispatches +calls +script .* share %$/m,
        );
    });
});

describe('token meter findings', () => {
    const body = [
        '## Previous findings',
        '- **R1 (major): resolved.**',
        '## Findings',
        '**R2 (minor). One.** Not a blocker.',
        '**R3. Major.** `file:1`',
        '- **T4 (minor; wording).** Text.',
        '### Detail',
        '**T5. A title.**',
        '- **Severity**: blocker',
        '**T6. No severity given.**',
        '## Notes',
        '**R7. Major.**',
    ].join('\n');

    const none = { blocker: 0, major: 0, minor: 0, unclassified: 0 };

    it('counts the heading styles and ignores other sections', () => {
        assert.deepEqual(countFindings(body, 'R'), {
            ...none,
            major: 1,
            minor: 1,
        });
        assert.deepEqual(countFindings(body, 'T'), {
            ...none,
            blocker: 1,
            minor: 1,
            unclassified: 1,
        });
        assert.deepEqual(countFindings('# Findings\nNone.\n', 'R'), none);
        assert.equal(
            countFindings('## Previous findings\n**R1. Major.**\n', 'R'),
            'unknown',
        );
    });

    it('counts entries without bold and in lists, but not indented ones', () => {
        const entries = [
            '## Findings',
            '- T1 (minor, observation): text.',
            '1. **T2 (major).**',
            '2. T3. Blocker.',
            '* **T4 (minor).**',
            'T5 (minor): text.',
            '   - T6 (major).',
            '  1. **T7 (major).**',
            "**R1 to R6:** another report's.",
        ].join('\n');
        assert.deepEqual(countFindings(entries, 'T'), {
            ...none,
            blocker: 1,
            major: 1,
            minor: 3,
        });
    });

    it('counts entries written as headings below the Findings level', () => {
        const entries = [
            '## Findings',
            '### R1. Major.',
            '#### R2 (minor)',
            '### R3. A title.',
            '- **Severity**: blocker',
            '## R4. Major.',
        ].join('\n');
        assert.deepEqual(countFindings(entries, 'R'), {
            ...none,
            blocker: 1,
            major: 1,
            minor: 1,
        });
    });

    it('gives unknown for a combined range entry rather than dropping it', () => {
        for (const line of [
            '**R1 to R3 (minor).** Same cause.',
            '- R1-R3 are major.',
            '1. R1\u2013R3: minor.',
            '### R1 to 3 (minor)',
        ]) {
            assert.equal(
                countFindings(`## Findings\n**R4. Major.**\n${line}\n`, 'R'),
                'unknown',
                line,
            );
        }
    });

    it('counts only the ids that belong to the report', () => {
        const entry = (id: string) =>
            `## Findings\n- **${id} (minor), confirmed.**\n`;
        const r = report(
            simple([assistant('a1')], {
                reports: {
                    'review-0.md': entry('R1'),
                    'test-0.md': entry('R1'),
                    'acceptance-0.md': entry('P1'),
                },
            }),
        );
        assert.deepEqual(
            r.findings.map((f) => [
                f.name,
                f.counts === 'unknown' ? f.counts : f.counts.minor,
            ]),
            [
                ['review-0', 1],
                ['test-0', 0],
                ['acceptance-0', 1],
            ],
        );
    });

    it('lists each report and takes fix rounds from the highest round', () => {
        const r = report(
            simple([assistant('a1')], {
                reports: {
                    'review-0.md': body,
                    'test-3.md': 'Role: Tester\n',
                    'plan.md': body,
                },
            }),
        );
        assert.equal(r.fixRounds, 3);
        const out = render(r, false);
        assert.match(out, /^Fix rounds: 3$/m);
        assert.match(
            out,
            /^review-0: blocker 0, major 1, minor 1, unclassified 0$/m,
        );
        assert.match(out, /^test-3: unknown$/m);
        assert.doesNotMatch(out, /plan:/);
    });
});

describe('token meter command line', () => {
    it('never prints content, paths, session ids or the run slug', () => {
        const leak = (id: string) =>
            assistant(id, [
                text(MARKER),
                { type: 'thinking', thinking: MARKER },
                tool(`x${id}`, 'Bash', { command: MARKER }),
            ]);
        const { run, session } = build({
            main: [
                { type: 'user', message: { content: MARKER } },
                leak('m0'),
                assistant('m1', [dispatch('t1', 'developer', 1)]),
            ],
            agents: [
                {
                    toolUseId: 't1',
                    role: 'developer',
                    lines: [
                        leak('a1'),
                        {
                            type: 'user',
                            message: {
                                content: [
                                    { type: 'tool_result', content: MARKER },
                                ],
                            },
                        },
                        assistant('a4', [
                            tool('p1', 'Read', { file_path: planFile() }),
                        ]),
                        result('p1', `1\t${MARKER} ${MARKER}`),
                        assistant('a5', [
                            tool('mm', 'Bash', {
                                command: `cat .memory/${MARKER}.md`,
                            }),
                            tool('mr', 'Read', {
                                file_path: `/${MARKER}/.memory/records/${MARKER}.md`,
                            }),
                            tool('ms', 'Read', {
                                file_path: `/${MARKER}/tool-results/${MARKER}.txt`,
                            }),
                        ]),
                        result('mm', MARKER),
                        result(
                            'mr',
                            `<persisted-output>\nsaved to: /${MARKER}/tool-results/${MARKER}.txt\n${MARKER}\n</persisted-output>`,
                        ),
                        result('ms', MARKER),
                        assistant('a2', [], {
                            model: MARKER,
                            line: { version: MARKER },
                        }),
                    ],
                },
            ],
            reports: {
                'review-1.md': `${MARKER}\n## Findings\n**R1. Major. ${MARKER}**\n${MARKER}\n`,
            },
        });
        for (const flags of [[], ['--markdown']]) {
            const result = runCli([...flags, run, session]);
            assert.equal(result.status, 0, result.stderr);
            assert.match(result.stdout, /developer/);
            assert.match(result.stdout, /Plan words read downstream: 2/);
            assert.match(result.stdout, /memory bytes/);
            assert.match(result.stderr, /^note: .*2\.1\.331.*\n$/);
            for (const output of [result.stdout, result.stderr]) {
                assert.ok(!output.includes(MARKER));
                assert.ok(!output.includes(SLUG));
                assert.ok(!output.includes(tmpdir()));
            }
        }
    });

    it('reports a malformed line by number only', () => {
        const { run, session } = build({
            main: [assistant('m1'), `{"type": ${MARKER}`],
        });
        const result = runCli([run, session]);
        assert.equal(result.status, 2);
        assert.equal(result.stdout, '');
        assert.match(
            result.stderr,
            /unrecognised Claude Code transcript format \(.*, line 2\)/,
        );
        assert.ok(!result.stderr.includes(MARKER));
    });

    const refused = [
        ['a file that is not JSONL', { main: [`# ${MARKER}`] }],
        [
            'JSONL with no assistant usage',
            { main: [{ type: 'user', message: { content: MARKER } }] },
        ],
        [
            'a line without a type',
            { main: [assistant('m1'), { message: MARKER }] },
        ],
        [
            'a response without an id',
            {
                main: [
                    {
                        type: 'assistant',
                        message: { model: 'claude-opus-5-5', usage: {} },
                    },
                ],
            },
        ],
        [
            'a dispatch without a prompt',
            {
                main: [
                    assistant('m1', [
                        tool('t1', 'Agent', { subagent_type: MARKER }),
                    ]),
                ],
                agents: [],
            },
        ],
        [
            'a dispatch with no subagents folder',
            { main: [assistant('m1', [dispatch('t1', 'developer', 0)])] },
        ],
        [
            'meta files without toolUseId',
            simple([assistant('a1')], { meta: () => ({ agentType: MARKER }) }),
        ],
    ] satisfies [string, Fixture][];
    for (const [name, fixture] of refused) {
        it(`refuses ${name}`, () => {
            const { run, session } = build(fixture);
            const result = runCli([run, session]);
            assert.equal(result.status, 2);
            assert.equal(result.stdout, '');
            assert.match(
                result.stderr,
                /^error: session 1.*: unrecognised Claude Code transcript format \(.*Confirmed on Claude Code 2\.1\.331\.$/m,
            );
            assert.ok(!result.stderr.includes(MARKER));
        });
    }

    it('exits 1 when no dispatch names the run folder', () => {
        const { run, session } = build({
            main: [assistant('m1', [dispatch('t1', 'developer', 0, OTHER)])],
            agents: [],
        });
        const result = runCli([run, session]);
        assert.equal(result.status, 1);
        assert.equal(result.stdout, '');
        assert.ok(!result.stderr.includes(MARKER));
    });

    it('exits 2 on a usage error or a missing file, without echoing arguments', () => {
        const { run, session } = build(simple([assistant('a1')]));
        for (const args of [
            [],
            [run],
            [`--${MARKER}`, run, session],
            [run, `${session}.${MARKER}`],
            [`${run}-${MARKER}`, session],
        ]) {
            const result = runCli(args);
            assert.equal(result.status, 2);
            assert.equal(result.stdout, '');
            assert.ok(!result.stderr.includes(MARKER));
        }
    });
});

function tableCells(body: string): number {
    const words = new Set([
        'unknown',
        '-',
        'total',
        'dispatcher',
        'other',
        ...catalogue.roles.map((r) => r.id),
    ]);
    const lines = body.split('\n');
    let cells = 0;
    lines.forEach((line, i) => {
        if (
            !line.startsWith('|') ||
            /^\|[-| :]+\|$/.test(line) ||
            /^\|[-| :]+\|$/.test(lines[i + 1] ?? '')
        )
            return;
        for (const cell of line
            .slice(1, -1)
            .split('|')
            .map((c) => c.trim())) {
            cells++;
            const model = cell
                .split('+')
                .every((m) => Object.hasOwn(PRICES.models, m));
            assert.ok(
                /^\$?\d+(\.\d+)?$/.test(cell) || words.has(cell) || model,
                `line ${i + 1}`,
            );
        }
    });
    return cells;
}

const readBaseline = () =>
    readFileSync(join(root, 'scripts/token-baseline.md'), 'utf8');

describe('token baseline', () => {
    const baseline = readBaseline;

    it('has at least three runs and no paths, ids or run names', () => {
        const body = baseline();
        assert.ok((body.match(/^## Run \d+$/gm) ?? []).length >= 3);
        assert.deepEqual(
            body.match(/^## .*$/gm)!.filter((h) => !/^## Run \d+$/.test(h)),
            [],
        );
        assert.doesNotMatch(
            body,
            /\/|\.shield|[0-9a-f]{8}-[0-9a-f]{4}|\d{4}-\d{2}-\d{2}-[a-z]/,
        );
    });

    it('holds only numbers and known ids in its tables', () => {
        assert.ok(tableCells(baseline()) > 0);
    });
});
