import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';
import { existingProject } from '../helpers/existing.ts';
import { append, grep, isDir, isFile, sameFile } from '../helpers/fs.ts';
import { inst, project } from '../helpers/run.ts';

const succeeds = (dir: string) =>
    assert.equal(inst('--project', dir, '--uninstall').status, 0);

describe('Uninstall from an existing project', () => {
    const { dir: E, original } = existingProject('existing');
    const at = (file: string) => join(E, file);
    before(() => {
        assert.equal(inst('--project', E, '--roles', 'all').status, 0);
    });
    it('uninstall succeeds', () => succeeds(E));
    it('restores AGENTS.md exactly', () =>
        assert.ok(sameFile(at('AGENTS.md'), original('AGENTS.md'))));
    it('restores CLAUDE.md exactly', () =>
        assert.ok(sameFile(at('CLAUDE.md'), original('CLAUDE.md'))));
    it('restores .gitignore exactly', () =>
        assert.ok(sameFile(at('.gitignore'), original('.gitignore'))));
    it('keeps .memory/', () => assert.ok(isFile(at('.memory/project.md'))));
    it('keeps memory files shield created', () =>
        assert.ok(isFile(at('.memory/commands.md'))));
    it('keeps .skills/local.md', () =>
        assert.ok(isFile(at('.skills/local.md'))));
    it('removes shield agents', () =>
        assert.ok(!existsSync(at('.claude/agents/shield-architect.md'))));
    it('removes shield skills', () =>
        assert.ok(!existsSync(at('.claude/skills/shield'))));
    it('keeps other Claude agents', () =>
        assert.ok(isFile(at('.claude/agents/other.md'))));
    it('keeps other Claude skills', () =>
        assert.ok(isFile(at('.claude/skills/other/SKILL.md'))));
    it('removes the empty .agents/ folder', () =>
        assert.ok(!existsSync(at('.agents'))));
    it('can install again after uninstalling', () =>
        assert.equal(inst('--project', E, '--roles', 'all').status, 0));
});

describe('Uninstall from a fresh project', () => {
    const F = project('fresh-uninstall');
    const at = (file: string) => join(F, file);
    it('uninstall succeeds', () => {
        inst('--project', F, '--roles', 'all');
        succeeds(F);
    });
    it('removes the AGENTS.md shield created', () =>
        assert.ok(!existsSync(at('AGENTS.md'))));
    it('removes the CLAUDE.md shield created', () =>
        assert.ok(!existsSync(at('CLAUDE.md'))));
    it('removes the .gitignore shield created', () =>
        assert.ok(!existsSync(at('.gitignore'))));
    it('removes the empty .claude/ folder', () =>
        assert.ok(!existsSync(at('.claude'))));
    it('keeps .memory/', () => assert.ok(isDir(at('.memory'))));
});

describe('Uninstall keeps run history ignored', () => {
    const H = project('history');
    const plan = join(H, '.shield/runs/2026-11-16-example/plan.md');
    it('uninstall succeeds', () => {
        inst('--project', H, '--roles', 'all');
        mkdirSync(join(plan, '..'), { recursive: true });
        writeFileSync(plan, 'plan\n');
        succeeds(H);
    });
    it('keeps .shield/ run history', () => assert.ok(isFile(plan)));
    it('keeps .shield/ in .gitignore', () =>
        assert.ok(grep(join(H, '.gitignore'), /^.shield\/$/)));
});

describe('Uninstall keeps edited files', () => {
    const K = project('kept');
    const developer = join(K, '.claude/agents/shield-developer.md');
    it('uninstall succeeds', () => {
        inst('--project', K, '--roles', 'all');
        append(developer, '\nMy tweak.\n');
        succeeds(K);
    });
    it('keeps an edited file', () => assert.ok(isFile(developer)));
    it('removes unedited files', () =>
        assert.ok(!existsSync(join(K, '.claude/agents/shield-tester.md'))));
});

describe('Uninstall and the report hook', () => {
    const hook = '.claude/hooks/shield-save-report.mjs';
    const install = (dir: string) =>
        assert.equal(inst('--project', dir, '--roles', 'all').status, 0);

    it('removes the script and the emptied hooks folder', () => {
        const dir = project('hook-removed');
        install(dir);
        assert.ok(isFile(join(dir, hook)));
        mkdirSync(join(dir, '.claude/agents'), { recursive: true });
        writeFileSync(join(dir, '.claude/agents/other.md'), 'other\n');
        succeeds(dir);
        assert.ok(!existsSync(join(dir, '.claude/hooks')));
    });
    it("keeps a user's own hook, and so the folder", () => {
        const dir = project('hook-kept');
        const own = join(dir, '.claude/hooks/mine.mjs');
        mkdirSync(join(own, '..'), { recursive: true });
        writeFileSync(own, 'mine\n');
        install(dir);
        succeeds(dir);
        assert.ok(!existsSync(join(dir, hook)));
        assert.ok(isFile(own));
    });
});
