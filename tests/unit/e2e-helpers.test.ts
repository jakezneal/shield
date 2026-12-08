// The end-to-end checks lean on these ports of the old suite's awk and grep helpers, so each
// is shown here to pass good input and fail bad input.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import {
    docsMatch,
    noDoubleBlanks,
    noEmptySections,
    rolePattern,
} from '../e2e/helpers/docs.ts';
import { namesOnlyInstalled } from '../e2e/helpers/references.ts';
import {
    bodyOf,
    frontmatter,
    markersOk,
    tomlBody,
    tomlValue,
} from '../e2e/helpers/text.ts';

const work = mkdtempSync(join(tmpdir(), 'shield-unit-'));
after(() => rmSync(work, { recursive: true, force: true }));

let count = 0;
/** Only the Architect is installed, so every other role counts as missing. */
function project(files: Record<string, string>): string {
    const dir = join(work, `p${count++}`);
    const listed = Object.keys(files).map((f) => `0000  ${f}`);
    const all: Record<string, string> = {
        ...files,
        '.agents/shield.manifest': [
            '# shield 0.0.0',
            '# roles: architect',
            ...listed,
            '',
        ].join('\n'),
    };
    const seeds = [
        '.skills/local.md',
        '.skills/tools.md',
        'AGENTS.md',
        '.memory/project.md',
        '.memory/commands.md',
    ];
    for (const f of [
        ...seeds,
        '.memory/decisions.md',
        '.memory/pitfalls.md',
        '.memory/product.md',
        '.memory/workflow.md',
    ]) {
        if (!(f in all)) all[f] = 'text\n';
    }
    for (const [path, text] of Object.entries(all)) {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), text);
    }
    return dir;
}

describe('frontmatter', () => {
    const text = '---\nname: a\ndescription: b: c\n---\nmodel: body\n';
    it('reads a top-level key', () =>
        assert.equal(frontmatter(text, 'description'), 'b: c'));
    it('ignores keys after the frontmatter', () =>
        assert.equal(frontmatter(text, 'model'), ''));
    it('ignores a file without frontmatter', () =>
        assert.equal(frontmatter('name: a\n', 'name'), ''));
});

describe('tomlValue', () => {
    it('reads and unescapes a string', () =>
        assert.equal(tomlValue('k = "a \\"b\\" \\\\c"\n', 'k'), 'a "b" \\c'));
    it('ignores another key or an indented one', () =>
        assert.equal(tomlValue(' k = "a"\nkk = "b"\n', 'k'), ''));
});

describe('bodyOf', () => {
    it('takes what follows the frontmatter', () =>
        assert.equal(
            bodyOf('---\na: b\n---\n\n\none\n\n---\ntwo\n\n'),
            'one\n\n---\ntwo',
        ));
    it('is empty without a closed frontmatter', () =>
        assert.equal(bodyOf('---\na: b\none\n'), ''));
});

describe('tomlBody', () => {
    it('takes the developer instructions', () =>
        assert.equal(
            tomlBody(
                "a = 1\ndeveloper_instructions = '''\none\n\ntwo\n'''\nlast\n",
            ),
            'one\n\ntwo',
        ));
    it('is empty without the exact opening line', () =>
        assert.equal(tomlBody('developer_instructions = """\none\n'), ''));
});

describe('markersOk', () => {
    const ids = ['architect', 'tester'];
    it('passes nested and combined conditions', () => {
        assert.ok(
            markersOk(
                '<!-- role: architect|tester -->\n<!-- role: !tester -->\nx\n<!-- /role -->\n<!-- /role -->\n',
                ids,
            ),
        );
    });
    for (const [label, text] of [
        ['an unclosed block', '<!-- role: tester -->\n'],
        ['a stray close', '<!-- /role -->\n'],
        ['an unknown role', '<!-- role: cto -->\n<!-- /role -->\n'],
        ['a bare !', '<!-- role: ! -->\n<!-- /role -->\n'],
        ['an empty condition', '<!-- role:  -->\n<!-- /role -->\n'],
        ['an empty name', '<!-- role: tester| -->\n<!-- /role -->\n'],
        ["a marker that isn't alone", 'text <!-- /role -->\n'],
    ] as const) {
        it(`fails ${label}`, () => assert.equal(markersOk(text, ids), false));
    }
});

