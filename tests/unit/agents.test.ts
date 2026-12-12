import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    checkAgentSource,
    fmBody,
    fmValue,
    genCodex,
    genCursor,
    renderAgent,
    roleTools,
} from '../../src/agents.ts';
import { Die } from '../../src/die.ts';

function tools(
    table: string | undefined,
    role: string,
): { value: string; warnings: string[] } {
    const warnings: string[] = [];
    const value = roleTools(table, role, (m) => warnings.push(m));
    return { value, warnings };
}

const header = '| Role | Extra tools |\n|---|---|\n';

describe('extra tools for a role', () => {
    it('gives nothing without a tools.md, or without a row for the role', () => {
        assert.deepEqual(tools(undefined, 'developer'), {
            value: '',
            warnings: [],
        });
        assert.deepEqual(tools(`${header}| Architect | - |\n`, 'developer'), {
            value: '',
            warnings: [],
        });
    });

    it('finds the row by role id, ignoring case and extra spaces', () => {
        assert.equal(
            tools(
                `${header}|   PRODUCT   owner | mcp__a__b |\n`,
                'product-owner',
            ).value,
            'mcp__a__b',
        );
    });

    it('accepts exact tool names and whole servers, and drops backticks and spaces', () => {
        assert.equal(
            tools(
                `${header}| Developer | \`mcp__storybook__*\`, mcp__storybook__docs-list |\n`,
                'developer',
            ).value,
            'mcp__storybook__*, mcp__storybook__docs-list',
        );
    });

    it('treats - and empty entries as none', () => {
        assert.deepEqual(tools(`${header}| Developer | - |\n`, 'developer'), {
            value: '',
            warnings: [],
        });
        assert.deepEqual(
            tools(`${header}| Developer | , -, |\n`, 'developer'),
            { value: '', warnings: [] },
        );
    });

    it('skips what a role must not have, saying why, and keeps the rest in order', () => {
        const r = tools(
            `${header}| Reviewer | mcp__s__docs-list, Agent, Write, mcp__*, bad;name, Edit, NotebookEdit, mcp__t__x |\n`,
            'reviewer',
        );
        assert.equal(r.value, 'mcp__s__docs-list, mcp__t__x');
        assert.deepEqual(r.warnings, [
            '.skills/tools.md: skipped Agent for reviewer (roles never dispatch agents)',
            '.skills/tools.md: skipped Write for reviewer (only the Developer edits files)',
            ".skills/tools.md: skipped 'mcp__*' for reviewer (use mcp__<server>__* for a whole server)",
            ".skills/tools.md: skipped 'bad;name' for reviewer (not a tool name)",
            '.skills/tools.md: skipped Edit for reviewer (only the Developer edits files)',
            '.skills/tools.md: skipped NotebookEdit for reviewer (only the Developer edits files)',
        ]);
    });

    it('lets the developer have the edit tools, but never Agent', () => {
        const r = tools(
            `${header}| Developer | Edit, Write, Agent, NotebookEdit |\n`,
            'developer',
        );
        assert.equal(r.value, 'Edit, Write, NotebookEdit');
        assert.deepEqual(r.warnings, [
            '.skills/tools.md: skipped Agent for developer (roles never dispatch agents)',
        ]);
    });

    it('lets the writer have the edit tools without a warning', () => {
        assert.deepEqual(
            tools(`${header}| Writer | Edit, Write |\n`, 'writer'),
            {
                value: 'Edit, Write',
                warnings: [],
            },
        );
    });

    it('rejects wildcards that are not a whole server, and other odd names', () => {
        const r = tools(
            `${header}| Tester | mcp____*, mcp__a*, *, mcp__ok__* , a/b, x y |\n`,
            'tester',
        );
        assert.equal(r.value, 'mcp__ok__*, xy');
        assert.deepEqual(r.warnings, [
            ".skills/tools.md: skipped 'mcp____*' for tester (use mcp__<server>__* for a whole server)",
            ".skills/tools.md: skipped 'mcp__a*' for tester (use mcp__<server>__* for a whole server)",
            ".skills/tools.md: skipped '*' for tester (use mcp__<server>__* for a whole server)",
            ".skills/tools.md: skipped 'a/b' for tester (not a tool name)",
        ]);
    });

    it('uses only the first row for the role, and keeps repeated tools', () => {
        assert.equal(
            tools(`${header}| Tester | a, a |\n| Tester | b |\n`, 'tester')
                .value,
            'a, a',
        );
    });

    it('does not treat a tab as a space', () => {
        const r = tools(`${header}| Tester | a\tb |\n`, 'tester');
        assert.equal(r.value, '');
        assert.deepEqual(r.warnings, [
            ".skills/tools.md: skipped 'a\tb' for tester (not a tool name)",
        ]);
    });
});

const agent = [
    '---',
    'name: shield-developer',
    'description: Shield Developer. Builds "things" with a \\ slash.',
    'tools: Read, Edit,Write',
    'model: sonnet',
    'color: green',
    '---',
    '',
    '',
    'You are the **Developer**.',
    '',
    '---',
    'More.',
    '',
].join('\n');

