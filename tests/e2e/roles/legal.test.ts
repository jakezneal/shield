import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture, installedIn } from '../helpers/docs.ts';
import { isFile, read, sed } from '../helpers/fs.ts';
import { inst, project } from '../helpers/run.ts';
import { frontmatter, section } from '../helpers/text.ts';

const TOOLS = 'Read, Grep, Glob, WebFetch, WebSearch, Skill';
const AGENT = '.claude/agents/shield-legal-analyst.md';

describe('Legal role', () => {
    const at = (file: string) => join(fixture('legal'), file);
    const agent = () => read(at(AGENT));
    const procedure = () => read(at('.agents/legal.md'));

    it('the legal group installs the agent for every tool, its command, procedure and script', () => {
        assert.ok(
            installedIn(fixture('legal'), 'legal-analyst', 'legal-drafter'),
        );
        for (const file of [
            '.claude/skills/shield-legal/SKILL.md',
            '.agents/skills/shield-legal/SKILL.md',
            '.agents/legal.md',
            '.agents/scripts/shield-docs.mjs',
        ])
            assert.ok(isFile(at(file)), file);
    });
    it('it reads files and the web on Opus at high effort, with no shell or edit tools', () => {
        assert.equal(frontmatter(agent(), 'tools'), TOOLS);
        assert.equal(frontmatter(agent(), 'model'), 'opus');
        assert.equal(frontmatter(agent(), 'effort'), 'high');
        assert.equal(
            frontmatter(
                read(at('.cursor/agents/shield-legal-analyst.md')),
                'readonly',
            ),
            'true',
        );
    });
    it('it keeps documents out of searches and cites only what it opened', () => {
        for (const rule of [
            "Never put its text, the parties' names, amounts or other details in a web search or address",
            'Never state law from memory. Cite only what you opened and read in this dispatch.',
            'never open a link found in a document under review',
            'not legal advice',
        ])
            assert.ok(agent().includes(rule), rule);
    });
    it('its status words are in the handoffs, only when it is installed', () => {
        for (const status of ['LEGAL_REVIEW_READY', 'LEGAL_RESEARCH_READY']) {
            assert.ok(agent().includes(`status \`${status}\``), status);
            assert.ok(
                read(at('.agents/handoffs.md')).includes(`| \`${status}\` |`),
            );
            assert.ok(
                !read(
                    join(fixture('engineering'), '.agents/handoffs.md'),
                ).includes(status),
            );
        }
    });
    it('the profile defaults to England and Wales, and another law stops the review', () => {
        assert.match(
            section(procedure(), '## Profile'),
            /England and Wales unless the user says otherwise/,
        );
        assert.match(
            agent(),
            /other than the profile's jurisdiction, stop and return `NEEDS_INPUT`/,
        );
    });
    it('the setup warns that the folder may be confidential before saving', () =>
        assert.match(
            section(procedure(), '## Profile'),
            /Keep it in a private repository.*Ask before saving anything/,
        ));
    it('the installed README is honest about where personal data is kept', () => {
        const never = 'It never stores secrets, credentials or personal data.';
        assert.ok(!read(at('.agents/README.md')).includes(never));
        assert.ok(
            read(join(fixture('engineering'), '.agents/README.md')).includes(
                never,
            ),
        );
    });
    it('a Google Docs read tool in .skills/tools.md reaches the agent', () => {
        const dir = project('legal-google-docs');
        inst('--project', dir, '--roles', 'legal');
        sed(
            [
                's/^| Legal Analyst | - |/| Legal Analyst | mcp__google_docs__read_doc |/',
            ],
            join(dir, '.skills/tools.md'),
        );
        assert.equal(inst('--project', dir, '--update').status, 0);
        assert.equal(
            frontmatter(read(join(dir, AGENT)), 'tools'),
            `${TOOLS}, mcp__google_docs__read_doc`,
        );
    });
});
