import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture, installedIn } from '../helpers/docs.ts';
import { files, isFile, read } from '../helpers/fs.ts';
import { section } from '../helpers/text.ts';

const NO_DRAFTING = 'No drafting role for posts is installed';
const NO_APPROVING =
    "No drafting role for posts is installed, so there are no drafts to approve. Tell the user that rerunning shield's installer with `--add-roles social` adds it, and stop.";
const NO_CHECKING =
    'No checking role for posts is installed, so drafts are not independently checked';

describe('Social roles in part', () => {
    describe('with the Social Strategist alone', () => {
        const A = () => fixture('social-strategist');
        it('drafting says how to add it, and nothing names the other roles', () => {
            assert.ok(installedIn(A(), 'social-strategist'));
            const text = read(join(A(), '.agents/social.md'));
            assert.ok(section(text, '## Draft').includes(NO_DRAFTING));
            assert.ok(text.includes('installer with `--add-roles social`'));
            assert.deepEqual(
                files(A()).filter((f) =>
                    /Social (Writer|Editor)|social-(writer|editor)/.test(
                        read(join(A(), f)),
                    ),
                ),
                [],
            );
        });
        it('approving says how to add drafting, and the schedule lists no drafts', () => {
            const text = read(join(A(), '.agents/social.md'));
            const approve = section(text, '## Approve');
            assert.ok(approve.includes(NO_APPROVING));
            assert.ok(!approve.includes('[TO CONFIRM]'));
            const schedule = section(text, '## Schedule');
            assert.ok(schedule.includes('upcoming rows'));
            assert.ok(!schedule.includes('drafts to approve'));
        });
        it('the handoffs keep only its status', () => {
            const text = read(join(A(), '.agents/handoffs.md'));
            assert.ok(text.includes('`CONTENT_PLAN_READY`'));
            assert.ok(!text.includes('POSTS_READY'));
            assert.ok(!text.includes('POSTS_CHECKED'));
        });
    });

    describe('with the Social Strategist and Social Writer', () => {
        const W = () => fixture('social-strategist,social-writer');
        it('drafts are not independently checked', () => {
            const draft = section(
                read(join(W(), '.agents/social.md')),
                '## Draft',
            );
            assert.ok(draft.includes(NO_CHECKING));
            assert.ok(!draft.includes(NO_DRAFTING));
            assert.ok(
                !read(join(W(), '.agents/handoffs.md')).includes(
                    'POSTS_CHECKED',
                ),
            );
        });
        it('the user approves a drafted row, and the schedule lists it', () => {
            const text = read(join(W(), '.agents/social.md'));
            const approve = section(text, '## Approve');
            assert.ok(approve.includes('1. Approve only a `drafted` row.'));
            assert.ok(!approve.includes(NO_DRAFTING));
            assert.ok(
                section(text, '## Schedule').includes('drafts to approve'),
            );
        });
    });

    describe('without social roles', () => {
        const E = () => fixture('engineering');
        it('there is no social procedure or command', () => {
            assert.ok(!isFile(join(E(), '.agents/social.md')));
            assert.ok(
                !isFile(join(E(), '.claude/skills/shield-social/SKILL.md')),
            );
        });
        it('the Dispatcher has no social entry point and handoffs no social folder', () => {
            assert.ok(
                !read(join(E(), '.agents/dispatcher.md')).includes(
                    '### Social',
                ),
            );
            assert.ok(
                !read(join(E(), '.agents/handoffs.md')).includes(
                    '## Social folder',
                ),
            );
        });
        it('no installed file mentions the social folder', () =>
            assert.deepEqual(
                files(E()).filter((f) =>
                    read(join(E(), f)).includes('marketing/social/'),
                ),
                [],
            ));
    });
});
