import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
    fixture,
    hasRoleFiles,
    installedIn,
    recordedRoles,
    refused,
} from '../helpers/docs.ts';
import { isFile, read } from '../helpers/fs.ts';
import { inst, project } from '../helpers/run.ts';
import { frontmatter, section } from '../helpers/text.ts';

const IDS = ['social-strategist', 'social-writer', 'social-editor'];
const READ = 'Read, Grep, Glob, Skill';
const NEVER_POST =
    '- Never post, schedule or publish anything, and never sign in to, message from or change any account. The user posts every draft.';
const VOICE_WINS =
    "The account's voice file wins over the guidelines and every general writing rule: never raise a finding against something it allows.";
const NO_DRAFTING = 'No drafting role for posts is installed';
const NO_CHECKING =
    'No checking role for posts is installed, so drafts are not independently checked';
const FIX_ROUND_CHECKED =
    'save `marketing/social/reports/<nnn>-check-<round>.md` and set the rows whose drafts now pass to `checked`';
const APPROVE_DRAFTED =
    'For a `drafted` row, show the open findings from its latest check, and approve it only if the user confirms they accept them.';
const MONDAY =
    "A row dated by a week takes that week's Monday in its file name.";
const STATUSES = [
    ['social-strategist', 'CONTENT_PLAN_READY'],
    ['social-writer', 'POSTS_READY'],
    ['social-editor', 'POSTS_CHECKED'],
];

