import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { INSTALLED } from '../helpers/catalogue.ts';
import {
    grep,
    has,
    isFile,
    lines,
    manifestMatches,
    read,
    sameFile,
    sameSnapshot,
    sha256,
    snapshot,
} from '../helpers/fs.ts';
import { inst, project, ROOT, VERSION } from '../helpers/run.ts';

const HOOK = '.claude/hooks/shield-save-report.mjs';

const P = project('fresh');
const at = (file: string) => join(P, file);
const manifest = at('.agents/shield.manifest');
let before: string;

describe('Fresh install', () => {
    it('install succeeds', () =>
        assert.equal(inst('--project', P, '--roles', 'all').status, 0));
    for (const f of INSTALLED)
        it(`installs ${f}`, () => assert.ok(isFile(at(f))));
    it('installs the Claude Code report hook, byte for byte', () =>
        assert.ok(sameFile(at(HOOK), join(ROOT, HOOK))));
    it('the manifest lists the report hook with its checksum', () =>
        assert.ok(
            lines(read(manifest)).some((l) => {
                const [hash, file] = l.split(/ +/);
                return file === HOOK && hash === sha256(join(ROOT, HOOK));
            }),
        ));
    it('AGENTS.md has the shield section', () =>
        assert.ok(grep(at('AGENTS.md'), /^<!-- shield:start/)));
    it('CLAUDE.md imports AGENTS.md', () =>
        assert.ok(grep(at('CLAUDE.md'), /^@AGENTS.md$/)));
    it('.gitignore ignores .shield/', () =>
        assert.ok(grep(at('.gitignore'), /^.shield\/$/)));
    it('manifest records the version', () =>
        assert.ok(grep(manifest, new RegExp(`^# shield ${VERSION}$`))));
    it('manifest checksums match the installed files', () =>
        assert.ok(manifestMatches(P)));
    it("doesn't copy the installer", () =>
        assert.ok(!existsSync(at('install.sh'))));
    it("doesn't copy templates or tests", () =>
        assert.ok(!existsSync(at('templates'))));
    it("doesn't copy shield's own AGENTS.md", () =>
        assert.ok(!grep(at('AGENTS.md'), 'Working on shield')));

    it('installs every tool by default', () =>
        assert.ok(grep(manifest, /^# tools: claude codex cursor$/)));
    it('creates the workflow settings with tickets off', () =>
        assert.ok(grep(at('.memory/workflow.md'), /^- Source: none$/)));
    it("doesn't create .tickets/", () =>
        assert.ok(!existsSync(at('.tickets'))));
});

describe('Repeat install and update', () => {
    it('second install without --update is refused', () => {
        before = snapshot(P);
        assert.notEqual(inst('--project', P, '--roles', 'all').status, 0);
    });
    it('refused install changes nothing', () =>
        assert.ok(sameSnapshot(before, P)));
    it('update with nothing new succeeds', () =>
        assert.equal(inst('--project', P, '--update').status, 0));
    it('update with nothing new changes nothing', () =>
        assert.ok(sameSnapshot(before, P)));
    it('update reports already up to date', () =>
        assert.ok(
            has(inst('--project', P, '--update').out, 'Already up to date'),
        ));
});

describe('Dry run', () => {
    const D = project('dry');
    it('dry-run install succeeds', () =>
        assert.equal(
            inst('--project', D, '--roles', 'all', '--dry-run').status,
            0,
        ));
    it('dry-run install creates nothing', () =>
        assert.deepEqual(readdirSync(D), []));
    it('dry-run uninstall succeeds', () =>
        assert.equal(
            inst('--project', P, '--uninstall', '--dry-run').status,
            0,
        ));
    it('dry-run uninstall changes nothing', () =>
        assert.ok(sameSnapshot(before, P)));
});