describe('frontmatter helpers', () => {
    it("reads a top-level key's value", () => {
        assert.equal(fmValue(agent, 'name'), 'shield-developer');
        assert.equal(fmValue(agent, 'color'), 'green');
        assert.equal(fmValue(agent, 'missing'), '');
    });

    it('reads nothing when the file does not start with frontmatter, or after it ends', () => {
        assert.equal(fmValue('name: x\n', 'name'), '');
        assert.equal(fmValue('---\nname: a\n---\nmodel: b\n', 'model'), '');
    });

    it('returns the body without the blank lines after the frontmatter', () => {
        assert.equal(
            fmBody(agent),
            'You are the **Developer**.\n\n---\nMore.\n',
        );
    });

    it('counts any two --- lines, even without opening frontmatter', () => {
        assert.equal(fmBody('a\n---\nb\n---\n\nc\n'), 'c\n');
        assert.equal(fmBody('no fence\n'), '');
    });
});

describe('an agent source', () => {
    const SOURCE = '.claude/agents/engineering/shield-developer.md';
    const refused = new Die(
        ".claude/agents/engineering/shield-developer.md needs frontmatter (--- lines) with name and description, then the role's text",
    );
    const ok = '---\nname: shield-developer\ndescription: d\n---\n\nText.\n';

    it('is accepted with frontmatter, its name, a description and a body', () => {
        assert.doesNotThrow(() => checkAgentSource('developer', ok, SOURCE));
        assert.doesNotThrow(() => checkAgentSource('developer', agent, SOURCE));
    });

    for (const [what, text] of [
        ['no opening ---', ok.replace('---\n', '')],
        ['no closing ---', ok.replace('---\n\n', '\n')],
        [
            'no closing --- but a later one in the body',
            `${ok.replace('---\n\n', '\n')}\n---\n\nTail.\n`,
        ],
        ['no name', ok.replace('name: shield-developer\n', '')],
        [
            "another role's name",
            ok.replace('shield-developer', 'shield-tester'),
        ],
        ['no description', ok.replace('description: d\n', '')],
        [
            'a blank description',
            ok.replace('description: d', 'description:   '),
        ],
        ['no body', ok.replace('Text.\n', '')],
        ['a blank body', ok.replace('Text.', '  \t')],
        ['nothing at all', ''],
    ] as const) {
        it(`is refused with ${what}`, () => {
            assert.throws(
                () => checkAgentSource('developer', text, SOURCE),
                refused,
            );
        });
    }
});

describe('the Claude Code agent', () => {
    it('is its source, unchanged, without extra tools', () => {
        assert.equal(renderAgent(agent, ''), agent);
    });

    it('appends extra tools that are not already there', () => {
        const out = renderAgent(agent, 'mcp__a__*, Read, mcp__b__x');
        assert.ok(
            out.includes('tools: Read, Edit,Write, mcp__a__*, mcp__b__x\n'),
        );
    });

    it("treats ', ' and ',' alike when finding existing tools, and keeps text outside the frontmatter", () => {
        const out = renderAgent(agent, 'Write');
        assert.ok(out.includes('tools: Read, Edit,Write\n'));
        const body = renderAgent('---\ntools: A\n---\ntools: B\n', 'C');
        assert.equal(body, '---\ntools: A, C\n---\ntools: B\n');
    });

    it('adds a final newline', () => {
        assert.equal(renderAgent('a', ''), 'a\n');
    });
});

describe('the Codex agent', () => {
    const models = { model: 'gpt-6.2-sol', effort: 'medium' };

    it('writes a TOML file with the instructions as a literal string', () => {
        assert.equal(
            genCodex('developer', agent, models),
            [
                'name = "shield-developer"',
                'description = "Shield Developer. Builds \\"things\\" with a \\\\ slash."',
                'model = "gpt-6.2-sol"',
                'model_reasoning_effort = "medium"',
                "developer_instructions = '''",
                'You are the **Developer**.',
                '',
                '---',
                'More.',
                "'''",
                '',
            ].join('\n'),
        );
    });

    it('leaves out the effort when there is none', () => {
        assert.ok(
            !genCodex('developer', agent, { model: 'm' }).includes(
                'model_reasoning_effort',
            ),
        );
    });

    it('refuses three single quotes in the text', () => {
        assert.throws(
            () => genCodex('developer', `${agent}It's '''bad'''.\n`, models),
            new Die(
                "the text for the developer role contains three single quotes, which Codex's developer_instructions can't hold",
            ),
        );
    });

    it('ends with the closing quotes even when there is no body', () => {
        assert.ok(
            genCodex(
                'developer',
                '---\ndescription: d\n---\n',
                models,
            ).endsWith("developer_instructions = '''\n'''\n"),
        );
    });
});

describe('the Cursor agent', () => {
    it('writes frontmatter with the model and read-only flag, then the body', () => {
        assert.equal(
            genCursor('developer', agent, 'claude-sonnet-5-5', false),
            [
                '---',
                'name: shield-developer',
                'description: Shield Developer. Builds "things" with a \\ slash.',
                'model: claude-sonnet-5-5',
                'readonly: false',
                '---',
                '',
                'You are the **Developer**.',
                '',
                '---',
                'More.',
                '',
            ].join('\n'),
        );
    });

    it('is read-only when the catalogue says so', () => {
        assert.ok(
            genCursor('developer', agent, 'm', true).includes(
                'readonly: true\n',
            ),
        );
    });
});
