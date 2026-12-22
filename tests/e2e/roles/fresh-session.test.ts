import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture } from '../helpers/docs.ts';
import { read } from '../helpers/fs.ts';

const SUGGESTION = 'suggest a fresh session';

describe('Fresh sessions for runs', () => {
    const dispatcher = (roles: string, tickets?: string) =>
        read(join(fixture(roles, undefined, tickets), '.agents/dispatcher.md'));

    it('Intake suggests a fresh session before its first step', () => {
        const intake = dispatcher('engineering').split('### Intake\n')[1] ?? '';
        const suggestion = intake.indexOf(SUGGESTION);
        assert.ok(suggestion >= 0);
        assert.ok(suggestion < intake.indexOf('\n1. '));
    });
    it('the next ticket is offered for a fresh session', () =>
        assert.ok(
            dispatcher('engineering', 'local').includes(
                'offer the next Ready ticket, to run in a fresh session',
            ),
        ));
    it('an install without runs never mentions it', () =>
        assert.ok(!dispatcher('career').includes(SUGGESTION)));
});
