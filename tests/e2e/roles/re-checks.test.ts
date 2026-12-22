import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture } from '../helpers/docs.ts';
import { read } from '../helpers/fs.ts';
import { project } from '../helpers/run.ts';

const file = (roles: string, path: string) => read(join(fixture(roles), path));
const dispatcher = (roles: string) => file(roles, '.agents/dispatcher.md');

describe('Fix-round checks', () => {
    it('the snapshot command holds new, changed and deleted files and leaves git alone', () => {
        const command = dispatcher('engineering').match(
            /`(\(export GIT_INDEX_FILE.*?\))` and add the ID/,
        )?.[1];
        assert.ok(command);
        const dir = project('snapshot');
        const sh = (line: string) =>
            execFileSync('sh', ['-c', line], {
                cwd: dir,
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'ignore'],
            }).trim();
        const put = (name: string, text: string) =>
            writeFileSync(join(dir, name), text);
        sh('git init -q');
        put('.gitignore', '.shield/\n');
        put('changed', 'one\n');
        put('deleted', 'one\n');
        sh(
            'git add -A && git -c user.email=t@example.com -c user.name=t commit -qm base',
        );
        mkdirSync(join(dir, '.shield'));
        mkdirSync(join(dir, '.tickets'));
        put('.shield/run', 'x\n');
        put('.tickets/queue', 'x\n');
        put('new', 'one\n');
        const status = sh('git status --porcelain');
        const first = sh(command);
        assert.match(first, /^[0-9a-f]{40,64}$/);
        assert.equal(sh('git status --porcelain'), status);
        put('changed', 'two\n');
        put('new', 'two\n');
        put('later', 'unrelated\n');
        rmSync(join(dir, 'deleted'));
        assert.equal(
            sh(`git diff --name-status ${first} ${sh(command)}`),
            'M\tchanged\nD\tdeleted\nA\tlater\nM\tnew',
        );
        assert.equal(
            sh(`git ls-tree -r --name-only ${first}`),
            '.gitignore\nchanged\ndeleted\nnew',
        );
    });

    it('a later review covers what changed since the last snapshot', () => {
        const reviewer = file(
            'engineering',
            '.claude/agents/shield-reviewer.md',
        );
        assert.ok(reviewer.includes('`git diff <last> <current>`'));
        assert.ok(
            reviewer.includes('the last review skipped stage 2, review the'),
        );
        assert.ok(!dispatcher('architect,tester').includes('Review snapshot'));
    });

    it('later reviews use the usual model row, not the scenario row', () => {
        const rule = 'its usual row for the reviews after it';
        assert.ok(dispatcher('engineering').includes(rule));
        assert.ok(
            file('engineering', '.agents/models.md').includes(
                'later reviews cover only what changed since, and use its row above',
            ),
        );
        for (const roles of ['architect,developer,tester', 'reviewer'])
            assert.ok(!dispatcher(roles).includes(rule), roles);
    });

    it('review and test run together only in fix rounds, with both roles', () => {
        const together = 'dispatch the Reviewer and the Tester together';
        assert.ok(
            dispatcher('engineering').includes(`In a fix round, ${together}`),
        );
        for (const roles of ['architect,developer,reviewer', 'tester'])
            assert.ok(!dispatcher(roles).includes(together), roles);
        assert.match(
            file('engineering', '.claude/skills/shield/SKILL.md'),
            /except a team run's streams and a fix round's review and test/,
        );
    });

    it('minor findings wait for wrap-up and go to the backlog on a yes', () => {
        const text = read(
            join(
                fixture('engineering', undefined, 'local'),
                '.agents/dispatcher.md',
            ),
        );
        assert.ok(text.includes('`minor` findings never start a round'));
        assert.ok(text.includes('**Follow-ups** in `.agents/tickets.md`'));
        const tickets = read(
            join(
                fixture('engineering', undefined, 'local'),
                '.agents/tickets.md',
            ),
        );
        assert.ok(tickets.includes('### Follow-ups'));
        assert.ok(tickets.includes('on a yes save it under Backlog'));
    });
});

describe('Worktrees', () => {
    it('a run can have one, chosen at plan approval', () => {
        const text = dispatcher('engineering');
        assert.ok(text.includes('### Worktrees'));
        assert.ok(text.includes('Keep one worktree for the whole run'));
        assert.ok(text.includes('never `--force`'));
        assert.ok(
            file('engineering', '.agents/handoffs.md').includes(
                'If the brief gives a working tree',
            ),
        );
    });
    it('without an Architect nothing mentions them', () => {
        for (const path of ['.agents/dispatcher.md', '.agents/handoffs.md'])
            assert.doesNotMatch(
                file('developer,reviewer,tester', path),
                /worktree/i,
                path,
            );
    });
});
