import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture, installedIn, refused } from '../helpers/docs.ts';
import { files, read } from '../helpers/fs.ts';
import { frontmatter } from '../helpers/text.ts';

const READ = 'Read, Grep, Glob, Skill';
const SCOPING = 'No scoping role is installed';
const PROPOSING = 'No proposal role is installed';
const ADD = 'installer with `--add-roles sales`';
const S1 = [
    '`/shield-sales [setup, find, research <company>, email <company>, pipeline, forget <name>]`',
    '| `clients/` | Your sales profile, pipeline, company research, contacts and drafts | Never |',
    "It never stores secrets or credentials, and keeps personal data only where you give it: your own details in its profiles, and the contacts you give it for sales, in each company's `.memory/contacts.md`.",
];
const S2 = [
    '`/shield-sales [setup, find, research <company>, email <company>, scope <company>, propose <company>, pipeline, forget <name>]`',
    '| `clients/` | Your sales profile, pipeline, company research, contacts, drafts, discovery notes, scopes and proposals | Never |',
    "It never stores secrets or credentials, and keeps personal data only where you give it: your own details in its profiles, and for sales, the contacts you give it, in each company's `.memory/contacts.md`, and the discovery notes you give it, in each company's `discovery/`.",
];
const S3 = [
    '`/shield-sales [setup, find, research <company>, email <company>, scope <company>, propose <company>, brief <company>, audit <company>, pipeline, forget <name>]`',
    '| `clients/` | Your sales profile, pipeline, company research, contacts, drafts, discovery notes, scopes, proposals, client briefs and audits | Never |',
];

const holding = (dir: string, text: string) =>
    files(dir).filter((f) => read(join(dir, f)).includes(text));

