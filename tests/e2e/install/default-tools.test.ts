import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { grep } from '../helpers/fs.ts';
import { instDefault, project } from '../helpers/run.ts';

describe('Default tools', () => {
    const P = project('default-tools');
    const at = (file: string) => join(P, file);
    const manifest = at('.agents/shield.manifest');

    it('a fresh install without --tools succeeds', () =>
        assert.equal(
            instDefault('--project', P, '--roles', 'engineering').status,
            0,
        ));
    it('installs for Claude Code only', () =>
        assert.ok(grep(manifest, /^# tools: claude$/)));
    it('installs Claude Code agents', () =>
        assert.ok(existsSync(at('.claude/agents/shield-architect.md'))));
    it('installs no Codex, Cursor or shared skill files', () => {
        assert.ok(!existsSync(at('.codex')));
        assert.ok(!existsSync(at('.cursor')));
        assert.ok(!existsSync(at('.agents/skills')));
    });
    it('an update without --tools keeps Claude Code only', () => {
        assert.equal(instDefault('--project', P, '--update').status, 0);
        assert.ok(grep(manifest, /^# tools: claude$/));
        assert.ok(!existsSync(at('.codex')));
    });
    it('names the default in its help', () =>
        assert.match(
            instDefault('--help').stdout,
            /Default: claude on install/,
        ));
});
