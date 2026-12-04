import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { ROLES } from '../helpers/catalogue.ts';
import { fixture } from '../helpers/docs.ts';
import {
    append,
    grep,
    has,
    isFile,
    lines,
    manifestMatches,
    read,
    sameFile,
    sameSnapshot,
    sed,
    sha256,
    snapshot,
} from '../helpers/fs.ts';
import { inst, project, work } from '../helpers/run.ts';

const MANIFEST = '.agents/shield.manifest';
const tmp = (name: string) => join(work(), name);

function addOld(dir: string, path: string, text: string): void {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), `${text}\n`);
    append(join(dir, MANIFEST), `${sha256(join(dir, path))}  ${path}\n`);
}

function oldLayout(dir: string): void {
    for (const r of ROLES) addOld(dir, `.agents/${r}.md`, `# Old ${r}`);
    for (const path of [
        '.claude/skills/shield/mechanics.md',
        '.codex/shield-mechanics.md',
        '.cursor/rules/shield-mechanics.mdc',
    ])
        addOld(dir, path, 'old mechanics');
    sed(
        ['1s/.*/# shield 0.5.0/'],
        join(dir, MANIFEST),
        tmp('old-manifest.tmp'),
    );
    cpSync(tmp('old-manifest.tmp'), join(dir, MANIFEST));
}

const otherRoleFilesGone = (dir: string, kept: string) =>
    ROLES.every((r) => r === kept || !existsSync(join(dir, `.agents/${r}.md`)));

describe('Migrating from 0.5.0', () => {
    let out: string;
    let before: string;
    const update = (dir: string) =>
        (out = inst('--project', dir, '--update').out);
    const updateUnchanged = (dir: string) => () => {
        before = snapshot(dir);
        update(dir);
        assert.ok(sameSnapshot(before, dir));
    };
    const saysUpToDate = () => assert.ok(has(out, 'Already up to date'));
    const noticeLine = (first: string, second: string | RegExp) =>
        lines(out).some((l) => l.includes(first) && has(l, second));

    const M = project('migrate');
    const at = (file: string) => join(M, file);
    it('the update from 0.5.0 says what it did', () => {
        inst('--project', M, '--roles', 'all');
        oldLayout(M);
        append(at('.agents/designer.md'), '\nMy designer tweak.\n');
        cpSync(at('.agents/designer.md'), tmp('old-designer.edited'));
        update(M);
        assert.ok(has(out, /Updating shield 0.5.0 to/));
    });
    it('it removes the unedited role files', () =>
        assert.ok(otherRoleFilesGone(M, 'designer')));
    it('it removes the unedited mechanics files', () => {
        const gone = [
            '.claude/skills/shield/mechanics.md',
            '.codex/shield-mechanics.md',
            '.cursor/rules/shield-mechanics.mdc',
            '.cursor/rules',
        ];
        assert.ok(gone.every((f) => !existsSync(at(f))));
    });
    it('it keeps an edited role file', () =>
        assert.ok(
            sameFile(at('.agents/designer.md'), tmp('old-designer.edited')),
        ));
    it('it says shield no longer reads the edited role file', () =>
        assert.ok(noticeLine('designer.md', /shield no longer reads it/i)));
    it('it names the agent file to move the edits to', () =>
        assert.ok(
            noticeLine('designer.md', /.claude\/agents\/shield-designer.md/),
        ));
    it('it drops the edited role file from the manifest', () =>
        assert.ok(!grep(at(MANIFEST), / {2}\.agents\/designer\.md$/)));
    it('the new manifest matches the installed files', () =>
        assert.ok(manifestMatches(M)));
    it('it installs the new agents with the full text', () =>
        assert.ok(
            grep(
                at('.claude/agents/shield-architect.md'),
                /^## 1. Investigate before asking/,
            ),
        ));
    it('repeating the update changes nothing', updateUnchanged(M));
    it('repeating the update says it is up to date', saysUpToDate);

    const E = project('migrate-edited-agent');
    const A = '.claude/agents/shield-architect.md';
    const inE = (file: string) => join(E, file);
    const carried = '.agents/architect.md';
    const listed = / {2}\.agents\/architect\.md$/;
    it('an edited old agent is kept', () => {
        inst('--project', E, '--roles', 'all');
        oldLayout(E);
        writeFileSync(
            inE(A),
            '---\nname: shield-architect\ndescription: Old.\ntools: Read\nmodel: opus\n---\n\nRead `.agents/architect.md` and `.agents/handoffs.md`.\n',
        );
        const hash = sha256(inE(A));
        const rewritten = lines(read(inE(MANIFEST))).map((l) =>
            !l.startsWith('#') && l.trim().split(/[ \t]+/)[1] === A
                ? `${hash}  ${A}`
                : l,
        );
        writeFileSync(inE(MANIFEST), rewritten.map((l) => `${l}\n`).join(''));
        append(inE(A), '\nMy tweak.\n');
        cpSync(inE(A), tmp('old-architect.edited'));
        update(E);
        assert.ok(sameFile(inE(A), tmp('old-architect.edited')));
    });
    it('its .shield-new holds the full new text', () =>
        assert.ok(sameFile(inE(`${A}.shield-new`), join(fixture('all'), A))));
    it('the role file it still reads is kept', () =>
        assert.ok(isFile(inE(carried))));
    it('that role file stays in the manifest', () =>
        assert.ok(grep(inE(MANIFEST), listed)));
    it('the notice says the edited agent still reads it', () =>
        assert.ok(noticeLine('architect.md', 'still reads it')));
    it('the notice names the agent that reads it', () =>
        assert.ok(noticeLine('still reads it', /shield-architect.md/)));
    it('the other unedited role files are removed', () =>
        assert.ok(otherRoleFilesGone(E, 'architect')));
    it('repeating the update changes nothing', updateUnchanged(E));
    it('repeating the update says it is up to date', saysUpToDate);
    const MU = () => tmp('migrate-uninstall');
    it('uninstall succeeds while the old file is carried', () => {
        cpSync(E, MU(), { recursive: true, verbatimSymlinks: true });
        assert.equal(inst('--project', MU(), '--uninstall').status, 0);
    });
    it('uninstall removes the carried role file when unedited', () =>
        assert.ok(!existsSync(join(MU(), carried))));
    it('uninstall keeps the edited agent', () =>
        assert.ok(isFile(join(MU(), A))));
    it('after merging, the next update removes the role file', () => {
        cpSync(inE(`${A}.shield-new`), inE(A));
        rmSync(inE(`${A}.shield-new`), { force: true });
        update(E);
        assert.ok(!existsSync(inE(carried)));
    });
    it('after merging, the manifest drops it', () =>
        assert.ok(!grep(inE(MANIFEST), listed)));
    it('after merging, the manifest checksums match', () =>
        assert.ok(manifestMatches(E)));
    it(
        'after merging, repeating the update changes nothing',
        updateUnchanged(E),
    );
});