describe('Scoping and proposal roles', () => {
    const S = () => fixture('sales');
    const at = (file: string) => join(S(), file);
    const agent = (id: string) => read(at(`.claude/agents/shield-${id}.md`));

    it('the sales group installs all five agents for every tool', () =>
        assert.ok(
            installedIn(
                S(),
                'lead-researcher',
                'outreach-writer',
                'solutions-consultant',
                'proposal-writer',
                'technical-auditor',
            ),
        ));
    it('both only read, on Opus, and are read-only in Cursor', () => {
        for (const id of ['solutions-consultant', 'proposal-writer']) {
            assert.equal(frontmatter(agent(id), 'tools'), READ, id);
            assert.equal(frontmatter(agent(id), 'model'), 'opus', id);
            assert.equal(
                frontmatter(
                    read(at(`.cursor/agents/shield-${id}.md`)),
                    'readonly',
                ),
                'true',
                id,
            );
        }
    });
    it('the Solutions Consultant estimates effort, names no one and reports a scope', () => {
        const text = agent('solutions-consultant');
        for (const phrase of [
            'Estimate effort in person-days. Never price the work.',
            'Refer to people in the notes by job title only.',
            'Never read `.memory/contacts.md`',
            "the profile's services",
            'paid discovery or spike',
            '`SCOPE_READY`',
            '## Problem',
            '## Options',
            '## Risks',
            '## Recommendation',
            '## For the client',
            '## Open questions',
        ])
            assert.ok(text.includes(phrase), phrase);
    });
    it('the Proposal Writer prices from the rates, sends nothing and reports a proposal', () => {
        const text = agent('proposal-writer');
        for (const phrase of [
            'Never send a proposal or contact anyone.',
            "Prices come only from the profile's offer and rates.",
            'Never read `.memory/contacts.md` or the discovery notes',
            'use a package price from the offer where an option matches one, otherwise effort times day rate',
            'Always apply the minimum engagement',
            'which rule priced each option',
            'Use only `###` and lower headings inside `## Proposal` and `## Statement of work`',
            'name the client only where the profile says you may',
            '`NEEDS_INPUT`',
            '`PROPOSAL_READY`',
            '## For you',
            '## Open questions',
        ])
            assert.ok(text.includes(phrase), phrase);
    });
    it('the sales procedure scopes and proposes', () => {
        const text = read(at('.agents/sales.md'));
        assert.match(text, /^## Scope$/m);
        assert.match(text, /^## Propose$/m);
        for (const phrase of [
            "the problem in the client's words",
            '`discovery/<nnn>-notes.md`',
            '`clients/<folder>/discovery/<nnn>.md`',
            '`clients/<folder>/proposals/<nnn>.md`',
            '<nnn>-proposal.md`',
            '`<nnn>-sow.md`',
            '## Rates',
            '## Terms',
            '## Case studies',
            'Discovery notes are kept as the user gives them',
            'an exception to the contacts rule',
            'list any email addresses or phone numbers you see in them',
            "in every company's discovery notes (`discovery/*-notes.md`) that names them, whether or not they were a contact",
            'Show the user the matches before replacing',
            '[name removed]',
            'scoping work from call notes, and drafting proposals for the user to check.',
        ])
            assert.ok(text.includes(phrase), phrase);
        assert.ok(!text.includes(SCOPING));
        assert.ok(!text.includes(PROPOSING));
    });
    it('the handoffs keep the new folders, statuses and exception', () => {
        const text = read(at('.agents/handoffs.md'));
        for (const phrase of [
            '`SCOPE_READY`',
            '`PROPOSAL_READY`',
            '`<company>/discovery/<nnn>-notes.md`',
            '`<company>/discovery/<nnn>.md`',
            '`<company>/proposals/<nnn>.md`',
            '`<company>/proposals/<nnn>-proposal.md`, `<nnn>-sow.md`',
            "The Proposal Writer's one exception is the sender's name from the profile, in the proposal's sign-off.",
        ])
            assert.ok(text.includes(phrase), phrase);
    });
    it('the README lists the new modes, folders and the notes it keeps', () => {
        const text = read(
            join(
                fixture('lead-researcher,solutions-consultant'),
                '.agents/README.md',
            ),
        );
        for (const phrase of S2) assert.ok(text.includes(phrase), phrase);
        for (const phrase of S1) assert.ok(!text.includes(phrase), phrase);
    });
    it('with the Technical Auditor too, the README adds client briefs and audits', () => {
        const text = read(at('.agents/README.md'));
        for (const phrase of S3) assert.ok(text.includes(phrase), phrase);
        for (const phrase of [...S1, ...S2.slice(0, 2)])
            assert.ok(!text.includes(phrase), phrase);
        assert.ok(text.includes(S2[2]!));
    });
    it('both roles have a tools row', () => {
        const text = read(at('.skills/tools.md'));
        assert.ok(text.includes('| Solutions Consultant | - |'));
        assert.ok(text.includes('| Proposal Writer | - |'));
    });
    it('the command lists scope and propose', () =>
        assert.ok(
            frontmatter(
                read(at('.claude/skills/shield-sales/SKILL.md')),
                'argument-hint',
            ).includes('scope <company> | propose <company>'),
        ));

    refused(
        'the Solutions Consultant without the Lead Researcher',
        'Missing roles: solutions-consultant needs lead-researcher',
        'solutions-consultant',
    );
    refused(
        'the Proposal Writer without the Solutions Consultant',
        'Missing roles: proposal-writer needs solutions-consultant',
        'lead-researcher,proposal-writer',
    );

    describe('with research and outreach only', () => {
        const O = () => fixture('lead-researcher,outreach-writer');
        it('the sales procedure says how to add scoping and proposals', () => {
            const text = read(join(O(), '.agents/sales.md'));
            assert.ok(text.includes(SCOPING));
            assert.ok(text.includes(PROPOSING));
            assert.ok(text.includes(ADD));
            assert.ok(!text.includes('## Rates'));
        });
        it('no installed file mentions discovery notes', () =>
            assert.deepEqual(holding(O(), 'discovery/'), []));
        it('the handoffs have no scope status', () =>
            assert.ok(
                !read(join(O(), '.agents/handoffs.md')).includes('SCOPE_READY'),
            ));
        it("the README keeps S1's texts", () => {
            const text = read(join(O(), '.agents/README.md'));
            for (const phrase of S1) assert.ok(text.includes(phrase), phrase);
        });
    });

    it('with scoping only, the sales procedure says how to add proposals', () => {
        const dir = fixture('lead-researcher,solutions-consultant');
        const text = read(join(dir, '.agents/sales.md'));
        assert.ok(text.includes(PROPOSING));
        assert.ok(!text.includes(SCOPING));
        const handoffs = read(join(dir, '.agents/handoffs.md'));
        assert.ok(handoffs.includes('SCOPE_READY'));
        assert.ok(!handoffs.includes('PROPOSAL_READY'));
    });

    it('without sales roles, no installed file mentions discovery or proposals', () => {
        const dir = fixture('engineering');
        assert.deepEqual(
            [...holding(dir, 'discovery/'), ...holding(dir, 'proposals/')],
            [],
        );
    });
});
