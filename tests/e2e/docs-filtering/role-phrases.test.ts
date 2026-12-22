import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture, refused } from '../helpers/docs.ts';
import { grep, has, sed } from '../helpers/fs.ts';
import { fakeSource, inst, project, ROOT, work } from '../helpers/run.ts';

const CORE_FOUR = 'architect,developer,reviewer,tester';
const X = (file: string) => join(fixture('all'), file);
const Z = (file: string) => join(fixture(CORE_FOUR), file);
const TICKETS = () =>
    join(fixture(CORE_FOUR, undefined, 'local'), '.agents/tickets.md');
const dispatcher = '.agents/dispatcher.md';
const architect = '.claude/agents/shield-architect.md';
const workflow = '.memory/workflow.md';

describe('Docs match installed roles', () => {
    const holds = (
        title: string,
        path: () => string,
        pattern: string | RegExp,
    ) => it(title, () => assert.ok(grep(path(), pattern)));
    const lacks = (
        title: string,
        path: () => string,
        pattern: string | RegExp,
    ) => it(title, () => assert.ok(!grep(path(), pattern)));

    holds(
        'without a Designer, the Dispatcher skips the Design phase',
        () => Z(dispatcher),
        'skip the Design phase',
    );
    holds(
        'without a Designer, the Architect puts design decisions in the plan',
        () => Z(architect),
        'put the design decisions in the plan',
    );
    lacks(
        "with a Designer, the Dispatcher doesn't skip the Design phase",
        () => X(dispatcher),
        'skip the Design phase',
    );
    lacks(
        'with a Designer, the Architect leaves design to it',
        () => X(architect),
        'put the design decisions in the plan',
    );
    holds(
        'with a Designer alone, the Dispatcher dispatches it',
        () => join(fixture('architect,designer,developer'), dispatcher),
        'Dispatch the **Designer**',
    );
    holds(
        'with every design role, the Dispatcher dispatches each discipline the plan needs',
        () => X(dispatcher),
        '**Designer** (UI): save the brief as `design.md`',
    );
    lacks(
        'with every design role, the Dispatcher has no single Designer dispatch',
        () => X(dispatcher),
        'Dispatch the **Designer**',
    );
    lacks(
        'without product roles, workflow.md sets neither',
        () => Z(workflow),
        /Product Owner:|Product Manager:/,
    );
    holds(
        'with product roles, workflow.md sets both',
        () => X(workflow),
        /^- Product Manager: none/,
    );
    lacks(
        'without the Product Owner, workflow.md has no setting for it',
        () => join(fixture(`${CORE_FOUR},product-manager`), workflow),
        'Product Owner:',
    );
    lacks(
        'without the Product Manager, workflow.md has no setting for it',
        () => join(fixture(`${CORE_FOUR},product-owner`), workflow),
        'Product Manager:',
    );
    holds(
        'without product roles, the Architect drafts tickets',
        TICKETS,
        'Architect in ticket mode',
    );
    holds(
        'without product roles, the user reorders tickets',
        TICKETS,
        'reorder',
    );
    it("without product roles, the next steps don't mention them", () => {
        const out = inst(
            '--project',
            project('next-steps'),
            '--roles',
            CORE_FOUR,
        ).out;
        assert.ok(!has(out, /product role/i));
    });
    for (const set of ['architect,developer', 'reviewer,tester', 'developer']) {
        let out: string;
        it(`${set}: next steps mention /shield <request> only with the Architect`, () => {
            out = inst(
                '--project',
                project(`next-${set.replaceAll(',', '-')}`),
                '--roles',
                set,
            ).out;
            assert.equal(
                has(out, '/shield <request>'),
                set === 'architect,developer',
            );
        });
        it(`${set}: next steps mention /shield-review only without the Architect and with a check role`, () => {
            assert.equal(
                has(out, 'Try /shield-review'),
                set === 'reviewer,tester',
            );
        });
    }
    lacks(
        'without optional roles, the status table lists none of their statuses',
        () => Z('.agents/handoffs.md'),
        /BRIEF_READY|ANSWERED|ACCEPTED|CHANGES_REQUESTED|BREAKDOWN_READY|ORDER_READY/,
    );
    lacks(
        "without the Product Owner, the tool fallback doesn't mention acceptance",
        () => Z(dispatcher),
        /testing and acceptance|test and acceptance/i,
    );
    lacks(
        'without the Product Owner, the Developer does not read acceptance reports',
        () => Z('.claude/agents/shield-developer.md'),
        /acceptance reports/i,
    );
    holds(
        'with all roles, the status table lists the optional statuses',
        () => X('.agents/handoffs.md'),
        'BRIEF_READY',
    );
    lacks(
        'without the Product Owner, there is no acceptance phase',
        () => Z(dispatcher),
        /acceptance mode|^### Acceptance/i,
    );
    holds(
        'with the Product Owner, there is an acceptance phase',
        () => X(dispatcher),
        /^### Acceptance/,
    );
    holds(
        'without the Product Owner, a pass leads to wrap-up',
        () => Z(dispatcher),
        '`PASS` goes to wrap-up',
    );

    const BM = () => join(work(), 'bad-marker-src');
    refused('a marker with a bare !', 'empty role', CORE_FOUR, BM, () => {
        fakeSource(BM());
        sed(
            ['s/^<!-- role: designer -->$/<!-- role: ! -->/'],
            join(ROOT, dispatcher),
            join(BM(), dispatcher),
        );
    });
});
