import assert from 'node:assert/strict';
import { readdirSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture } from '../helpers/docs.ts';
import {
    chomp,
    count,
    dropLines,
    grep,
    isLink,
    read,
    sameFile,
} from '../helpers/fs.ts';
import {
    fakeSource,
    inst,
    instFrom,
    project,
    ROOT,
    work,
} from '../helpers/run.ts';

describe('Marker and symlink edge cases', () => {
    const L = project('symlink');
    it('install succeeds with CLAUDE.md symlinked to AGENTS.md', () => {
        writeFileSync(join(L, 'AGENTS.md'), '# Rules\n');
        symlinkSync('AGENTS.md', join(L, 'CLAUDE.md'));
        assert.equal(inst('--project', L, '--roles', 'all').status, 0);
    });
    it('leaves the CLAUDE.md symlink in place', () =>
        assert.ok(isLink(join(L, 'CLAUDE.md'))));
    it('AGENTS.md gets one shield section', () =>
        assert.equal(
            count(read(join(L, 'AGENTS.md')), /^<!-- shield:start/),
            1,
        ));
    it("AGENTS.md doesn't import itself", () =>
        assert.ok(!grep(join(L, 'AGENTS.md'), /^@AGENTS.md$/)));

    it('leaves a CLAUDE.md that already imports AGENTS.md unchanged', () => {
        const I = project('imports');
        writeFileSync(join(I, 'CLAUDE.md'), '@AGENTS.md\n');
        inst('--project', I, '--roles', 'all');
        assert.equal(chomp(read(join(I, 'CLAUDE.md'))), '@AGENTS.md');
    });

    const B = project('broken-marker');
    const broken = () => join(work(), 'broken-agents');
    it('update succeeds with a missing end marker', () => {
        inst('--project', B, '--roles', 'all');
        dropLines(join(B, 'AGENTS.md'), /^<!-- shield:end/, broken());
        writeFileSync(join(B, 'AGENTS.md'), read(broken()));
        assert.equal(inst('--project', B, '--update').status, 0);
    });
    it('leaves a file with a missing end marker untouched', () =>
        assert.ok(sameFile(join(B, 'AGENTS.md'), broken())));

    it("refuses to install into shield's own folder", () =>
        assert.notEqual(inst('--project', ROOT).status, 0));
    it('refuses a missing target', () =>
        assert.notEqual(
            inst('--project', join(work(), 'does-not-exist')).status,
            0,
        ));
    it('refuses --update and --uninstall together', () =>
        assert.notEqual(
            inst('--project', fixture('all'), '--update', '--uninstall').status,
            0,
        ));

    it("asks for pnpm install when shield's packages are missing, writing nothing", () => {
        const source = fakeSource(join(work(), 'no-packages-source'));
        unlinkSync(join(source, 'node_modules'));
        const target = project('no-packages');
        const result = instFrom(source, '--project', target);
        assert.equal(result.status, 1);
        assert.equal(
            result.stderr,
            `error: run pnpm install in ${source} first\n`,
        );
        assert.deepEqual(readdirSync(target), []);
    });
});
