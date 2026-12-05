import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderDoc } from '../../src/markers.ts';
import { validateCatalogue } from '../../src/schema.ts';
import {
    fillTables,
    modelsTable,
    refreshSource,
    rolesTable,
    scenarioModelsTable,
    scenariosTable,
    tablesFor,
    toolsTable,
} from '../../src/tables.ts';

// The first three roles of shield 0.7.0, and their rows in its tables, which installed
// output must not change. Frozen here, so that changing shield's catalogue doesn't
// touch these tests; catalogue.test.ts checks the real catalogue against the source tables.
const role = (
    name: string,
    requires: string[],
    job: string,
    cursorReadonly: boolean,
    claude: string,
    codex: string,
    effort: string,
    cursor: string,
) => ({
    id: name.toLowerCase(),
    name,
    group: 'engineering',
    requires,
    job,
    cursorReadonly,
    models: {
        claude:
            claude === 'opus'
                ? { model: claude, effort: 'high' }
                : { model: claude },
        codex: { model: codex, effort },
        cursor: { model: cursor },
    },
});
const c = validateCatalogue({
    groups: [{ id: 'engineering', name: 'Engineering' }],
    roles: [
        role(
            'Architect',
            [],
            'Investigates the codebase, asks blocking questions and writes the plan. Edits no code',
            true,
            'opus',
            'gpt-6.2-astra',
            'high',
            'claude-opus-5-5[effort=high]',
        ),
        role(
            'Designer',
            ['architect'],
            'Writes a design brief for UI work, when the plan needs one. Edits no code',
            true,
            'sonnet',
            'gpt-6.2-sol',
            'medium',
            'claude-sonnet-5-5',
        ),
        role(
            'Developer',
            [],
            'Implements the plan, test-first for behaviour changes. Edits code',
            false,
            'sonnet',
            'gpt-6.2-sol',
            'medium',
            'claude-sonnet-5-5',
        ),
    ],
});

const ROLES_0_7_0 = `| Role | Group | Requires | Job |
|---|---|---|---|
| Architect | engineering | - | Investigates the codebase, asks blocking questions and writes the plan. Edits no code |
| Designer | engineering | architect | Writes a design brief for UI work, when the plan needs one. Edits no code |
| Developer | engineering | - | Implements the plan, test-first for behaviour changes. Edits code |
`;

const MODELS_0_7_0 = `| Role | Claude Code model | Claude Code effort | Codex model | Codex effort | Cursor model |
|---|---|---|---|---|---|
| Architect | \`opus\` | \`high\` | \`gpt-6.2-astra\` | \`high\` | \`claude-opus-5-5[effort=high]\` |
| Designer | \`sonnet\` | \`-\` | \`gpt-6.2-sol\` | \`medium\` | \`claude-sonnet-5-5\` |
| Developer | \`sonnet\` | \`-\` | \`gpt-6.2-sol\` | \`medium\` | \`claude-sonnet-5-5\` |
`;

const TOOLS_0_7_0 = `| Role | Extra tools |
|---|---|
| Architect | - |
| Designer | - |
| Developer | - |
`;

const GENERATORS = [
    ['roles', rolesTable, ROLES_0_7_0],
    ['models', modelsTable, MODELS_0_7_0],
    ['tools', toolsTable, TOOLS_0_7_0],
] as const;

const SUBSETS = [
    ['architect'],
    ['developer'],
    ['architect', 'designer'],
    ['architect', 'developer'],
];

describe('the generated tables', () => {
    for (const [name, generate, expected] of GENERATORS) {
        it(`give 0.7.0's ${name} table for every role`, () => {
            assert.equal(generate(c, c.ids), expected);
        });

        it(`give what 0.7.0's row filtering left of the ${name} table for fewer roles`, () => {
            for (const ids of SUBSETS) {
                const filtered = renderDoc('x', expected, ids, c.ids);
                assert.ok(filtered.ok);
                assert.equal(generate(c, ids), filtered.text, ids.join(' '));
            }
        });
    }

    it('keep catalogue order whatever order the ids are given in', () => {
        assert.equal(
            toolsTable(c, ['developer', 'architect']),
            '| Role | Extra tools |\n|---|---|\n| Architect | - |\n| Developer | - |\n',
        );
    });

    it('list more than one requirement with commas', () => {
        const two = {
            ...c,
            roles: c.roles.map((r) =>
                r.id === 'developer'
                    ? { ...r, requires: ['architect', 'designer'] }
                    : r,
            ),
        };
        assert.match(
            rolesTable(two, ['developer']),
            /^\| Developer \| engineering \| architect, designer \| /m,
        );
    });

    it('are offered by name', () => {
        assert.deepEqual(tablesFor(c, c.ids), {
            roles: ROLES_0_7_0,
            models: MODELS_0_7_0,
            scenarios:
                '| Scenario | Use when | Developer level |\n|---|---|---|\n',
            'scenario-models': 'No scenario changes an installed role.\n',
            tools: TOOLS_0_7_0,
        });
    });
});

