import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture, installedIn, recordedRoles } from '../helpers/docs.ts';
import { read } from '../helpers/fs.ts';
import { inst, project } from '../helpers/run.ts';
import { frontmatter } from '../helpers/text.ts';

const NEW = ['information-architect', 'ux-designer'];
const DESIGN = ['architect', 'designer', ...NEW];
const READ_ONLY = 'never create, change, comment on, export or share';

describe('Design roles', () => {
    const D = () => fixture('architect,design');
    const at = (file: string) => join(D(), file);
    const claude = (id: string) => read(at(`.claude/agents/shield-${id}.md`));

    it('architect,design installs the Architect and the three design roles for every tool', () =>
        assert.ok(installedIn(D(), ...DESIGN)));
    it('the new roles are read-only in Cursor', () => {
        for (const id of NEW)
            assert.equal(
                frontmatter(
                    read(at(`.cursor/agents/shield-${id}.md`)),
                    'readonly',
                ),
                'true',
                id,
            );
    });
    it('the new Claude agents have only the read and web tools', () => {
        for (const id of NEW)
            assert.equal(
                frontmatter(claude(id), 'tools'),
                'Read, Grep, Glob, WebFetch, WebSearch, Skill',
                id,
            );
    });
    it('the new agents use design tools for reading only, and return a brief', () => {
        assert.ok(claude('information-architect').includes(READ_ONLY));
        assert.ok(claude('ux-designer').includes(READ_ONLY));
        assert.ok(
            claude('information-architect').includes(
                '## IA acceptance criteria',
            ),
        );
        assert.ok(claude('ux-designer').includes('## UX acceptance criteria'));
    });

    it('the design group installs without the Architect, where nothing dispatches the Designer', () => {
        const dir = fixture('design');
        assert.ok(installedIn(dir, ...NEW, 'designer'));
        assert.equal(
            recordedRoles(dir),
            'designer information-architect ux-designer',
        );
        assert.ok(
            read(join(dir, '.claude/agents/shield-designer.md')).includes(
                'No planning role and no drafting role for posts is installed, so nothing dispatches you.',
            ),
        );
    });

    describe('with the UX Designer and no Designer', () => {
        const U = () =>
            fixture('architect,ux-designer,developer,reviewer,tester');
        const dispatcher = () => read(join(U(), '.agents/dispatcher.md'));
        const architect = () =>
            read(join(U(), '.claude/agents/shield-architect.md'));
        it('the Dispatcher dispatches the UX Designer only', () => {
            const text = dispatcher();
            assert.ok(text.includes('**UX Designer** (UX)'));
            assert.ok(text.includes('`ux.md`'));
            assert.ok(!text.includes('Information Architect'));
            assert.ok(!text.includes('`ia.md`'));
            assert.ok(!text.includes('Dispatch the **Designer**'));
        });
        it('the Architect marks each discipline and writes UI decisions itself', () => {
            const text = architect();
            assert.match(text, /one line per discipline/);
            assert.ok(text.includes('No UI design role is installed'));
            assert.ok(!text.includes('No design role is installed'));
        });
        it('the Dispatcher keeps the Design phase', () =>
            assert.ok(!dispatcher().includes('No design role is installed')));
    });

    it('with no coding role, the user builds from the design briefs too', () => {
        const text = read(
            join(fixture('architect,ux-designer'), '.agents/dispatcher.md'),
        );
        assert.ok(text.includes('`design.md`, `ia.md` or `ux.md`'));
    });

    it('with only the Designer, the Design phase is unchanged', () => {
        const text = read(
            join(
                fixture('architect,designer,developer,reviewer,tester'),
                '.agents/dispatcher.md',
            ),
        );
        assert.ok(text.includes('Dispatch the **Designer**'));
        assert.ok(!text.includes('`ia.md`'));
        assert.ok(!text.includes('`ux.md`'));
    });

    it('role tools from .skills/tools.md reach the UX Designer', () => {
        const dir = project('design-tools');
        assert.equal(
            inst('--project', dir, '--roles', 'architect,ux-designer').status,
            0,
        );
        const table = join(dir, '.skills/tools.md');
        writeFileSync(
            table,
            read(table).replace(
                '| UX Designer | - |',
                '| UX Designer | mcp__figma__get_screenshot, mcp__figma__get_metadata |',
            ),
        );
        assert.equal(inst('--project', dir, '--update').status, 0);
        assert.equal(
            frontmatter(
                read(join(dir, '.claude/agents/shield-ux-designer.md')),
                'tools',
            ),
            'Read, Grep, Glob, WebFetch, WebSearch, Skill, mcp__figma__get_screenshot, mcp__figma__get_metadata',
        );
    });

    it('an update without --roles keeps the recorded roles', () => {
        const dir = project('design-update');
        assert.equal(
            inst('--project', dir, '--roles', 'architect,designer,developer')
                .status,
            0,
        );
        const before = recordedRoles(dir);
        assert.equal(inst('--project', dir, '--update').status, 0);
        assert.equal(recordedRoles(dir), before);
        assert.equal(before, 'architect designer developer');
    });
});
