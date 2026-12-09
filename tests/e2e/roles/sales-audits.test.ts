import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture, hasNoRoleFiles, refused } from '../helpers/docs.ts';
import { isFile, read } from '../helpers/fs.ts';
import { inst, project, ROOT } from '../helpers/run.ts';
import { frontmatter } from '../helpers/text.ts';

const SCRIPT = '.agents/scripts/shield-site-check.mjs';
const TOOLS = 'Read, Grep, Glob, Bash, WebFetch, WebSearch, Skill';
const CONTACTS = 'Never read `.memory/contacts.md` in any company folder.';
const NONE = 'No auditing role is installed';
const NO_TECH = 'No technical auditing role is installed';
const TECH_ONLY = 'so the audit is technical only';
const CLIENT_BRIEF =
    '.memory/brief.md` in the company folder the dispatch names';
const DESIGN_SALES = 'information-architect,ux-designer,sales';
const EVERYTHING = 'engineering,design,marketing,sales';
const IN_PERSON =
    'in person rather than in writing, kept out of For the client';
const DESIGNERS = ['information-architect', 'ux-designer'];

const agent = (dir: string, id: string) =>
    read(join(dir, `.claude/agents/shield-${id}.md`));
const includesAll = (text: string, phrases: string[]) => {
    for (const phrase of phrases) assert.ok(text.includes(phrase), phrase);
};

