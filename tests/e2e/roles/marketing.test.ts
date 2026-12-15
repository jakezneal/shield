import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture, installedIn, recordedRoles } from '../helpers/docs.ts';
import { isFile, read } from '../helpers/fs.ts';
import { inst, project } from '../helpers/run.ts';
import { frontmatter } from '../helpers/text.ts';

const TOOLS = 'Read, Grep, Glob, WebFetch, WebSearch, Skill';

describe('Marketing roles', () => {
    const M = () => fixture('marketing');
    const at = (file: string) => join(M(), file);
    const strategist = () =>
        read(at('.claude/agents/shield-marketing-strategist.md'));

    it('the marketing group installs the Marketing Strategist for every tool', () =>
        assert.ok(
            installedIn(
                M(),
                'marketing-strategist',
                'seo-and-analytics-analyst',
            ),
        ));
    it('the Marketing Strategist is read-only in Cursor', () =>
        assert.equal(
            frontmatter(
                read(at('.cursor/agents/shield-marketing-strategist.md')),
                'readonly',
            ),
            'true',
        ));
    it('the Claude agent has only the read and web tools, on Opus', () => {
        assert.equal(frontmatter(strategist(), 'tools'), TOOLS);
        assert.equal(frontmatter(strategist(), 'model'), 'opus');
    });
    it('the agent contacts no one, copies no personal data and lists changes', () => {
        const text = strategist();
        assert.ok(text.includes('Never contact anyone'));
        assert.ok(text.includes('Never copy the names or contact details'));
        assert.ok(text.includes('## Changes'));
        assert.ok(text.includes('`AUDIT_READY`'));
    });
    it('the marketing procedure keeps a brief and audits, covering marketing only', () => {
        const text = read(at('.agents/marketing.md'));
        for (const heading of ['## Brief', '## Audit'])
            assert.ok(text.includes(heading), heading);
        assert.ok(
            text.includes(
                'No design role that audits websites is installed, so the audit covers marketing only',
            ),
        );
    });
    it('it installs the marketing command for every tool', () => {
        for (const file of [
            '.claude/skills/shield-market/SKILL.md',
            '.agents/skills/shield-market/SKILL.md',
        ])
            assert.ok(isFile(at(file)), file);
    });
    it('the Dispatcher points to the marketing procedure and setup to the brief', () => {
        const text = read(at('.agents/dispatcher.md'));
        assert.ok(text.includes('### Marketing'));
        assert.match(
            text,
            /^5\. Tell the user how to start with each installed command:\n {3}- Write the marketing brief with the marketing command/m,
        );
    });

    describe('with the Information Architect and UX Designer', () => {
        const S = () => fixture('information-architect,ux-designer,marketing');
        const agent = (id: string) =>
            read(join(S(), `.claude/agents/shield-${id}.md`));
        it('they install without the Architect', () => {
            assert.ok(
                installedIn(
                    S(),
                    'information-architect',
                    'ux-designer',
                    'marketing-strategist',
                    'seo-and-analytics-analyst',
                ),
            );
            assert.equal(
                recordedRoles(S()),
                'information-architect ux-designer marketing-strategist seo-and-analytics-analyst',
            );
        });
        it('both design agents audit and write no plan brief', () => {
            for (const id of ['information-architect', 'ux-designer']) {
                const text = agent(id);
                assert.ok(text.includes('## Audit mode'), id);
                assert.ok(!text.includes('## Brief format'), id);
                assert.ok(!text.includes('plan.md'), id);
                assert.ok(text.includes('Return your report as'), id);
                assert.ok(!text.includes('whatever the plan says'), id);
            }
        });
        it('the README says updates never touch the marketing folder', () =>
            assert.ok(
                read(join(S(), '.agents/README.md')).includes(
                    '| `marketing/` | Your marketing brief and audits | Never |',
                ),
            ));
        it('the audit dispatches the IA, then UX, then the Strategist', () => {
            const text = read(join(S(), '.agents/marketing.md'));
            const ia = text.indexOf('**Information Architect**');
            const ux = text.indexOf('**UX Designer**');
            const ms = text.indexOf('**Marketing Strategist**');
            assert.ok(ia !== -1 && ia < ux && ux < ms, text);
        });
        it('the marketing folder lists the design audits and no run briefs', () => {
            const text = read(join(S(), '.agents/handoffs.md'));
            assert.ok(text.includes('`audits/<nnn>-ia.md`'));
            assert.ok(text.includes('`audits/<nnn>-ux.md`'));
            assert.ok(!text.includes('| `ia.md`'));
            assert.ok(!text.includes('BRIEF_READY'));
        });
    });

    describe('without the Marketing Strategist', () => {
        const E = () => fixture('engineering,design');
        const agent = (id: string) =>
            read(join(E(), `.claude/agents/shield-${id}.md`));
        it('the design agents write plan briefs and never audit', () => {
            for (const id of ['information-architect', 'ux-designer']) {
                const text = agent(id);
                assert.ok(text.includes('## Brief format'), id);
                assert.ok(!text.includes('Audit mode'), id);
                assert.ok(!text.includes('marketing/'), id);
                assert.ok(text.includes('Return your brief as'), id);
                assert.ok(text.includes('whatever the plan says'), id);
            }
        });
        it('there is no marketing procedure', () =>
            assert.ok(!isFile(join(E(), '.agents/marketing.md'))));
        it('the Dispatcher has no marketing entry point', () =>
            assert.ok(
                !read(join(E(), '.agents/dispatcher.md')).includes(
                    '### Marketing',
                ),
            ));
    });

    it('with the Architect too, the UX Designer briefs and audits, by dispatch', () => {
        const text = read(
            join(
                fixture('architect,ux-designer,marketing'),
                '.claude/agents/shield-ux-designer.md',
            ),
        );
        assert.ok(text.includes('## Brief format'));
        assert.ok(text.includes('## Audit mode'));
        assert.ok(text.includes('The dispatch decides your mode'));
    });

    it('the UX Designer alone installs, with nothing to dispatch it', () => {
        const dir = fixture('ux-designer');
        assert.ok(installedIn(dir, 'ux-designer'));
        assert.ok(
            read(join(dir, '.claude/agents/shield-ux-designer.md')).includes(
                'No planning or marketing role is installed',
            ),
        );
    });

    it('with ideas and jobs, setup lists the marketing command last', () => {
        const text = read(
            join(fixture('venture,career,marketing'), '.agents/dispatcher.md'),
        );
        assert.match(
            text,
            /^5\. Tell the user how to start with each installed command:\n {3}- Start an idea.*\n {3}- Set up their job profile.*\n {3}- Write the marketing brief/m,
        );
    });
    it('with jobs only, setup lists the job and marketing commands', () => {
        const text = read(
            join(fixture('career,marketing'), '.agents/dispatcher.md'),
        );
        assert.match(
            text,
            /^5\. Tell the user how to start with each installed command:\n {3}- Set up their job profile.*\n {3}- Write the marketing brief/m,
        );
    });

    it('design,marketing installs without the Architect, where nothing dispatches the Designer', () => {
        const dir = fixture('design,marketing');
        assert.ok(
            read(join(dir, '.claude/agents/shield-designer.md')).includes(
                'No planning role and no drafting role for posts is installed, so nothing dispatches you.',
            ),
        );
    });

    it('browser tools from .skills/tools.md reach the Marketing Strategist', () => {
        const dir = project('marketing-tools');
        assert.equal(inst('--project', dir, '--roles', 'marketing').status, 0);
        const table = join(dir, '.skills/tools.md');
        writeFileSync(
            table,
            read(table).replace(
                '| Marketing Strategist | - |',
                '| Marketing Strategist | mcp__claude-in-chrome__get_page_text |',
            ),
        );
        assert.equal(inst('--project', dir, '--update').status, 0);
        assert.equal(
            frontmatter(
                read(
                    join(dir, '.claude/agents/shield-marketing-strategist.md'),
                ),
                'tools',
            ),
            `${TOOLS}, mcp__claude-in-chrome__get_page_text`,
        );
    });
});