describe('the scenario tables', () => {
    const s = validateCatalogue({
        groups: c.groups,
        roles: c.roles,
        scenarios: [
            {
                id: 'light',
                useWhen: 'Small changes',
                level: 'junior',
                models: {},
            },
            {
                id: 'heavy',
                useWhen: 'Risky changes',
                level: 'senior',
                models: {
                    developer: { claude: { model: 'opus', effort: 'high' } },
                    designer: {
                        codex: { model: 'gpt-x' },
                        cursor: { model: 'c' },
                    },
                },
            },
        ],
    });

    it('list every scenario, whatever roles are installed, with the level only for a Developer', () => {
        assert.equal(
            scenariosTable(s, ['architect']),
            '| Scenario | Use when |\n|---|---|\n| `light` | Small changes |\n| `heavy` | Risky changes |\n',
        );
        assert.equal(
            scenariosTable(s, ['developer']),
            '| Scenario | Use when | Developer level |\n|---|---|---|\n| `light` | Small changes | junior |\n| `heavy` | Risky changes | senior |\n',
        );
    });

    it("give each installed role a scenario changes, in catalogue order, keeping the tools it doesn't name", () => {
        assert.equal(
            scenarioModelsTable(s, ['developer', 'designer']),
            `| Scenario | Role | Claude Code model | Claude Code effort | Codex model | Codex effort | Cursor model |
|---|---|---|---|---|---|---|
| \`heavy\` | Designer | \`sonnet\` | \`-\` | \`gpt-x\` | \`-\` | \`c\` |
| \`heavy\` | Developer | \`opus\` | \`high\` | \`gpt-6.2-sol\` | \`medium\` | \`claude-sonnet-5-5\` |
`,
        );
    });

    it('say so when no installed role changes', () => {
        assert.equal(
            scenarioModelsTable(s, ['architect']),
            'No scenario changes an installed role.\n',
        );
    });
});

describe('filling the table blocks', () => {
    const tables = { roles: '| R |\n|---|\n', tools: '| T |\n' };
    const fill = (text: string) => fillTables('doc.md', text, tables);

    it('replaces each block, marker lines included, with the named table', () => {
        assert.deepEqual(
            fill(
                'a\n\n<!-- table: roles -->\nold\n<!-- /table -->\n\nb\n<!-- table: tools -->\n<!-- /table -->\n',
            ),
            {
                ok: true,
                text: 'a\n\n| R |\n|---|\n\nb\n| T |\n',
            },
        );
    });

    it('leaves a document without blocks alone', () => {
        assert.deepEqual(fill('a\n| b |\n'), { ok: true, text: 'a\n| b |\n' });
        assert.deepEqual(fill(''), { ok: true, text: '' });
    });

    for (const [what, text, error] of [
        [
            'an unknown table name',
            '<!-- table: cto -->\n<!-- /table -->\n',
            'doc.md: unknown table: cto',
        ],
        [
            'a name every object has',
            '<!-- table: constructor -->\n<!-- /table -->\n',
            'doc.md: unknown table: constructor',
        ],
        [
            'an unclosed block',
            '<!-- table: roles -->\n| x |\n',
            'doc.md: a table block is never closed',
        ],
        [
            'a block inside a block',
            '<!-- table: roles -->\n<!-- table: tools -->\n<!-- /table -->\n',
            'doc.md: a table block opened inside another',
        ],
        [
            'a stray close',
            'a\n<!-- /table -->\n',
            'doc.md: closing table marker without an opening one',
        ],
        [
            "a marker that isn't alone on its line",
            'x <!-- table: roles -->\n',
            'doc.md: malformed table marker',
        ],
        [
            'a marker without a name',
            '<!-- table -->\n<!-- /table -->\n',
            'doc.md: malformed table marker',
        ],
        [
            'trailing text after a close',
            '<!-- table: roles -->\n<!-- /table --> x\n',
            'doc.md: malformed table marker',
        ],
    ] as const) {
        it(`refuses ${what}, naming the file`, () => {
            assert.deepEqual(fill(text), { ok: false, error });
        });
    }
});

describe("refreshing a source file's block", () => {
    const block = (body: string) =>
        `a\n\n<!-- table: tools -->\n${body}<!-- /table -->\n\nb\n`;

    it('rewrites the table between the markers and keeps them', () => {
        assert.deepEqual(
            refreshSource('doc.md', ['tools'], block('stale\n'), c),
            { ok: true, text: block(TOOLS_0_7_0) },
        );
        assert.deepEqual(
            refreshSource('doc.md', ['tools'], block(TOOLS_0_7_0), c),
            { ok: true, text: block(TOOLS_0_7_0) },
        );
    });

    it('refuses a file without exactly one block of that name', () => {
        const error = {
            ok: false,
            error: 'doc.md: needs exactly one <!-- table: tools --> block and no other table',
        };
        for (const text of [
            'no block\n',
            block('') + block(''),
            block('').replace('tools', 'roles'),
        ]) {
            assert.deepEqual(
                refreshSource('doc.md', ['tools'], text, c),
                error,
                text,
            );
        }
    });

    it('refreshes several blocks in one file, and refuses one that is missing', () => {
        const two = `<!-- table: roles -->\n<!-- /table -->\nx\n<!-- table: tools -->\n<!-- /table -->\n`;
        assert.deepEqual(refreshSource('doc.md', ['tools', 'roles'], two, c), {
            ok: true,
            text: `<!-- table: roles -->\n${ROLES_0_7_0}<!-- /table -->\nx\n<!-- table: tools -->\n${TOOLS_0_7_0}<!-- /table -->\n`,
        });
        assert.deepEqual(refreshSource('doc.md', ['roles', 'models'], two, c), {
            ok: false,
            error: 'doc.md: needs exactly one <!-- table: roles --> block, one <!-- table: models --> block and no other table',
        });
    });

    it('passes on a broken block', () => {
        assert.deepEqual(
            refreshSource('doc.md', ['tools'], '<!-- table: tools -->\n', c),
            { ok: false, error: 'doc.md: a table block is never closed' },
        );
    });
});
