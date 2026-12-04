import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
    chomp,
    files,
    grep,
    manifestMatches,
    read,
    sameSnapshot,
    snapshot,
} from '../helpers/fs.ts';
import { inst, project } from '../helpers/run.ts';

describe('Clashing files', () => {
    const C = project('clash');
    const agent = join(C, '.claude/agents/shield-architect.md');
    let before: string;
    it("install refuses to overwrite a file it didn't install", () => {
        mkdirSync(join(C, '.claude/agents'), { recursive: true });
        writeFileSync(agent, 'not shield\n');
        before = snapshot(C);
        assert.notEqual(inst('--project', C, '--roles', 'all').status, 0);
    });
    it('refused install changes nothing', () =>
        assert.ok(sameSnapshot(before, C)));
    it('install with --force succeeds', () =>
        assert.equal(
            inst('--project', C, '--roles', 'all', '--force').status,
            0,
        ));
    it('--force replaces the clashing file', () =>
        assert.notEqual(chomp(read(agent)), 'not shield'));
    it('--force installs the rendered file the manifest records', () =>
        assert.ok(manifestMatches(C)));
    it('--force backs up the original', () => {
        const backups = join(C, '.shield/backups');
        assert.ok(
            grep(
                files(backups).map((f) => join(backups, f)),
                /^not shield$/,
            ),
        );
    });
});
