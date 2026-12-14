import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { has, isFile, lines, snapshot } from '../helpers/fs.ts';
import { inst, project } from '../helpers/run.ts';

const RULES = '.claude/rules/shield.md';
const MANIFEST = '.agents/shield.manifest';
const OWN = {
    'AGENTS.md': '# Project rules\n\nUse tabs.\n',
    'CLAUDE.md': '# Claude\n\nBe brief.\n',
    'CLAUDE.local.md': '# Mine\n\nMy own copy of the shield section.\n',
    '.gitignore':
        '.agents\n.claude\n.memory\n.shield\n.skills\n.tickets\n.mcp.json\nCLAUDE.local.md\n',
};
const NOTE =
    'shield writes nothing to AGENTS.md, CLAUDE.md or .gitignore, so keep its files out of git yourself, for example in .git/info/exclude';

function templateBody(): string {
    const text = readFileSync(
        join(import.meta.dirname, '../../../templates/AGENTS.block.md'),
        'utf8',
    );
    return lines(text)
        .filter(
            (l) =>
                !l.startsWith('<!-- shield:start') &&
                !l.startsWith('<!-- shield:end'),
        )
        .map((l) => `${l}\n`)
        .join('');
}

describe('A local install', () => {
    describe("into a project that ignores shield's files itself", () => {
        const P = project('local-own-files');
        for (const [file, text] of Object.entries(OWN))
            writeFileSync(join(P, file), text);
        const run = inst('--project', P, '--roles', 'engineering', '--local');

        it('succeeds', () => assert.equal(run.status, 0, run.out));

        it('leaves AGENTS.md, CLAUDE.md, CLAUDE.local.md and .gitignore byte for byte', () => {
            for (const [file, text] of Object.entries(OWN))
                assert.equal(readFileSync(join(P, file), 'utf8'), text, file);
        });

        it("writes shield's guidance for Claude Code to the rules file, listed with its checksum", () => {
            assert.equal(readFileSync(join(P, RULES), 'utf8'), templateBody());
            assert.ok(
                has(readFileSync(join(P, MANIFEST), 'utf8'), `  ${RULES}`),
            );
        });

        it('records local mode straight after the roles', () => {
            const header = lines(readFileSync(join(P, MANIFEST), 'utf8'));
            const roles = header.findIndex((l) => l.startsWith('# roles: '));
            assert.equal(header[roles + 1], '# local: yes');
        });

        it('prints the note once, and the local next step', () => {
            assert.equal(run.stdout.split(NOTE).length - 1, 1);
            assert.ok(
                run.stdout.includes(
                    "  1. Check that git ignores shield's files: git status should list none of them.",
                ),
            );
            assert.ok(!run.stdout.includes('Review the new files'));
        });

        it('a plain update after it changes nothing and prints no note', () => {
            const again = inst('--project', P, '--update');
            assert.equal(again.status, 0, again.out);
            assert.ok(again.stdout.includes('Already up to date.'));
            assert.ok(!again.stdout.includes(NOTE));
        });
    });

    describe('into an empty folder', () => {
        const P = project('local-empty');
        const run = inst('--project', P, '--roles', 'engineering', '--local');

        it('succeeds and creates none of the shared files', () => {
            assert.equal(run.status, 0, run.out);
            for (const file of [
                'AGENTS.md',
                'CLAUDE.md',
                'CLAUDE.local.md',
                '.gitignore',
            ])
                assert.ok(!isFile(join(P, file)), file);
            assert.ok(isFile(join(P, RULES)));
        });
    });

    describe('for Codex and Cursor only', () => {
        const P = project('local-no-claude');
        const run = inst(
            '--project',
            P,
            '--roles',
            'engineering',
            '--tools',
            'codex,cursor',
            '--local',
        );

        it("doesn't write the rules file", () => {
            assert.equal(run.status, 0, run.out);
            assert.ok(!isFile(join(P, RULES)));
            assert.ok(!has(readFileSync(join(P, MANIFEST), 'utf8'), RULES));
        });
    });

    describe('compared with a normal install', () => {
        const P = project('local-normal');
        const run = inst('--project', P, '--roles', 'engineering');

        it('a normal install records no local line and keeps its next steps', () => {
            assert.equal(run.status, 0, run.out);
            assert.ok(
                !readFileSync(join(P, MANIFEST), 'utf8').includes('# local:'),
            );
            assert.ok(!isFile(join(P, RULES)));
            assert.ok(
                run.stdout.includes(
                    'Review the new files (git status) and commit them.',
                ),
            );
            assert.ok(!run.stdout.includes(NOTE));
        });
    });

    describe('with --dry-run', () => {
        const P = project('local-dry-run');
        for (const [file, text] of Object.entries(OWN))
            writeFileSync(join(P, file), text);
        const before = snapshot(P);
        const run = inst(
            '--project',
            P,
            '--roles',
            'engineering',
            '--local',
            '--dry-run',
        );

        it('changes no file', () => {
            assert.equal(run.status, 0, run.out);
            assert.equal(snapshot(P), before);
        });
    });

    it('--help describes --local and --no-local', () => {
        const help = inst('--help');
        assert.equal(help.status, 0);
        assert.match(help.stdout, /^ {2}--local {2,}\S/m);
        assert.match(help.stdout, /^ {2}--no-local {2,}\S/m);
    });

    it('--local and --no-local together are refused', () => {
        const P = project('local-both');
        const run = inst(
            '--project',
            P,
            '--roles',
            'engineering',
            '--local',
            '--no-local',
        );
        assert.notEqual(run.status, 0);
        assert.match(run.stderr, /^error: /m);
        assert.equal(snapshot(P), '');
    });
});
