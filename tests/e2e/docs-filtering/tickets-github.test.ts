import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture, shieldFiles } from '../helpers/docs.ts';
import { isFile, lines, read } from '../helpers/fs.ts';

const TOOLS = 'claude,codex,cursor';
const WITH = () => fixture('all', TOOLS, 'github');
const WITHOUT = () => fixture('all', TOOLS);

const flat = (text: string) => text.replace(/\s+/g, ' ');
const tickets = () => read(join(WITH(), '.agents/tickets.md'));
const dispatcher = (dir: string) => read(join(dir, '.agents/dispatcher.md'));

/** The GitHub section of tickets.md. */
function github(): string {
    const text = tickets();
    const start = text.indexOf('## GitHub issues (`Source: github`)');
    assert.notEqual(start, -1);
    return text.slice(start, text.indexOf('\n## ', start + 1));
}

function inOrder(text: string, ...parts: string[]): void {
    let from = 0;
    for (const part of parts) {
        const at = text.indexOf(part, from);
        assert.notEqual(at, -1, `missing or out of order: ${part}`);
        from = at + part.length;
    }
}

describe('workflow.md', () => {
    it('has the three GitHub settings, each explained', () => {
        for (const dir of [WITH(), WITHOUT()]) {
            const text = read(join(dir, '.memory/workflow.md'));
            for (const setting of [
                'GitHub repository:',
                'GitHub queue issue:',
                'GitHub updates: ask',
            ])
                assert.ok(text.includes(`\n- ${setting}\n  <!-- `), setting);
            assert.match(text, /github: a GitHub repository's issues/);
        }
    });
});

describe('The GitHub section of tickets.md', () => {
    it('maps every state', () => {
        const table = lines(github());
        for (const row of [
            '| Backlog | `Backlog`, `Draft` or no status |',
            '| Ready | `Todo` |',
            '| In progress | `In progress` |',
            '| Review | `In review` |',
            '| Blocked | The `blocked` label, whatever the status |',
            '| Done | Closed |',
        ])
            assert.ok(table.includes(row), row);
    });
    it('tries gh, then a loaded MCP server, then pasted text', () =>
        inOrder(
            github(),
            '\n1. `gh`, if `gh auth status --hostname github.com --active` succeeds.',
            "\n2. The GitHub MCP server's tools, only if they are already loaded",
            '\n3. Neither',
            'install or update `gh` (2.57 or later)',
            'gh auth login',
            'plain requests still work',
            'paste',
        ));
    it('sends an unset repository to set-up before anything else', () =>
        inOrder(
            github(),
            '`<repo>` is always the `GitHub repository` in `workflow.md`.',
            'If that is empty or missing, run **Set up shield** first.',
            '### Access',
        ));
    it('says Ready is empty when `next` finds nothing', () =>
        inOrder(
            github(),
            '- **`next`:**',
            "'status:Todo -label:blocked sort:created-asc'",
            'If that finds none, say Ready is empty and show the Backlog.',
            '- **Board:**',
        ));
    it('closes the issue only when the outcome is Done', () => {
        const text = flat(github());
        assert.ok(text.includes('`Closes #<n>` only when the outcome is Done'));
        assert.ok(text.includes('`Refs #<n>` for any other'));
        assert.ok(text.includes('pull request description'));
    });
    it('puts only digits from an ID in a command, and text in a file', () => {
        assert.ok(github().includes('Put only its digits in a command'));
        assert.ok(github().includes('through a file'));
        assert.ok(tickets().includes('`gh-12`'));
    });
    it('looks up logins with underscores, as managed users have', () =>
        assert.ok(
            flat(github()).includes(
                'anything but letters, digits, hyphens and underscores',
            ),
        ));
});

describe('Set up shield', () => {
    for (const [title, dir] of [
        ['with the ticket files', WITH],
        ['without them', WITHOUT],
    ] satisfies [string, () => string][]) {
        it(`offers GitHub and checks its statuses ${title}`, () => {
            const text = dispatcher(dir());
            assert.ok(text.includes('or GitHub issues (`github`)?'));
            assert.ok(text.includes('gh api repos/<repo>/planning-statuses'));
            assert.ok(text.includes('install or update `gh` (2.57 or later)'));
        });
    }
});

describe('The commit message', () => {
    const LINE = 'the closing line `.agents/tickets.md` gives';
    it('takes the closing line with tickets only', () => {
        assert.ok(dispatcher(WITH()).includes(LINE));
        assert.ok(!dispatcher(WITHOUT()).includes(LINE));
        assert.ok(
            dispatcher(WITHOUT()).includes(
                "following the project's convention in `.memory/project.md` if it has one, and including the ticket ID\n",
            ),
        );
    });
});

describe('The tool steps', () => {
    const ROW = '| Read or update GitHub issues |';
    const rows = (dir: string, file: string) =>
        lines(read(join(dir, file))).filter((l) => l.startsWith(ROW)).length;
    it('have a GitHub row per tool with tickets, and none without', () => {
        for (const [file, count] of [
            ['.claude/skills/shield/SKILL.md', 3],
            ['.agents/skills/shield/SKILL.md', 3],
        ] satisfies [string, number][]) {
            assert.equal(rows(WITH(), file), count, file);
            assert.equal(rows(WITHOUT(), file), 0, file);
        }
    });
    it('are there for a tool installed alone', () => {
        for (const [tool, file] of [
            ['claude', '.claude/skills/shield/SKILL.md'],
            ['codex', '.agents/skills/shield/SKILL.md'],
            ['cursor', '.agents/skills/shield/SKILL.md'],
        ] satisfies [string, string][])
            assert.equal(
                rows(fixture('engineering', tool, 'github'), file),
                1,
                tool,
            );
    });
});

describe('No installed file', () => {
    it("suggests connecting GitHub's MCP server", () => {
        const dir = WITH();
        for (const file of shieldFiles(dir)) {
            if (!isFile(join(dir, file))) continue;
            assert.doesNotMatch(
                read(join(dir, file)),
                /mcp add[^`\n]*github|api\.githubcopilot\.com|github-mcp-server/i,
                file,
            );
        }
    });
});
