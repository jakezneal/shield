import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { inst, project } from '../helpers/run.ts';

const OLD = {
    'AGENTS.md':
        "<!-- shield:start: managed by shield's install.sh. Edits between these markers are replaced on update. -->",
    'CLAUDE.md':
        "<!-- shield:start: managed by shield's install.sh. Imports AGENTS.md so Claude Code reads it. -->",
    '.gitignore': "# shield:start (managed by shield's install.sh)",
};
const NEW = {
    'AGENTS.md':
        "<!-- shield:start: managed by shield's installer. Edits between these markers are replaced on update. -->",
    'CLAUDE.md':
        "<!-- shield:start: managed by shield's installer. Imports AGENTS.md so Claude Code reads it. -->",
    '.gitignore': "# shield:start (managed by shield's installer)",
};

describe('Updating marker lines', () => {
    const P = project('marker-lines');
    const at = (file: string) => join(P, file);
    const text = (file: string) => readFileSync(at(file), 'utf8');
    const outside = new Map<string, { head: string; tail: string }>();

    it('install succeeds', () =>
        assert.equal(inst('--project', P, '--roles', 'engineering').status, 0));

    it('a project with the 0.27.0 marker lines is set up', () => {
        for (const file of ['AGENTS.md', 'CLAUDE.md', '.gitignore'] as const) {
            const head = 'User text before.\n';
            const tail = '\nUser text after.\n';
            const body = text(file);
            assert.ok(body.includes(NEW[file]), `${file} has the new line`);
            const old = body.replace(NEW[file], OLD[file]);
            writeFileSync(at(file), head + old + tail);
            outside.set(file, { head, tail });
        }
    });

    it('update replaces the lines and reports the three files', () => {
        const run = inst('--project', P, '--update');
        assert.equal(run.status, 0);
        for (const file of ['AGENTS.md', 'CLAUDE.md', '.gitignore'] as const) {
            assert.match(
                run.stdout,
                new RegExp(
                    `^\\s*updated\\s+${file.replaceAll('.', '\\.')}$`,
                    'm',
                ),
            );
            const body = text(file);
            const { head, tail } = outside.get(file) ?? { head: '', tail: '' };
            assert.ok(body.startsWith(head + NEW[file] + '\n'));
            assert.ok(body.endsWith(tail));
            assert.ok(!body.includes('install.sh'));
        }
    });

    it('a second update changes nothing', () => {
        const run = inst('--project', P, '--update');
        assert.equal(run.status, 0);
        assert.ok(run.stdout.includes('Already up to date.'));
    });
});