describe('Social roles', () => {
    const S = () => fixture('social');
    const at = (file: string) => join(S(), file);
    const agent = (id: string) => read(at(`.claude/agents/shield-${id}.md`));
    const procedure = () => read(at('.agents/social.md'));

    it('the social group installs all three agents for every tool', () =>
        assert.ok(installedIn(S(), ...IDS)));
    it('it installs the social command for every tool and its procedure', () => {
        for (const file of [
            '.claude/skills/shield-social/SKILL.md',
            '.agents/skills/shield-social/SKILL.md',
            '.agents/social.md',
        ])
            assert.ok(isFile(at(file)), file);
    });
    it('every social agent only reads, on Opus, with the Editor at high effort', () => {
        for (const id of IDS) {
            assert.equal(frontmatter(agent(id), 'tools'), READ, id);
            assert.equal(frontmatter(agent(id), 'model'), 'opus', id);
        }
        assert.equal(frontmatter(agent('social-strategist'), 'effort'), '');
        assert.equal(frontmatter(agent('social-writer'), 'effort'), '');
        assert.equal(frontmatter(agent('social-editor'), 'effort'), 'high');
    });
    it('every social agent is read-only in Cursor', () => {
        for (const id of IDS)
            assert.equal(
                frontmatter(
                    read(at(`.cursor/agents/shield-${id}.md`)),
                    'readonly',
                ),
                'true',
                id,
            );
    });
    it('no social agent or the procedure allows posting, and both forbid it', () => {
        for (const id of IDS) assert.ok(agent(id).includes(NEVER_POST), id);
        assert.ok(section(procedure(), '## Rules').includes(NEVER_POST));
    });
    it('language and spelling come only from the project', () => {
        for (const text of [...IDS.map(agent), procedure()])
            assert.doesNotMatch(text, /British|UK spelling/);
        const text = procedure();
        assert.ok(text.includes('- Language and spelling:'));
        assert.ok(text.includes('Ask for the language and spelling'));
    });
    it('the procedure has its sections, files and templates', () => {
        const text = procedure();
        for (const heading of [
            '## Social folder',
            '## Rules',
            '## Setup',
            '## Plan',
            '## Draft',
            '## Approve',
            '## Posted',
            '## Schedule',
        ])
            assert.match(text, new RegExp(`^${heading}$`, 'm'), heading);
        for (const phrase of [
            '`marketing/social/.memory/settings.md`',
            '`marketing/social/.memory/voices/<account>.md`',
            '`marketing/social/plan.md`',
            '`marketing/social/schedule.md`',
            '# Social settings',
            '# Voice: <account>',
            '# Content plan',
            '# Schedule',
            '| # | Date | Account | Pillar | Topic | Format | Template | Sources | Status | Draft | Posted |',
            '- Client permissions:',
            'say which are missing',
        ])
            assert.ok(text.includes(phrase), phrase);
    });
    it('every claim has a source or is marked to confirm, and approval waits for them', () => {
        for (const id of ['social-writer', 'social-editor'])
            assert.ok(agent(id).includes('`[TO CONFIRM]`'), id);
        assert.ok(
            section(procedure(), '## Approve').includes('`[TO CONFIRM]`'),
        );
    });
    it('clients are named only as the settings permit', () => {
        for (const id of ['social-writer', 'social-editor'])
            assert.ok(agent(id).includes('Client permissions'), id);
    });
    it("the Social Editor follows the account's voice over general rules, but always checks the facts", () => {
        const text = agent('social-editor');
        assert.ok(text.includes(VOICE_WINS));
        assert.ok(
            text.includes(
                'Claims, sources, client permissions, one call to action, template field limits, alt text and links are always checked, whatever the voice file says.',
            ),
        );
        assert.ok(text.includes('`S1`'));
    });
    it('each role reports its status, and the handoffs list them with the social folder', () => {
        const handoffs = read(at('.agents/handoffs.md'));
        assert.ok(handoffs.includes('## Social folder'));
        for (const [id, status] of STATUSES) {
            assert.ok(agent(id ?? '').includes(`\`${status}\``), status);
            assert.ok(handoffs.includes(`\`${status}\``), status);
        }
    });
    it('the full group has neither fallback', () => {
        const draft = section(procedure(), '## Draft');
        assert.ok(!draft.includes(NO_DRAFTING));
        assert.ok(!draft.includes(NO_CHECKING));
        assert.ok(draft.includes('Social Editor'));
        assert.ok(!section(procedure(), '## Approve').includes(NO_DRAFTING));
    });
    it('a draft that passes a fix round is checked too', () =>
        assert.ok(
            section(procedure(), '## Draft').includes(FIX_ROUND_CHECKED),
        ));
    it('the user may approve a draft with open findings, but never one still to confirm', () => {
        const approve = section(procedure(), '## Approve');
        assert.ok(approve.includes(APPROVE_DRAFTED));
        assert.ok(!approve.includes("hasn't passed the check yet"));
        assert.ok(
            approve.includes(
                'Refuse while the draft still holds `[TO CONFIRM]`',
            ),
        );
    });
    it("the Social Writer names a week's draft by its Monday, as the procedure saves it", () => {
        assert.ok(agent('social-writer').includes(MONDAY));
        assert.ok(section(procedure(), '## Draft').includes(MONDAY));
    });
    it('the Social Editor may quote permitted names and defines its severities', () => {
        assert.ok(
            read(at('.agents/handoffs.md')).includes(
                "The Social Editor's one exception is the same names, where it quotes a draft.",
            ),
        );
        const text = agent('social-editor');
        for (const severity of ['`blocker`:', '`major`:', '`minor`:'])
            assert.ok(text.includes(severity), severity);
    });
    it('the Dispatcher points to the social procedure and setup to the command', () => {
        const text = read(at('.agents/dispatcher.md'));
        assert.ok(text.includes('### Social\n\nFollow `.agents/social.md`.'));
        assert.ok(
            text.includes(
                '   - Set up social posts with the social command (`/shield-social setup`, or `$shield-social` in Codex).',
            ),
        );
    });
    it('the README lists the command and the social folder', () => {
        const text = read(at('.agents/README.md'));
        assert.ok(text.includes('`/shield-social [setup'));
        assert.ok(
            text.includes(
                '| `marketing/social/` | Your social settings, voices, content plan, schedule, drafts and reports | Never |',
            ),
        );
        assert.ok(text.includes('It never posts, schedules or publishes'));
    });
    it('all three have a tools row', () => {
        const text = read(at('.skills/tools.md'));
        for (const name of [
            'Social Strategist',
            'Social Writer',
            'Social Editor',
        ])
            assert.ok(text.includes(`| ${name} | - |`), name);
    });

    refused(
        'the Social Editor without the Social Writer',
        'Missing roles: social-editor needs social-writer',
        'social-editor',
    );
    refused(
        'the Social Writer without the Social Strategist',
        'Missing roles: social-writer needs social-strategist',
        'social-writer',
    );

    it('adds the social group to an engineering project', () => {
        const dir = project('social-add');
        let r = inst('--project', dir, '--roles', 'engineering');
        assert.equal(r.status, 0, r.out);
        r = inst('--project', dir, '--add-roles', 'social');
        assert.equal(r.status, 0, r.out);
        assert.equal(
            recordedRoles(dir),
            'architect developer reviewer tester social-strategist social-writer social-editor',
        );
        for (const id of IDS) assert.ok(hasRoleFiles(dir, id), id);
        assert.ok(isFile(join(dir, '.agents/social.md')));
    });
});
