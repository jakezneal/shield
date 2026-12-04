import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { ROLES } from '../helpers/catalogue.ts';
import { installedIn } from '../helpers/docs.ts';
import { count, has, isFile, lines } from '../helpers/fs.ts';
import { inst, instInteractive, project } from '../helpers/run.ts';

describe('Role prompt', () => {
    const delivery = project('prompt-delivery');
    let out: string;
    it('the prompt install succeeds', () => {
        out = instInteractive('delivery\n', '--project', delivery).out;
        assert.ok(isFile(join(delivery, '.agents/shield.manifest')));
    });
    it('the prompt lists every catalogue role', () =>
        assert.ok(ROLES.every((r) => has(out, new RegExp(`^  ${r} `)))));
    it('the prompt groups roles', () =>
        assert.ok(has(out, /^Delivery$/) && has(out, /^Product$/)));
    it('the prompt marks no role required', () =>
        assert.ok(!has(out, /required/i)));
    it('the prompt marks the Designer as needing the Architect', () =>
        assert.ok(
            lines(out).some(
                (l) =>
                    l.startsWith('  designer ') &&
                    l.includes('(needs architect)'),
            ),
        ));
    it('answering delivery installs the delivery roles', () =>
        assert.ok(
            installedIn(
                delivery,
                'architect',
                'designer',
                'developer',
                'reviewer',
                'tester',
            ),
        ));

    const retry = project('prompt-retry');
    it('retries until the answer is valid', () => {
        out = instInteractive('bogus\ndesigner\nall\n', '--project', retry).out;
        assert.ok(installedIn(retry, ...ROLES));
    });
    it('asks three times', () =>
        assert.equal(out.split('Roles:').length - 1, 3));
    it('explains each bad answer', () =>
        assert.equal(count(out, 'Try again'), 2));
    it('names the unknown role', () =>
        assert.ok(has(out, 'Not a role: bogus')));
    it('names the missing requirement', () =>
        assert.ok(has(out, 'designer needs architect')));

    const eof = project('prompt-eof');
    it('end of input without an answer fails', () =>
        assert.notEqual(instInteractive('', '--project', eof).status, 0));
    it('end of input creates nothing', () =>
        assert.deepEqual(readdirSync(eof), []));
    it('update never prompts', () => {
        const update = project('prompt-update');
        inst('--project', update, '--roles', 'delivery');
        assert.equal(
            instInteractive('', '--project', update, '--update').status,
            0,
        );
    });
});
