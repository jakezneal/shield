import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { agentSource } from '../helpers/catalogue.ts';
import { fixture } from '../helpers/docs.ts';
import { lines, read } from '../helpers/fs.ts';
import { ROOT } from '../helpers/run.ts';

const TEMPLATE = '.agents/templates/ticket.md';
const on = (path: string, roles = 'all') =>
    read(join(fixture(roles, undefined, 'local'), path));
const off = (path: string, roles = 'all') => read(join(fixture(roles), path));
const dispatcher = '.agents/dispatcher.md';

/** The Dispatcher's set-up steps. */
function setUp(text: string): string {
    const start = text.indexOf('### Set up shield');
    assert.notEqual(start, -1);
    return text.slice(start, text.indexOf('\n### ', start + 1));
}

describe('The ticket template in dispatches', () => {
    for (const id of ['architect', 'product-owner', 'product-manager'])
        it(`the ${id} uses the template its dispatch names`, () => {
            const source = read(join(ROOT, agentSource(id)));
            assert.ok(
                source.includes('the ticket template the dispatch names'),
            );
            assert.ok(!source.includes(TEMPLATE));
        });
    it('tickets.md has the Dispatcher name it in every such dispatch', () =>
        assert.ok(
            lines(on('.agents/tickets.md')).includes(
                `Name \`${TEMPLATE}\` as the ticket template in every drafting, refining or breakdown dispatch.`,
            ),
        ));
});

describe('The seeds', () => {
    it('tools.md names no ticket file', () => {
        for (const text of [on('.skills/tools.md'), off('.skills/tools.md')]) {
            assert.ok(!text.includes('tickets.md'));
            assert.ok(text.includes('those stay with the Dispatcher.'));
        }
    });
    it("workflow.md's Source comment says to rerun the installer", () => {
        for (const text of [
            on('.memory/workflow.md'),
            off('.memory/workflow.md'),
        ])
            assert.match(
                text,
                /^- Source: \w+\n {2}<!--[^>]*\n? *After changing it, rerun shield's installer with --update, which adds or removes the ticket files\. -->$/m,
            );
    });
});

describe('Set up shield', () => {
    it('with tickets, plain requests need an update to remove the files', () => {
        const text = setUp(on(dispatcher));
        assert.ok(
            text.includes(
                "For plain requests, tell the user to rerun shield's installer with `--update`, which removes the ticket files they haven't edited; `.tickets/` is never touched.",
            ),
        );
        assert.ok(!text.includes('If the user chose local tickets'));
    });
    it('without them, any ticket source needs one to add the files', () => {
        const text = setUp(off(dispatcher));
        assert.ok(
            text.includes(
                "3. If the user chose local tickets, Jira or GitHub issues, tell them to rerun shield's installer with `--update`, which adds the ticket files, then start a new session.",
            ),
        );
        assert.ok(!text.includes('For plain requests, tell the user'));
    });
});

describe('Without tickets, the Dispatcher', () => {
    const NO_FILES = "Shield's ticket files aren't installed.";
    it('says so and offers to set them up', () => {
        assert.ok(off(dispatcher).includes(NO_FILES));
        assert.ok(!on(dispatcher).includes(NO_FILES));
    });
    it('stops on a ticket ID', () => {
        const step = '2. If the request is a ticket ID or `next`, ';
        assert.ok(off(dispatcher).includes(`${step}say that`));
        assert.ok(on(dispatcher).includes(`${step}find and read`));
    });
    it('has no ticket step in the wrap-up, and numbers the rest in order', () => {
        const wrapUp = (text: string) => {
            const start = text.indexOf('### Wrap-up');
            return lines(
                text.slice(start, text.indexOf('\n## ', start)),
            ).filter((l) => /^\d+\. /.test(l));
        };
        const numbers = (text: string) =>
            wrapUp(text).map((l) => Number.parseInt(l, 10));
        assert.deepEqual(numbers(on(dispatcher)), [1, 2, 3, 4]);
        assert.deepEqual(numbers(off(dispatcher)), [1, 2, 3]);
        assert.ok(!wrapUp(off(dispatcher)).join('\n').includes('next Ready'));
    });
});

describe('The Product Manager', () => {
    const OFF =
        'With `agent`, it has no tickets to shape or order until a ticket source is set.';
    const ON =
        '- Not dispatched during a run. With `human`, the user brings tickets and priorities from the Product Manager, and the summary includes a status update for them.';
    it('has no tickets to shape without a source', () => {
        assert.ok(off(dispatcher).includes(OFF));
        assert.ok(!off(dispatcher).includes(ON));
    });
    it('has its usual bullet with one', () => {
        assert.ok(lines(on(dispatcher)).includes(ON));
        assert.ok(!on(dispatcher).includes(OFF));
    });
});
