import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture, holding, installedIn, shieldFiles } from '../helpers/docs.ts';
import { isFile, read } from '../helpers/fs.ts';
import { inst, project } from '../helpers/run.ts';
import { frontmatter } from '../helpers/text.ts';

const DONE_EXCEPTION =
    "the Editor ran every command in the plan's Verification";
const DOCUMENTS_ONLY = "Test-first doesn't apply: documents only.";
const OLD_PASS = /READY_FOR_TEST/;

describe('Content roles', () => {
    const C = () => fixture('content');
    const agent = (dir: string, id: string, tool = 'claude') =>
        read(join(dir, `.${tool}/agents/shield-${id}.md`));

    it('the content group installs the Writer and Editor for every tool', () =>
        assert.ok(installedIn(C(), 'writer', 'editor')));
    it('the Writer may edit in Cursor and the Editor is read-only', () => {
        assert.equal(
            frontmatter(agent(C(), 'writer', 'cursor'), 'readonly'),
            'false',
        );
        assert.equal(
            frontmatter(agent(C(), 'editor', 'cursor'), 'readonly'),
            'true',
        );
    });
    it('the Writer edits and runs commands, on Sonnet', () => {
        const text = agent(C(), 'writer');
        assert.equal(
            frontmatter(text, 'tools'),
            'Read, Edit, Write, Grep, Glob, Bash, Skill',
        );
        assert.equal(frontmatter(text, 'model'), 'sonnet');
        assert.equal(frontmatter(text, 'effort'), '');
    });
    it('the Editor only reads and runs checks, on Opus with high effort', () => {
        const text = agent(C(), 'editor');
        assert.equal(
            frontmatter(text, 'tools'),
            'Read, Grep, Glob, Bash, WebFetch, WebSearch, Skill',
        );
        assert.equal(frontmatter(text, 'model'), 'opus');
        assert.equal(frontmatter(text, 'effort'), 'high');
    });
    it('the Writer writes no code, publishes nothing and recalls its memory', () => {
        const text = agent(C(), 'writer');
        assert.ok(text.includes('Never write or change code'));
        assert.ok(text.includes('Never send, post or publish'));
        assert.ok(text.includes('recall --role writer'));
    });
    it('the Editor numbers its findings and says whether it ran every check', () => {
        const text = agent(C(), 'editor');
        assert.ok(text.includes('`E1`'));
        assert.ok(text.includes('All Verification commands run:'));
        assert.ok(text.includes('recall --role editor'));
    });
    it('the Editor checks sources on the web, never through the shell', () => {
        const text = agent(C(), 'editor');
        assert.ok(text.includes('Never call an outside service through it'));
        assert.ok(text.includes('quote the passage with its URL and the date'));
    });
    it("the Writer cites the Editor's sources only with the Editor", () => {
        assert.ok(agent(C(), 'writer').includes('checked by the Editor'));
        const alone = agent(fixture('architect,writer'), 'writer');
        assert.ok(!alone.includes('Editor'));
    });

    describe('with the Architect', () => {
        const A = () => fixture('architect,content');
        const dispatcher = () => read(join(A(), '.agents/dispatcher.md'));
        it('the Writer builds and a new Editor reviews, with one routine stop', () => {
            const text = dispatcher();
            for (const phrase of [
                'Dispatch the **Writer**',
                'Dispatch a **new Editor**',
                'One routine stop',
                'No testing role is installed',
                DONE_EXCEPTION,
            ])
                assert.ok(text.includes(phrase), phrase);
        });
        it('there is no fallback for building or reviewing', () => {
            const text = dispatcher();
            assert.ok(!text.includes('No coding role is installed'));
            assert.ok(!text.includes('No review role is installed'));
        });
        it('the Editor numbers its findings in handoffs', () =>
            assert.ok(
                read(join(A(), '.agents/handoffs.md')).includes(
                    'The Editor numbers findings `E1`, `E2` and so on.',
                ),
            ));
        it('the run, plan and review commands and the memory script install', () => {
            for (const file of [
                '.claude/skills/shield/SKILL.md',
                '.claude/skills/shield-plan/SKILL.md',
                '.claude/skills/shield-review/SKILL.md',
                '.agents/scripts/shield-memory.mjs',
                '.agents/templates/memory-record.md',
            ])
                assert.ok(isFile(join(A(), file)), file);
        });
        it('the Architect plans documents without test-first', () =>
            assert.ok(agent(A(), 'architect').includes(DOCUMENTS_ONLY)));
        it('the Editor passes a change with APPROVED, which names no later phase', () => {
            assert.ok(agent(A(), 'editor').includes('Return `APPROVED`'));
            assert.ok(
                read(join(A(), '.agents/handoffs.md')).includes(
                    '| `APPROVED` | Meets the plan',
                ),
            );
            assert.ok(dispatcher().includes('3. `APPROVED`: the next phase'));
            assert.deepEqual(holding(A(), shieldFiles(A()), OLD_PASS), []);
        });
    });

    describe('with the engineering roles', () => {
        const E = () => fixture('engineering,content');
        it('the Developer builds and the Reviewer reviews', () => {
            const text = read(join(E(), '.agents/dispatcher.md'));
            assert.ok(text.includes('Dispatch the **Developer**'));
            assert.ok(!text.includes('Dispatch the **Writer**'));
            assert.ok(!text.includes('Dispatch a **new Editor**'));
            assert.ok(!text.includes(DONE_EXCEPTION));
        });
        it('the Architect keeps test-first', () =>
            assert.ok(!agent(E(), 'architect').includes(DOCUMENTS_ONLY)));
        it('the Reviewer passes a change with APPROVED', () => {
            assert.ok(agent(E(), 'reviewer').includes('Return `APPROVED`'));
            assert.deepEqual(holding(E(), shieldFiles(E()), OLD_PASS), []);
        });
    });

    it('with the Developer and no Reviewer, the Editor reviews', () => {
        const text = read(
            join(
                fixture('architect,developer,editor'),
                '.agents/dispatcher.md',
            ),
        );
        assert.ok(text.includes('Dispatch a **new Editor**'));
        assert.ok(!text.includes('Dispatch the **Writer**'));
    });

    it('with the Tester, the Editor never stands in for testing', () =>
        assert.ok(
            !read(
                join(
                    fixture('architect,writer,editor,tester'),
                    '.agents/dispatcher.md',
                ),
            ).includes(DONE_EXCEPTION),
        ));

    it('with the Reviewer and no Tester, the Editor never stands in for testing', () => {
        const dir = fixture('architect,writer,reviewer,editor');
        const text =
            read(join(dir, '.agents/dispatcher.md')) +
            read(join(dir, '.agents/README.md'));
        for (const phrase of [
            DONE_EXCEPTION,
            'stands in for testing',
            "the Editor's checks",
            "the Editor runs the plan's checks",
        ])
            assert.ok(!text.includes(phrase), phrase);
    });

    it('the Editor alone installs the review command and dispatches the Editor', () => {
        const dir = project('editor-alone');
        const r = inst('--project', dir, '--roles', 'editor');
        assert.equal(r.status, 0, r.out);
        assert.ok(isFile(join(dir, '.claude/skills/shield-review/SKILL.md')));
        assert.ok(
            read(join(dir, '.agents/dispatcher.md')).includes(
                'Dispatch the Editor',
            ),
        );
        assert.ok(r.out.includes('/shield-review'), r.out);
    });
});
