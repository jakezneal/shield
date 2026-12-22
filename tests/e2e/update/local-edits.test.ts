import assert from 'node:assert/strict';
import { cpSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { describe, it } from 'node:test';
import {
    append,
    files,
    grep,
    isFile,
    sameFile,
    sameSnapshot,
    snapshot,
} from '../helpers/fs.ts';
import { agentSource } from '../helpers/catalogue.ts';
import { fakeSource, inst, instFrom, project, work } from '../helpers/run.ts';

describe('Updating with local edits', () => {
    const S = () => join(work(), 'source-v2');
    const REF = project('update-reference');
    const U = project('update');
    const developer = '.claude/agents/shield-developer.md';
    const reviewer = '.claude/agents/shield-reviewer.md';
    const tester = '.claude/agents/shield-tester.md';
    const edited = (name: string) => join(work(), `${name}.edited`);
    const inU = (file: string) => join(U, file);
    const matchesReference = (file: string) =>
        sameFile(inU(file), join(REF, file));
    let before: string;

    it('update to 0.2.0 succeeds', () => {
        fakeSource(S());
        writeFileSync(join(S(), 'VERSION'), '0.2.0\n');
        append(join(S(), agentSource('developer')), '\nChanged in 0.2.0.\n');
        append(join(S(), agentSource('tester')), '\nChanged in 0.2.0.\n');
        rmSync(join(S(), '.agents/templates/queue.md'));
        writeFileSync(join(S(), '.agents/new-doc.md'), '# New doc\n');
        instFrom(S(), '--project', REF, '--roles', 'all', '--tickets', 'local');
        inst('--project', U, '--roles', 'all', '--tickets', 'local');
        assert.ok(isFile(inU('.agents/templates/queue.md')));
        append(inU(developer), '\nMy tweak.\n');
        append(inU(reviewer), '\nMy tweak.\n');
        cpSync(inU(developer), edited('developer'));
        cpSync(inU(reviewer), edited('reviewer'));
        assert.equal(instFrom(S(), '--project', U, '--update').status, 0);
    });
    it('keeps a file you edited', () =>
        assert.ok(sameFile(inU(developer), edited('developer'))));
    it('writes the new version beside it', () =>
        assert.ok(
            sameFile(inU(`${developer}.shield-new`), join(REF, developer)),
        ));
    it("updates a file you didn't edit", () =>
        assert.ok(matchesReference(tester)));
    it('the update carries the new text', () =>
        assert.ok(grep(inU(tester), /Changed in 0.2.0/)));
    it("leaves an edited file alone when shield didn't change it", () =>
        assert.ok(sameFile(inU(reviewer), edited('reviewer'))));
    it("writes no .shield-new when shield didn't change the file", () =>
        assert.ok(!existsSync(inU(`${reviewer}.shield-new`))));
    it('removes a file shield no longer ships', () =>
        assert.ok(!existsSync(inU('.agents/templates/queue.md'))));
    it('adds a new file', () => assert.ok(isFile(inU('.agents/new-doc.md'))));
    it('records the new version', () =>
        assert.ok(grep(inU('.agents/shield.manifest'), /^# shield 0.2.0$/)));
    it('repeating the update changes nothing', () => {
        before = snapshot(U);
        instFrom(S(), '--project', U, '--update');
        assert.ok(sameSnapshot(before, U));
    });
    it('update with --force succeeds', () =>
        assert.equal(
            instFrom(S(), '--project', U, '--update', '--force').status,
            0,
        ));
    it('--force replaces an edited file', () =>
        assert.ok(matchesReference(developer)));
    it("--force restores an edited file shield didn't change", () =>
        assert.ok(matchesReference(reviewer)));
    it('--force backs up your edits', () =>
        assert.ok(
            files(inU('.shield/backups')).some(
                (f) => basename(f) === 'shield-developer.md',
            ),
        ));
});
