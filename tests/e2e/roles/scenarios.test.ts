import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture } from '../helpers/docs.ts';
import { read } from '../helpers/fs.ts';

const models = (roles: string) =>
    read(join(fixture(roles, 'claude'), '.agents/models.md'));
const scenarioRows = (text: string) =>
    text
        .split('\n')
        .filter((l) => /^\| `[a-z-]+` \| [A-Z][a-z ]+ \| `/.test(l));

describe('Model scenarios', () => {
    it('every role gets the four scenarios and the roles each changes', () => {
        const text = models('all');
        assert.ok(text.includes('## Scenarios'));
        for (const id of ['copy', 'standard', 'cross-cutting', 'high-risk'])
            assert.ok(text.includes(`| \`${id}\` | `), id);
        assert.deepEqual(
            scenarioRows(text).map((l) => l.split(' | ').slice(0, 2).join()),
            [
                '| `copy`,Developer',
                '| `cross-cutting`,Developer',
                '| `high-risk`,Developer',
                '| `high-risk`,Reviewer',
                '| `high-risk`,Tester',
            ],
        );
    });

    it('only installed roles get scenario rows', () => {
        const text = models('architect,reviewer');
        assert.deepEqual(
            scenarioRows(text).map((l) => l.split(' | ')[1]),
            ['Reviewer'],
        );
        assert.ok(!text.includes('Developer'));
    });

    it('a plan with no role a scenario changes says so', () => {
        assert.ok(
            models('architect').includes(
                'No scenario changes an installed role.',
            ),
        );
    });

    it('without a planning role there are no scenarios', () => {
        for (const roles of ['reviewer,tester', 'venture']) {
            const text = models(roles);
            assert.ok(!text.includes('Scenario'), roles);
            assert.ok(
                !read(
                    join(fixture(roles, 'claude'), '.agents/dispatcher.md'),
                ).includes('Scenario: '),
                roles,
            );
        }
    });

    it('the Dispatcher records the scenario and the Architect names one', () => {
        const dir = fixture('all', 'claude');
        assert.ok(
            read(join(dir, '.agents/dispatcher.md')).includes(
                '`Scenario: <name>`',
            ),
        );
        assert.match(
            read(join(dir, '.claude/agents/shield-architect.md')),
            /^## Scenario +one scenario from/m,
        );
    });
});

describe('Developer escalation', () => {
    const at = (roles: string, file: string) =>
        read(join(fixture(roles, 'claude'), file));

    it('a Developer with a planning role can escalate, once, with the user deciding', () => {
        const developer = at('all', '.claude/agents/shield-developer.md');
        assert.ok(developer.includes('## Level and escalation'));
        assert.match(developer, /^## Escalation +ESCALATE only/m);
        const dispatcher = at('all', '.agents/dispatcher.md');
        assert.ok(dispatcher.includes('`ESCALATE`: save the report as'));
        assert.ok(dispatcher.includes('If the run has escalated before'));
        assert.ok(
            at('all', '.agents/handoffs.md').includes(
                '| `ESCALATE` | The work needs a heavier scenario |',
            ),
        );
        assert.match(
            at('all', '.agents/models.md'),
            /^\| `copy` \| .* \| junior \|$/m,
        );
    });

    it('without a planning role the Developer never escalates', () => {
        const developer = at(
            'developer,reviewer',
            '.claude/agents/shield-developer.md',
        );
        assert.ok(!developer.includes('ESCALATE'));
        assert.ok(
            developer.includes(
                'Return one of `DONE`, `DONE_WITH_CONCERNS`, `NEEDS_CONTEXT` or `BLOCKED`',
            ),
        );
        assert.ok(
            !at('developer,reviewer', '.agents/handoffs.md').includes(
                'ESCALATE',
            ),
        );
    });

    it('without a Developer there is no level or escalation', () => {
        const models = at('architect,reviewer', '.agents/models.md');
        assert.ok(!models.includes('Developer level'));
        assert.ok(!models.includes('escalate'));
        assert.ok(
            !at('architect,reviewer', '.agents/dispatcher.md').includes(
                'ESCALATE',
            ),
        );
    });

    it('new projects get a High-risk areas section for the Architect to use', () => {
        assert.ok(
            at('all', '.memory/project.md').includes('## High-risk areas'),
        );
        assert.ok(
            at('all', '.claude/agents/shield-architect.md').includes(
                '(high-risk area: <area>)',
            ),
        );
    });
});