describe('Client audits', () => {
    const S = () => fixture('sales');
    const at = (file: string) => join(S(), file);
    const auditor = () => agent(S(), 'technical-auditor');

    it('the Technical Auditor runs the script and reads, on Opus, and is not read-only in Cursor', () => {
        assert.equal(frontmatter(auditor(), 'tools'), TOOLS);
        assert.equal(frontmatter(auditor(), 'model'), 'opus');
        assert.equal(frontmatter(auditor(), 'effort'), '');
        const cursor = read(at('.cursor/agents/shield-technical-auditor.md'));
        assert.match(cursor, /^readonly: false$/m);
    });
    it('its rules limit Bash, requests, client code and secrets', () =>
        includesAll(auditor(), [
            'Use Bash only to run `node .agents/scripts/shield-site-check.mjs`',
            'Never scan ports, probe for admin pages, files or known weaknesses, guess addresses, sign in or submit a form.',
            'Run speed checks only on public addresses.',
            'only at the folder the dispatch names, with Read, Grep and Glob',
            'Never run, install, build or test it, and run no git command in it.',
            'Never read `.env` files, private keys or other secret stores',
            'use Grep listing file names only, and report a file and line, never a value',
            'Quote at most 5 lines of client code in a finding.',
            'Never read `.memory/contacts.md`',
            'Never claim the site conforms to WCAG',
            "never put the client's code, file contents, internal names or addresses in a search or fetch",
        ]));
    it('it reports For the client, For you, Sources and Open questions', () => {
        includesAll(auditor(), [
            '`AUDIT_READY`',
            'Use only `###` and lower headings inside `## For the client`',
            '## For the client',
            '### Summary',
            '### Findings',
            '## For you',
            '## Sources',
            '## Open questions',
        ]);
    });
    it('it installs the site-check script byte for byte, in the manifest', () => {
        assert.equal(read(at(SCRIPT)), read(join(ROOT, SCRIPT)));
        assert.ok(read(at('.agents/shield.manifest')).includes(SCRIPT));
    });
    it('there is no script without the Technical Auditor', () => {
        for (const roles of ['lead-researcher', 'marketing'])
            assert.ok(!isFile(join(fixture(roles), SCRIPT)), roles);
    });
    it('dropping the role on update removes its files and the script', () => {
        const dir = project('audits-dropped');
        assert.equal(inst('--project', dir, '--roles', 'sales').status, 0);
        assert.ok(isFile(join(dir, SCRIPT)));
        const r = inst(
            '--project',
            dir,
            '--update',
            '--roles',
            'lead-researcher',
        );
        assert.equal(r.status, 0, r.out);
        assert.ok(!existsSync(join(dir, SCRIPT)));
        assert.ok(hasNoRoleFiles(dir, 'technical-auditor'));
    });

    it('the sales procedure keeps client briefs', () => {
        const text = read(at('.agents/sales.md'));
        assert.match(text, /^## Client brief$/m);
        includesAll(text, [
            '`brief <company>`',
            '`clients/<folder>/.memory/brief.md`',
            'facts about the company only, never about people',
            '## Offer',
            '## Positioning and voice',
            '## Competitors',
            '## Access',
            '- Code folder:',
            '- Client agreed to us reading the code:',
            'latest `research/` brief and `discovery/` scope',
        ]);
    });
    it('the sales procedure audits a client in order, and copies only the client parts', () => {
        const text = read(at('.agents/sales.md'));
        assert.match(text, /^## Audit$/m);
        includesAll(text, [
            '`audit <company> [url]`',
            'Stop if it is `do not contact`',
            'ask for a public or preview address',
            '`clients/<folder>/audits/`, starting at `001`',
            '`clients/<folder>/audits/<nnn>-tech.md`',
            '`clients/<folder>/audits/<nnn>-client.md`',
            '- `## Technical`',
            'unchanged and without that heading',
            'Nothing from `## For you`, `## Sources` or `## Open questions` goes in it.',
            "Show the user each report's For you section first, then its Open questions and anything its Sources says wasn't checked",
            'add `PAGESPEED_API_KEY=<key>` themselves to `.env` in the folder shield is installed in',
            'Never read `.env`, ask for a key, write one down or show one.',
            'stays out of it',
            'Offer next step `propose` in one line',
            "The stage doesn't change.",
            TECH_ONLY,
        ]);
        assert.ok(!text.includes(NONE));
        assert.ok(!text.includes(NO_TECH));
    });
    it('client code is read only with agreement, outside this folder, by reading', () =>
        includesAll(read(at('.agents/sales.md')), [
            'only after the user confirms the client agreed',
            'Refuse a folder inside the folder shield is installed in',
            'Never copy client code into `clients/`',
            'allow reading that folder when asked',
            'not add it to the session or workspace',
            "the client project's own agents, settings and instructions",
        ]));
    it('the handoffs list the client brief, the technical audit and the client copy', () => {
        const text = read(at('.agents/handoffs.md'));
        includesAll(text, [
            '| `<company>/.memory/brief.md` |',
            '| `<company>/audits/<nnn>-tech.md` |',
            '| `<company>/audits/<nnn>-client.md` |',
            '`AUDIT_READY`',
        ]);
        assert.doesNotMatch(text, /<nnn>-(ia|marketing)\.md/);
    });
    it('the README, models note and command name client audits', () => {
        includesAll(read(at('.agents/README.md')), [
            'brief <company>, audit <company>',
            'client briefs and audits',
            `| \`${SCRIPT}\` |`,
        ]);
        const hint = read(at('.claude/skills/shield-sales/SKILL.md'));
        assert.ok(
            hint.includes('| brief <company> | audit <company> [backlog] |'),
        );
        assert.ok(
            read(at('.agents/models.md')).includes('**Technical Auditor**:'),
        );
    });

    refused(
        'the Technical Auditor without the Lead Researcher',
        'Missing roles: technical-auditor needs lead-researcher',
        'technical-auditor',
    );

    it('with no auditing role, the audit says how to add one', () => {
        const text = read(join(fixture('lead-researcher'), '.agents/sales.md'));
        assert.ok(text.includes(NONE));
        assert.ok(text.includes('installer with `--add-roles sales`'));
        assert.ok(text.includes('## Client brief'));
        assert.ok(text.includes('so shield keeps no client briefs'));
        assert.ok(!text.includes('audits/'));
    });
    it('without the Technical Auditor, the audit says what it leaves out', () => {
        const dir = fixture(
            'information-architect,ux-designer,lead-researcher',
        );
        const text = read(join(dir, '.agents/sales.md'));
        assert.ok(text.includes(NO_TECH));
        assert.doesNotMatch(text, /technical only|### Client code|PAGESPEED/);
        assert.ok(text.includes('`clients/<folder>/audits/<nnn>-ux.md`'));
        assert.ok(!text.includes('`discovery/` scope'));
    });

    describe('with the design auditors', () => {
        const D = () => fixture(DESIGN_SALES);
        it('the IA and UX audit a client against its brief, with no marketing folder', () => {
            for (const id of DESIGNERS) {
                const text = agent(D(), id);
                includesAll(text, [
                    '## Audit mode',
                    CLIENT_BRIEF,
                    '## For the client',
                    '## For you',
                    'the profile service each finding points to',
                    "the sales profile's offer (`clients/.memory/profile.md`)",
                    IN_PERSON,
                    CONTACTS,
                ]);
                assert.ok(!text.includes('marketing/'), id);
                assert.ok(!text.includes('No planning or marketing role'), id);
            }
        });
        it('the audit dispatches the IA, then UX, then the Technical Auditor', () => {
            const text = read(join(D(), '.agents/sales.md'));
            const order = [
                '**Information Architect**',
                '**UX Designer**, in audit mode, naming the information architecture audit',
                '**Technical Auditor**',
                '- `## Information architecture`',
                '- `## User experience`',
                '- `## Technical`',
            ].map((p) => text.indexOf(p));
            assert.ok(
                order.every(
                    (n, i) => n !== -1 && (i === 0 || n > order[i - 1]!),
                ),
                String(order),
            );
            assert.ok(!text.includes(TECH_ONLY));
        });
    });

    describe('with design, marketing and engineering too', () => {
        const E = () => fixture(EVERYTHING);
        it('the IA and UX mode line names both folders', () => {
            for (const id of DESIGNERS)
                assert.ok(
                    agent(E(), id).includes(
                        'the marketing folder or a company folder in `clients/` means an audit',
                    ),
                    id,
                );
        });
        it('the Marketing Strategist has a client variant', () => {
            const text = agent(E(), 'marketing-strategist');
            includesAll(text, [
                '## Client audit',
                CLIENT_BRIEF,
                "the sales profile's offer",
                'Use no analytics or search console tools',
                '### Changes',
                '## For you',
                "each change's effort",
                IN_PERSON,
                CONTACTS,
            ]);
            assert.equal(
                frontmatter(text, 'description'),
                frontmatter(
                    agent(fixture('marketing'), 'marketing-strategist'),
                    'description',
                ),
            );
        });
        it('the audit runs every auditing role, Strategist before the Technical Auditor', () => {
            const text = read(join(E(), '.agents/sales.md'));
            const ms = text.indexOf('**Marketing Strategist**');
            const ta = text.indexOf('**Technical Auditor**');
            assert.ok(ms !== -1 && ms < ta);
            assert.ok(
                text.includes('`clients/<folder>/audits/<nnn>-marketing.md`'),
            );
            assert.ok(text.includes('- `## Marketing`'));
        });
        it('the handoffs list every audit file', () =>
            includesAll(read(join(E(), '.agents/handoffs.md')), [
                '| `<company>/audits/<nnn>-ia.md` |',
                '| `<company>/audits/<nnn>-ux.md` |',
                '| `<company>/audits/<nnn>-marketing.md` |',
                '| `<company>/audits/<nnn>-tech.md` |',
            ]));
    });

    it('without sales roles, no auditing role reads a company folder', () => {
        const dir = fixture('information-architect,ux-designer,marketing');
        for (const id of [...DESIGNERS, 'marketing-strategist']) {
            const text = agent(dir, id);
            assert.ok(!text.includes(CONTACTS), id);
            assert.ok(!text.includes('clients/'), id);
            assert.ok(!text.includes('For the client'), id);
        }
    });
    it('with the Architect and sales only, the UX mode line names the company folder', () =>
        assert.ok(
            agent(
                fixture('architect,ux-designer,lead-researcher'),
                'ux-designer',
            ).includes('a company folder in `clients/` means an audit'),
        ));
});