describe('noEmptySections', () => {
    it('passes headings with text, subsections or fenced headings', () => {
        assert.ok(
            noEmptySections(
                project({
                    'a.md': '# A\n## B\ntext\n```\n## C\n## D\n```\n',
                    '.agents/templates/t.md': '# Empty\n',
                }),
            ),
        );
    });
    it('fails a heading followed by one of the same level', () =>
        assert.equal(
            noEmptySections(project({ 'a.md': '## A\n\n## B\ntext\n' })),
            false,
        ));
    it('fails a heading that ends a file', () =>
        assert.equal(
            noEmptySections(project({ 'a.md': 'text\n## A\n' })),
            false,
        ));
});

describe('noDoubleBlanks', () => {
    it('passes single blank lines, and other file types', () =>
        assert.ok(
            noDoubleBlanks(
                project({ 'a.md': 'a\n\nb\n', 'b.txt': 'a\n\n\nb\n' }),
            ),
        ));
    it('fails two blank lines in a row', () =>
        assert.equal(
            noDoubleBlanks(project({ 'a.toml': 'a\n\n \t\nb\n' })),
            false,
        ));
});

describe("docsMatch's role-name pattern", () => {
    const pattern = rolePattern('developer', 'Developer');
    for (const text of [
        'the Developer.',
        'developers',
        'See _Developer_ for details.',
        'Developer_',
        '.agents/developer.md',
        'shield-developer',
    ]) {
        it(`matches ${text}`, () => assert.match(text, pattern));
    }
    for (const text of [
        'A developer_tools value.',
        'redeveloper',
        'Developer2',
        'éDeveloper',
        '.agents/developerXmd',
    ]) {
        it(`does not match ${text}`, () => assert.doesNotMatch(text, pattern));
    }
});

describe('docsMatch', () => {
    it('passes a project that names only installed roles', () =>
        assert.ok(docsMatch(project({ 'a.md': 'The Architect.\n' }))));
    it('fails a name of a missing role', () =>
        assert.equal(docsMatch(project({ 'a.md': 'The TESTER.\n' })), false));
    it('fails a marker', () =>
        assert.equal(
            docsMatch(project({ 'a.md': '<!-- /role -->\n' })),
            false,
        ));
    it('leaves out the seeds when asked for managed files', () => {
        const dir = project({});
        writeFileSync(join(dir, '.memory/project.md'), 'The Tester.\n');
        assert.equal(docsMatch(dir), false);
        assert.ok(docsMatch(dir, 'managed'));
    });
});

describe('namesOnlyInstalled', () => {
    const installed = {
        '.claude/skills/shield/SKILL.md': 'Read `.agents/a.md`.\n',
        '.agents/a.md': 'Run `/shield <request>`, or `$shield` in Codex.\n',
    };
    it('passes paths and commands that are installed', () =>
        assert.ok(namesOnlyInstalled(project(installed))));
    it('fails a command that is not installed', () =>
        assert.equal(
            namesOnlyInstalled(
                project({ ...installed, 'b.md': 'Use `/shield-idea new`.\n' }),
            ),
            false,
        ));
    it('fails a path that is not installed', () =>
        assert.equal(
            namesOnlyInstalled(
                project({ ...installed, 'b.md': 'See `.agents/ideas.md`.\n' }),
            ),
            false,
        ));
    it('ignores scripts, folders and paths inside other folders', () =>
        assert.ok(
            namesOnlyInstalled(
                project({
                    ...installed,
                    'b.md': [
                        'node .agents/scripts/shield-jobs.mjs',
                        '.claude/hooks/shield-save-report.mjs',
                        '`.claude/skills/shield*/` and `.claude/agents/shield-<id>.md`',
                        '`clients/.memory/profile.md` and `ideas/x/.agents/y.md`',
                        '`.agents/*.md` and `.agents/skills/shield-<name>/SKILL.md`',
                        '',
                    ].join('\n'),
                    '.agents/scripts/shield-jobs.mjs': '',
                }),
            ),
        ));
    it('fails a missing script', () =>
        assert.equal(
            namesOnlyInstalled(
                project({
                    ...installed,
                    'b.md': 'node .agents/scripts/shield-jobs.mjs\n',
                }),
            ),
            false,
        ));
    it('leaves out AGENTS.md', () => {
        const dir = project(installed);
        writeFileSync(join(dir, 'AGENTS.md'), 'Use `/shield-idea`.\n');
        assert.ok(namesOnlyInstalled(dir));
    });
});
