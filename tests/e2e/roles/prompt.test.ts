import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { ROLES } from '../helpers/catalogue.ts';
import { installedIn } from '../helpers/docs.ts';
import { count, has, isFile, lines } from '../helpers/fs.ts';
import { inst, instInteractive, project } from '../helpers/run.ts';

describe('Role prompt', () => {
    const engineering = project('prompt-engineering');
    let out: string;
    it('the prompt install succeeds', () => {
        out = instInteractive('engineering\n', '--project', engineering).out;
        assert.ok(isFile(join(engineering, '.agents/shield.manifest')));
    });
    it('the prompt lists every catalogue role', () =>
        assert.ok(ROLES.every((r) => has(out, new RegExp(`^  ${r} `)))));
    it('the prompt groups roles', () =>
        assert.ok(has(out, /^Engineering$/) && has(out, /^Product$/)));
    it('the prompt marks no role required', () =>
        assert.ok(!has(out, /required/i)));
    it('marks the Social Editor as needing the Social Writer', () =>
        assert.ok(
            lines(out).some(
                (l) =>
                    l.startsWith('  social-editor ') &&
                    l.includes('(needs social-writer)'),
            ),
        ));
    it('answering engineering installs the engineering roles', () =>
        assert.ok(
            installedIn(
                engineering,
                'architect',
                'developer',
                'reviewer',
                'tester',
            ),
        ));

    const retry = project('prompt-retry');
    it('retries until the answer is valid', () => {
        out = instInteractive(
            'bogus\nsocial-editor\nall\n',
            '--project',
            retry,
        ).out;
        assert.ok(installedIn(retry, ...ROLES));
    });
    it('asks three times', () =>
        assert.equal(out.split('Roles:').length - 1, 3));
    it('explains each bad answer', () =>
        assert.equal(count(out, 'Try again'), 2));
    it('names the unknown role', () =>
        assert.ok(has(out, 'Not a role: bogus')));
    it('names the missing requirement', () =>
        assert.ok(has(out, 'social-editor needs social-writer')));

    const eof = project('prompt-eof');
    it('end of input without an answer fails', () =>
        assert.notEqual(instInteractive('', '--project', eof).status, 0));
    it('end of input creates nothing', () =>
        assert.deepEqual(readdirSync(eof), []));
    it('update never prompts', () => {
        const update = project('prompt-update');
        inst('--project', update, '--roles', 'engineering');
        assert.equal(
            instInteractive('', '--project', update, '--update').status,
            0,
        );
    });
});
