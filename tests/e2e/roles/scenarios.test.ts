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
