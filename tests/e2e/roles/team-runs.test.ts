import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture } from '../helpers/docs.ts';
import { read } from '../helpers/fs.ts';

const file = (roles: string, path: string, tools = 'claude') =>
    read(join(fixture(roles, tools), path));

describe('Team runs', () => {
    it('the Architect plans a team only with a Developer', () => {
        const withDev = file(
            'engineering',
            '.claude/agents/shield-architect.md',
        );
        assert.ok(withDev.includes('## Team '));
        assert.ok(withDev.includes('belongs to exactly one stream'));
        const alone = file(
            'architect,reviewer,tester',
            '.claude/agents/shield-architect.md',
        );
        assert.ok(!alone.includes('## Team'));
        assert.ok(!alone.includes('`solo`'));
    });

    it('the Dispatcher runs streams with an Architect and a Developer', () => {
        const text = file('engineering', '.agents/dispatcher.md');
        assert.ok(text.includes('### Team runs'));
        assert.ok(text.includes('`Team: solo`'));
        assert.ok(text.includes('review-<stream>-<n>.md'));
        for (const roles of ['architect,reviewer,tester', 'developer,reviewer'])
            assert.ok(
                !file(roles, '.agents/dispatcher.md').includes('Team'),
                roles,
            );
    });

    it('without a Reviewer a stream finishes when its build is done', () => {
        const text = file(
            'architect,developer,tester',
            '.agents/dispatcher.md',
        );
        assert.ok(
            text.includes('A stream is finished when its Developer is done.'),
        );
        assert.ok(!text.includes('review-<stream>'));
    });

    it('each building and checking role scopes itself to a stream', () => {
        for (const role of ['developer', 'reviewer', 'tester'])
            assert.ok(
                file(
                    'engineering',
                    `.claude/agents/shield-${role}.md`,
                ).includes('stream'),
                role,
            );
        assert.ok(
            file('engineering', '.claude/agents/shield-developer.md').includes(
                'developer-<stream>-<round>-<n>.log',
            ),
        );
    });

    it('names the stream in reports and keeps limits per stream', () => {
        const text = file('engineering', '.agents/handoffs.md');
        assert.ok(text.includes('`Stream: <id>`'));
        assert.ok(text.includes('the limits apply to each stream'));
        assert.ok(
            !file('developer,reviewer', '.agents/handoffs.md').includes(
                'Stream',
            ),
        );
    });

    it('runs streams in parallel only in Claude Code', () => {
        const all = file(
            'engineering',
            '.claude/skills/shield/SKILL.md',
            'claude,codex,cursor',
        );
        assert.match(all, /except a team run's streams/);
        const shared = file(
            'engineering',
            '.agents/skills/shield/SKILL.md',
            'claude,codex,cursor',
        );
        assert.equal(
            shared.match(/run a team run's streams one after another/g)?.length,
            2,
        );
    });
});
