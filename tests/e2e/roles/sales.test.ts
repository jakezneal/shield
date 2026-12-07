import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
    fixture,
    hasRoleFiles,
    installedIn,
    refused,
} from '../helpers/docs.ts';
import { count, files, isFile, read } from '../helpers/fs.ts';
import { frontmatter } from '../helpers/text.ts';

const WEB = 'Read, Grep, Glob, WebFetch, WebSearch, Skill';
const READ = 'Read, Grep, Glob, Skill';
const CONTACTS = 'Never read `.memory/contacts.md`';
const STEP = 'Tell the user how to start with each installed command:';

describe('Sales roles', () => {
    const S = () => fixture('sales');
    const at = (file: string) => join(S(), file);
    const agent = (id: string) => read(at(`.claude/agents/shield-${id}.md`));
    const procedure = () => read(at('.agents/sales.md'));

    it('the sales group installs both agents for every tool', () =>
        assert.ok(
            ['lead-researcher', 'outreach-writer'].every((id) =>
                hasRoleFiles(S(), id),
            ),
        ));
    it('it installs the sales command and its procedure', () => {
        for (const file of [
            '.claude/skills/shield-sales/SKILL.md',
            '.agents/skills/shield-sales/SKILL.md',
            '.agents/sales.md',
        ])
            assert.ok(isFile(at(file)), file);
    });
    it('the Lead Researcher reads the web on Sonnet, the Outreach Writer only reads on Opus', () => {
        assert.equal(frontmatter(agent('lead-researcher'), 'tools'), WEB);
        assert.equal(frontmatter(agent('lead-researcher'), 'model'), 'sonnet');
        assert.equal(frontmatter(agent('outreach-writer'), 'tools'), READ);
        assert.equal(frontmatter(agent('outreach-writer'), 'model'), 'opus');
    });
    it('both are read-only in Cursor', () => {
        for (const id of ['lead-researcher', 'outreach-writer'])
            assert.equal(
                frontmatter(
                    read(at(`.cursor/agents/shield-${id}.md`)),
                    'readonly',
                ),
                'true',
                id,
            );
    });
    it('the Lead Researcher profiles no one and reports leads and briefs', () => {
        const text = agent('lead-researcher');
        for (const phrase of [
            'Never search for, list or profile individual people.',
            '`LEADS_READY`',
            '`COMPANY_BRIEF_READY`',
            CONTACTS,
        ])
            assert.ok(text.includes(phrase), phrase);
    });
    it('the Outreach Writer never sends, names the sender and flags PECR cases', () => {
        const text = agent('outreach-writer');
        for (const phrase of [
            'Never send, schedule or queue an email.',
            "Every draft names the sender and the business, and ends with the profile's opt-out line.",
            'sole trader or partnership',
            "Put no personal data in your report except a contact's name in a draft's greeting, as the dispatch gives it, and the sender's name and sign-off from the profile.",
            '`DRAFTS_READY`',
            CONTACTS,
        ])
            assert.ok(text.includes(phrase), phrase);
    });
    it('the sales procedure has its sections, the git warning and the contacts rule', () => {
        const text = procedure();
        for (const heading of [
            '## Clients folder',
            '## Rules',
            '## Profile',
            '## Find',
            '## Research',
            '## Email',
            '## Pipeline',
            '## Forget',
        ])
            assert.match(text, new RegExp(`^${heading}`, 'm'), heading);
        for (const phrase of [
            '`clients/` holds company research and named contacts',
            'Never store a personal email address or phone number.',
            '| Company | Folder | Site | Stage | Owner | Last contact | Next step | Due |',
            '`marketing/.memory/brief.md`',
            "Sample: <an email this sender wrote, with the recipient's name and contact details removed>",
            'Replace their name with `<first name>` in the drafts of every company they were listed under.',
        ])
            assert.ok(text.includes(phrase), phrase);
        assert.ok(!text.includes('No drafting role is installed'));
    });
    it('the handoffs keep the clients folder, the statuses and the one exception', () => {
        const text = read(at('.agents/handoffs.md'));
        for (const phrase of [
            '## Clients folder',
            '`LEADS_READY`',
            '`COMPANY_BRIEF_READY`',
            '`DRAFTS_READY`',
            "The Outreach Writer's one exception is a contact's name in a draft's greeting, as the dispatch gives it, and the sender's name and sign-off from the profile.",
        ])
            assert.ok(text.includes(phrase), phrase);
    });
    it('the Dispatcher points to the sales procedure', () =>
        assert.ok(read(at('.agents/dispatcher.md')).includes('### Sales')));
    it('the README lists the command, the clients folder and the contacts it keeps', () => {
        const text = read(
            join(
                fixture('lead-researcher,outreach-writer'),
                '.agents/README.md',
            ),
        );
        for (const phrase of [
            '`/shield-sales [setup, find, research <company>, email <company>, pipeline, forget <name>]`',
            '| `clients/` | Your sales profile, pipeline, company research, contacts and drafts | Never |',
            "It never stores secrets or credentials, and keeps personal data only where you give it: your own details in its profiles, and the contacts you give it for sales, in each company's `.memory/contacts.md`.",
        ])
            assert.ok(text.includes(phrase), phrase);
        assert.ok(
            !text.includes(
                'It never stores secrets, credentials or personal data.',
            ),
        );
    });
    it('both roles have a tools row', () => {
        const text = read(at('.skills/tools.md'));
        assert.ok(text.includes('| Lead Researcher | - |'));
        assert.ok(text.includes('| Outreach Writer | - |'));
    });

    refused(
        'the Outreach Writer without the Lead Researcher',
        'Missing roles: outreach-writer needs lead-researcher',
        'outreach-writer',
    );

    it('the Lead Researcher alone says how to add drafting', () => {
        const dir = fixture('lead-researcher');
        assert.ok(installedIn(dir, 'lead-researcher'));
        const text = read(join(dir, '.agents/sales.md'));
        assert.ok(text.includes('No drafting role is installed'));
        assert.ok(text.includes('install.sh --add-roles sales'));
        assert.ok(
            !read(join(dir, '.agents/handoffs.md')).includes('DRAFTS_READY'),
        );
    });

    describe('without sales roles', () => {
        const E = () => fixture('engineering');
        it('the sales command says how to add the roles', () => {
            const text = read(join(E(), '.agents/sales.md'));
            assert.ok(text.includes('No sales role is installed'));
            assert.ok(text.includes('install.sh --add-roles sales'));
        });
        it('the Dispatcher has no sales entry point', () =>
            assert.ok(
                !read(join(E(), '.agents/dispatcher.md')).includes('### Sales'),
            ));
        it('no installed file mentions the clients folder', () =>
            assert.deepEqual(
                files(E()).filter((f) =>
                    read(join(E(), f)).includes('clients/'),
                ),
                [],
            ));
        it('the README keeps the original personal-data line', () =>
            assert.ok(
                read(join(E(), '.agents/README.md')).includes(
                    'It never stores secrets, credentials or personal data.',
                ),
            ));
    });

    it('with ideas, jobs and marketing, setup has one step 5 with a bullet per command', () => {
        const text = read(
            join(
                fixture('venture,career,marketing,sales'),
                '.agents/dispatcher.md',
            ),
        );
        assert.equal(count(text, new RegExp(`^5\\. ${STEP}$`)), 1);
        const after = text.slice(text.indexOf(`5. ${STEP}`)).split('\n');
        const bullets = after.slice(1, 5);
        for (const [i, command] of [
            '/shield-idea',
            '/shield-jobs',
            '/shield-market',
            '/shield-sales',
        ].entries())
            assert.ok(
                bullets[i]?.startsWith('   - ') &&
                    bullets[i]?.includes(command),
                `${command}: ${bullets[i]}`,
            );
        assert.ok(
            !/^[67]\. /m.test(
                text.slice(
                    text.indexOf('### Set up shield'),
                    text.indexOf('### Initialise memory'),
                ),
            ),
        );
    });
    it('the UX Designer alone has no command to start with', () =>
        assert.ok(
            !read(
                join(fixture('ux-designer'), '.agents/dispatcher.md'),
            ).includes('Tell the user how to start'),
        ));
});
