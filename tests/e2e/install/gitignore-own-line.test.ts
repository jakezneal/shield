import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { inst, project } from '../helpers/run.ts';

const gitignore = (P: string) => readFileSync(join(P, '.gitignore'), 'utf8');

function installOver(name: string, body: string): string {
    const P = project(name);
    writeFileSync(join(P, '.gitignore'), body);
    const run = inst('--project', P, '--roles', 'engineering');
    assert.equal(run.status, 0, run.out);
    return P;
}

describe('A .gitignore that already ignores .shield', () => {
    for (const [name, body] of [
        ['own-slash', 'node_modules\n.shield/\n'],
        ['own-root', '/.shield\n'],
        ['own-trailing', 'dist\n/.shield/ \t\r\n'],
        ['own-bare', '.shield'],
    ] as const) {
        it(`gets no section when it holds ${JSON.stringify(body)}`, () => {
            const P = installOver(`gitignore-${name}`, body);
            assert.equal(gitignore(P), body);
        });
    }

    for (const [name, body] of [
        ['old', '.shield-old\n'],
        ['comment', '# .shield/\n'],
        ['indented', ' .shield\n'],
    ] as const) {
        it(`still gets a section when it holds ${JSON.stringify(body)}`, () => {
            const P = installOver(`gitignore-${name}`, body);
            assert.ok(gitignore(P).includes('# shield:start'));
        });
    }

    it('keeps an existing section on update, even with its own line', () => {
        const P = installOver('gitignore-both', 'dist\n');
        const withOwn = `.shield/\n${gitignore(P)}`;
        writeFileSync(join(P, '.gitignore'), withOwn);
        const run = inst('--project', P, '--update');
        assert.equal(run.status, 0, run.out);
        assert.equal(gitignore(P), withOwn);
    });

    it("doesn't bring the section back once it is deleted and the file ignores .shield", () => {
        const P = installOver('gitignore-deleted', 'dist\n');
        writeFileSync(join(P, '.gitignore'), 'dist\n.shield\n');
        const run = inst('--project', P, '--update');
        assert.equal(run.status, 0, run.out);
        assert.equal(gitignore(P), 'dist\n.shield\n');
        assert.ok(run.stdout.includes('Already up to date.'));
    });
});
