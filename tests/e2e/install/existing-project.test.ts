import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { existingProject } from '../helpers/existing.ts';
import { count, isFile, read, sameFile, startsWith } from '../helpers/fs.ts';
import { inst } from '../helpers/run.ts';

describe('Existing project', () => {
    const { dir: E, original } = existingProject('existing');
    const at = (file: string) => join(E, file);
    it('install succeeds', () =>
        assert.equal(inst('--project', E, '--roles', 'all').status, 0));
    it('keeps existing AGENTS.md content', () =>
        assert.ok(startsWith(at('AGENTS.md'), original('AGENTS.md'))));
    it('keeps existing CLAUDE.md content', () =>
        assert.ok(startsWith(at('CLAUDE.md'), original('CLAUDE.md'))));
    it('keeps existing .gitignore entries', () =>
        assert.ok(startsWith(at('.gitignore'), original('.gitignore'))));
    it('never overwrites .memory/project.md', () =>
        assert.ok(
            sameFile(at('.memory/project.md'), original('.memory/project.md')),
        ));
    it('creates missing memory files', () =>
        assert.ok(isFile(at('.memory/commands.md'))));
    it('leaves other Claude agents alone', () =>
        assert.ok(isFile(at('.claude/agents/other.md'))));
    it('adds the shield section once', () =>
        assert.equal(count(read(at('AGENTS.md')), /^<!-- shield:start/), 1));
});
