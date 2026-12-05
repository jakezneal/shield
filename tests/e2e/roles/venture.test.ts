import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture, refused } from '../helpers/docs.ts';
import { grep, isFile, read } from '../helpers/fs.ts';
import { frontmatter } from '../helpers/text.ts';

const VENTURE = ['market-researcher', 'evidence-reviewer', 'venture-planner'];

describe('Venture roles', () => {
    const V = () => fixture('venture');
    const at = (file: string) => join(V(), file);

    it('the venture group installs its three agents for every tool', () =>
        assert.ok(
            VENTURE.every(
                (id) =>
                    isFile(at(`.claude/agents/shield-${id}.md`)) &&
                    isFile(at(`.codex/agents/shield-${id}.toml`)) &&
                    isFile(at(`.cursor/agents/shield-${id}.md`)),
            ),
        ));
    it('it installs the idea command and its procedure', () =>
        assert.ok(
            isFile(at('.claude/skills/shield-idea/SKILL.md')) &&
                isFile(at('.agents/skills/shield-idea/SKILL.md')) &&
                isFile(at('.agents/ideas.md')),
        ));
    it('only the Market Researcher may write in Cursor', () => {
        assert.equal(
            frontmatter(
                read(at('.cursor/agents/shield-market-researcher.md')),
                'readonly',
            ),
            'false',
        );
        for (const id of ['evidence-reviewer', 'venture-planner'])
            assert.equal(
                frontmatter(
                    read(at(`.cursor/agents/shield-${id}.md`)),
                    'readonly',
                ),
                'true',
            );
    });
    it('the Venture Planner has no web tools', () =>
        assert.ok(
            !/Web/.test(
                frontmatter(
                    read(at('.claude/agents/shield-venture-planner.md')),
                    'tools',
                ),
            ),
        ));
    it('setup asks for no ticket source or project memory', () => {
        const dispatcher = at('.agents/dispatcher.md');
        assert.ok(
            grep(dispatcher, 'Only roles for business ideas are installed'),
        );
        assert.ok(!grep(dispatcher, 'Where does work come from'));
        assert.ok(!grep(dispatcher, 'Continue with **Initialise memory**'));
    });
    it('the idea procedure has a review, a verdict and a business plan', () => {
        const ideas = read(at('.agents/ideas.md'));
        for (const heading of ['## Review', '## Verdict', '## Business plan'])
            assert.ok(ideas.includes(heading), heading);
        assert.ok(!ideas.includes('No research role is installed'));
    });

    it('the Market Researcher alone keeps memos unreviewed and gives no verdict', () => {
        const ideas = read(
            join(fixture('market-researcher'), '.agents/ideas.md'),
        );
        assert.ok(ideas.includes('No evidence-review role is installed'));
        assert.ok(ideas.includes('No role that judges ideas is installed'));
        assert.ok(!ideas.includes('## Business plan'));
    });
    it('without venture roles the idea command says how to add them', () => {
        const dir = fixture('engineering');
        assert.ok(
            grep(
                join(dir, '.agents/ideas.md'),
                'No research role is installed',
            ),
        );
        assert.ok(!grep(join(dir, '.agents/dispatcher.md'), '### Ideas'));
        assert.ok(
            grep(
                join(dir, '.agents/dispatcher.md'),
                'Where does work come from',
            ),
        );
    });

    refused(
        'the Evidence Reviewer without the Market Researcher',
        'Missing roles: evidence-reviewer needs market-researcher',
        'evidence-reviewer',
    );
    refused(
        'the Venture Planner without the Evidence Reviewer',
        'Missing roles: venture-planner needs evidence-reviewer',
        'market-researcher,venture-planner',
    );
});
