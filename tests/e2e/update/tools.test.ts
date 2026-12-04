import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
    CLAUDE_FILES,
    CODEX_FILES,
    CURSOR_FILES,
    SHARED_SKILLS,
} from '../helpers/catalogue.ts';
import {
    dropLines,
    grep,
    isFile,
    read,
    sameSnapshot,
    snapshot,
} from '../helpers/fs.ts';
import { inst, project, work } from '../helpers/run.ts';

describe('Choosing tools', () => {
    const T = project('tools');
    const at = (file: string) => join(T, file);
    const manifest = at('.agents/shield.manifest');
    const update = (...tools: string[]) =>
        inst(
            '--project',
            T,
            '--update',
            ...(tools.length ? ['--tools', ...tools] : []),
        );
    let before: string;
    const updateAfterSnapshot = () => {
        before = snapshot(T);
        update();
        assert.ok(sameSnapshot(before, T));
    };

    it('install for Claude Code only succeeds', () =>
        assert.equal(
            inst('--project', T, '--roles', 'all', '--tools', 'claude').status,
            0,
        ));
    for (const f of CLAUDE_FILES)
        it(`Claude Code only installs ${f}`, () => assert.ok(isFile(at(f))));
    it('Claude Code only installs no Codex files', () =>
        assert.ok(!existsSync(at('.codex'))));
    it('Claude Code only installs no Cursor files', () =>
        assert.ok(!existsSync(at('.cursor'))));
    it('Claude Code only installs no shared skills', () =>
        assert.ok(!existsSync(at('.agents/skills'))));
    it('records the chosen tools', () =>
        assert.ok(grep(manifest, /^# tools: claude$/)));
    it('update keeps the chosen tools', updateAfterSnapshot);
    it('switching to Codex and Cursor succeeds', () =>
        assert.equal(update('cursor,codex').status, 0));
    for (const f of [...CODEX_FILES, ...CURSOR_FILES, ...SHARED_SKILLS])
        it(`switching installs ${f}`, () => assert.ok(isFile(at(f))));
    it('switching removes Claude Code files', () =>
        assert.ok(!existsSync(at('.claude'))));
    it('switching removes the CLAUDE.md shield created', () =>
        assert.ok(!existsSync(at('CLAUDE.md'))));
    it('records tools in a fixed order', () =>
        assert.ok(grep(manifest, /^# tools: codex cursor$/)));
    it('repeating the update changes nothing', updateAfterSnapshot);
    it('switching to Cursor only succeeds', () =>
        assert.equal(update('cursor').status, 0));
    it('Cursor only removes Codex files', () =>
        assert.ok(!existsSync(at('.codex'))));
    it('Cursor only keeps the shared skills', () =>
        assert.ok(isFile(at('.agents/skills/shield/SKILL.md'))));
    it('refuses an unknown tool', () =>
        assert.notEqual(update('claude,vim').status, 0));
    it('refuses an empty tool list', () =>
        assert.notEqual(update(',').status, 0));

    const O = project('old-manifest');
    const old = join(O, '.agents/shield.manifest');
    it('update from a manifest without tools succeeds', () => {
        inst('--project', O, '--roles', 'all', '--tools', 'claude');
        const without = join(work(), 'manifest-without-tools');
        dropLines(old, /^# tools: /, without);
        writeFileSync(old, read(without));
        assert.equal(inst('--project', O, '--update').status, 0);
    });
    it('it then installs every tool', () =>
        assert.ok(grep(old, /^# tools: claude codex cursor$/)));
});

describe('The report hook follows Claude Code', () => {
    const hook = '.claude/hooks/shield-save-report.mjs';
    for (const tool of ['codex', 'cursor']) {
        const dir = project(`hook-${tool}`);
        const update = (tools: string) =>
            assert.equal(
                inst('--project', dir, '--update', '--tools', tools).status,
                0,
            );
        it(`a ${tool} only install has no hooks folder`, () => {
            assert.equal(
                inst('--project', dir, '--roles', 'all', '--tools', tool)
                    .status,
                0,
            );
            assert.ok(!existsSync(join(dir, '.claude/hooks')));
        });
        it(`adding Claude Code to ${tool} adds the script`, () => {
            update(`claude,${tool}`);
            assert.ok(isFile(join(dir, hook)));
        });
        it(`removing Claude Code from ${tool} removes it and its folder`, () => {
            update(tool);
            assert.ok(!existsSync(join(dir, '.claude/hooks')));
        });
    }
});
