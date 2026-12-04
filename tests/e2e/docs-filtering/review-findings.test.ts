import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { docsMatch, fixture } from '../helpers/docs.ts';
import { append, grep } from '../helpers/fs.ts';
import { inst, project } from '../helpers/run.ts';

const dispatcher = (roles: string) => () =>
    join(fixture(roles), '.agents/dispatcher.md');
const RT = dispatcher('reviewer,tester');
const AD = dispatcher('architect,developer');
const APO = dispatcher('architect,developer,product-owner');
const Z = dispatcher('architect,developer,reviewer,tester');
const AR = 'architect,reviewer,tester';
const seeds = () =>
    ['.skills/local.md', '.skills/tools.md'].map((f) =>
        join(fixture('all'), f),
    );

function italicProject(text: string): string {
    const dir = project(`italic-${text.replace(/[^A-Za-z]/g, '-')}`);
    inst('--project', dir, '--roles', AR);
    append(join(dir, '.agents/README.md'), `${text}\n`);
    return dir;
}

describe('Review findings from the earlier runs', () => {
    const holds = (
        title: string,
        path: () => string | string[],
        pattern: string | RegExp,
    ) => it(title, () => assert.ok(grep(path(), pattern)));
    const lacks = (
        title: string,
        path: () => string | string[],
        pattern: string | RegExp,
    ) => it(title, () => assert.ok(!grep(path(), pattern)));

    lacks(
        "R3: with a Product Owner, the dispatcher doesn't say nothing checks the change",
        APO,
        'nothing checks the change',
    );
    holds(
        'R3: with a Product Owner, it says what does check the change',
        APO,
        "the only check is the Product Owner's acceptance",
    );
    holds(
        'R3: without one, it still says nothing checks the change',
        AD,
        'nothing checks the change',
    );
    holds(
        'R4: without the Architect, the dispatcher can continue a run',
        RT,
        /^### Continuing a run$/,
    );
    holds('R4: it covers a review-only run', RT, 'A review-only run');
    lacks(
        "R4: its rules don't refuse continuing a run",
        RT,
        'continuing a run, tell the user',
    );
    holds(
        'R4: its rules still refuse a full run and plan only',
        RT,
        'For a full run or plan only',
    );
    holds(
        'R4: with no check role, the rules refuse continuing too',
        dispatcher('developer'),
        'plan only or continuing a run',
    );
    holds(
        'R4: the fresh-session rule is for work built in this session',
        RT,
        'If this session built the work',
    );
    holds(
        'R4: work the user built can be checked in the same session',
        RT,
        'can be checked in this session',
    );
    holds(
        'R4: with the Architect, plan approval is still part of continuing',
        Z,
        'still needs plan approval before Develop',
    );
    lacks(
        "R4: without the Architect, plan approval isn't mentioned when continuing",
        RT,
        'still needs plan approval',
    );
    holds(
        'R4: Review only records that the run is a review-only run',
        Z,
        'review-only run',
    );
    it("R5: docs_match passes on a project that doesn't name the Developer", () =>
        assert.ok(docsMatch(fixture(AR))));
    it('R5: docs_match catches a role name in italics', () =>
        assert.ok(!docsMatch(italicProject('See _Developer_ for details.'))));
    it('R5: docs_match still catches a plural', () =>
        assert.ok(!docsMatch(italicProject('See Developers for details.'))));
    it('R5: docs_match ignores a name inside a longer word', () =>
        assert.ok(docsMatch(italicProject('A developer_tools value.'))));
    holds(
        'R6: the first build without a Developer is round 0',
        dispatcher(AR),
        'as round 0',
    );
    lacks(
        "R6: the seeds don't say Plans read or Plans assign",
        seeds,
        /Plans read|Plans assign/,
    );
    holds(
        'R6: the seeds name whoever plans the change',
        seeds,
        'Whoever plans the change',
    );
    holds(
        'R7: a passing Test goes to wrap-up without the Architect',
        RT,
        '`PASS` goes to wrap-up',
    );
    lacks('R7: the old wording is gone', RT, 'the checks are done');
});
