import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { has, isFile, snapshot } from '../helpers/fs.ts';
import { inst, project } from '../helpers/run.ts';

const RULES = '.claude/rules/shield.md';
const MANIFEST = '.agents/shield.manifest';
const HEAD = 'User text before.\n\n';
const TAIL = '\nUser text after.\n';
const NOTE =
    'shield writes nothing to AGENTS.md, CLAUDE.md or .gitignore, so keep its files out of git yourself, for example in .git/info/exclude';

/** A normal install whose AGENTS.md, CLAUDE.md and .gitignore have the user's text around shield's sections. */
function normalInstall(name: string, gitignoreHead = HEAD): string {
    const P = project(name);
    const run = inst('--project', P, '--roles', 'engineering');
    assert.equal(run.status, 0, run.out);
    for (const file of ['AGENTS.md', 'CLAUDE.md', '.gitignore']) {
        const head = file === '.gitignore' ? gitignoreHead : HEAD;
        const path = join(P, file);
        writeFileSync(path, head + readFileSync(path, 'utf8') + TAIL);
    }
    return P;
}

const text = (P: string, file: string) => readFileSync(join(P, file), 'utf8');
const manifest = (P: string) => text(P, MANIFEST);

describe('Updating to and from a local install', () => {
    describe('--update --local on a normal install', () => {
        const P = normalInstall('local-switch-on');
        const run = inst('--project', P, '--update', '--local');

        it('succeeds and prints the note', () => {
            assert.equal(run.status, 0, run.out);
            assert.ok(run.stdout.includes(NOTE));
        });

        it("removes shield's sections from AGENTS.md and CLAUDE.md, keeping the user's text", () => {
            for (const file of ['AGENTS.md', 'CLAUDE.md']) {
                assert.equal(text(P, file), `User text before.\n${TAIL}`, file);
            }
        });

        it("keeps .gitignore's section, saying nothing else ignores .shield/ and how to stop it", () => {
            assert.ok(text(P, '.gitignore').includes('# shield:start'));
            assert.match(
                run.stdout,
                /^ {2}kept +\.gitignore .*nothing else in it ignores \.shield\/.*add your own \.shield\/ line, or delete the section if \.shield\/ is ignored elsewhere/m,
            );
        });

        it('writes the rules file and records local mode', () => {
            assert.ok(isFile(join(P, RULES)));
            assert.ok(has(manifest(P), `  ${RULES}`));
            assert.ok(has(manifest(P), /^# local: yes$/));
        });

        it('plain updates stay local, and the second changes nothing', () => {
            const before = ['AGENTS.md', 'CLAUDE.md', '.gitignore'].map((f) =>
                text(P, f),
            );
            const first = inst('--project', P, '--update');
            assert.equal(first.status, 0, first.out);
            assert.ok(!first.stdout.includes(NOTE));
            assert.deepEqual(
                ['AGENTS.md', 'CLAUDE.md', '.gitignore'].map((f) => text(P, f)),
                before,
            );
            assert.ok(has(manifest(P), /^# local: yes$/));
            const second = inst('--project', P, '--update');
            assert.equal(second.status, 0, second.out);
            assert.ok(second.stdout.includes('Already up to date.'));
        });

        it('--update --no-local adds the sections back, removes the rules file and the local line', () => {
            const back = inst('--project', P, '--update', '--no-local');
            assert.equal(back.status, 0, back.out);
            assert.ok(text(P, 'AGENTS.md').includes('<!-- shield:start'));
            assert.ok(text(P, 'CLAUDE.md').includes('@AGENTS.md'));
            assert.ok(!isFile(join(P, RULES)));
            assert.ok(!manifest(P).includes('# local:'));
            assert.ok(!back.stdout.includes(NOTE));
        });
    });

    describe('--update --local when .gitignore ignores .shield itself', () => {
        const P = normalInstall('local-own-ignore', '.shield/\n\n');
        const run = inst('--project', P, '--update', '--local');

        it("removes .gitignore's section", () => {
            assert.equal(run.status, 0, run.out);
            assert.equal(text(P, '.gitignore'), `.shield/\n${TAIL}`);
        });
    });

    describe('--update --local where the files held only the sections', () => {
        const P = project('local-only-sections');
        assert.equal(inst('--project', P, '--roles', 'engineering').status, 0);
        const run = inst('--project', P, '--update', '--local');

        it('deletes them, as uninstall does, and never touches .gitignore', () => {
            assert.equal(run.status, 0, run.out);
            assert.ok(!isFile(join(P, 'AGENTS.md')));
            assert.ok(!isFile(join(P, 'CLAUDE.md')));
            assert.ok(text(P, '.gitignore').includes('# shield:start'));
        });
    });

    describe('--update --no-local with an edited rules file', () => {
        const P = project('local-edited-rules');
        assert.equal(
            inst('--project', P, '--roles', 'engineering', '--local').status,
            0,
        );
        writeFileSync(join(P, RULES), 'My own guidance.\n');
        const run = inst('--project', P, '--update', '--no-local');

        it('keeps it with a notice', () => {
            assert.equal(run.status, 0, run.out);
            assert.equal(text(P, RULES), 'My own guidance.\n');
            assert.match(
                run.stdout,
                /^ {2}kept +\.claude\/rules\/shield\.md /m,
            );
            assert.ok(!manifest(P).includes('# local:'));
        });
    });

    describe('refusals', () => {
        const P = normalInstall('local-refusals');
        const before = snapshot(P);
        for (const args of [
            ['--update', '--local', '--no-local'],
            ['--uninstall', '--local'],
            ['--uninstall', '--no-local'],
            ['--local', '--uninstall'],
        ]) {
            it(`refuses ${args.join(' ')} and changes nothing`, () => {
                const run = inst('--project', P, ...args);
                assert.notEqual(run.status, 0);
                assert.match(run.stderr, /^error: /m);
                assert.equal(snapshot(P), before);
            });
        }
    });

    describe('--update --local --dry-run', () => {
        const P = normalInstall('local-dry-run-update');
        const before = snapshot(P);
        const run = inst('--project', P, '--update', '--local', '--dry-run');

        it('changes no file', () => {
            assert.equal(run.status, 0, run.out);
            assert.equal(snapshot(P), before);
        });
    });
});
