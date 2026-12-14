import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { isFile } from '../helpers/fs.ts';
import { inst, project } from '../helpers/run.ts';

const RULES = '.claude/rules/shield.md';
const OWN = {
    'AGENTS.md': '# Project rules\n',
    'CLAUDE.md': '# Claude\n',
    '.gitignore': '.shield\n.claude\n',
};

describe('Uninstalling a local install', () => {
    const P = project('local-uninstall');
    for (const [file, body] of Object.entries(OWN))
        writeFileSync(join(P, file), body);
    const installed = inst('--project', P, '--roles', 'engineering', '--local');

    it('installs', () => assert.equal(installed.status, 0, installed.out));

    it('removes the rules file and the manifest, and leaves the shared files alone', () => {
        const run = inst('--project', P, '--uninstall');
        assert.equal(run.status, 0, run.out);
        assert.ok(!existsSync(join(P, RULES)));
        assert.ok(!existsSync(join(P, '.claude/rules')));
        assert.ok(!isFile(join(P, '.agents/shield.manifest')));
        for (const [file, body] of Object.entries(OWN))
            assert.equal(readFileSync(join(P, file), 'utf8'), body, file);
    });
});

describe('Uninstalling a local install that has run history', () => {
    const P = project('local-uninstall-history');
    writeFileSync(join(P, '.gitignore'), '.shield/\n');
    assert.equal(
        inst('--project', P, '--roles', 'engineering', '--local').status,
        0,
    );
    mkdirSync(join(P, '.shield/runs'), { recursive: true });

    it('says nothing about .gitignore, which has no shield section', () => {
        const run = inst('--project', P, '--uninstall');
        assert.equal(run.status, 0, run.out);
        assert.doesNotMatch(run.stdout, /\.gitignore/);
        assert.equal(readFileSync(join(P, '.gitignore'), 'utf8'), '.shield/\n');
    });
});

describe('Uninstalling a local install with an edited rules file', () => {
    const P = project('local-uninstall-edited');
    assert.equal(
        inst('--project', P, '--roles', 'engineering', '--local').status,
        0,
    );
    writeFileSync(join(P, RULES), 'Mine.\n');

    it('keeps the edited rules file', () => {
        const run = inst('--project', P, '--uninstall');
        assert.equal(run.status, 0, run.out);
        assert.equal(readFileSync(join(P, RULES), 'utf8'), 'Mine.\n');
    });
});
