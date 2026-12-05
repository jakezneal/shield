import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fixture } from '../helpers/docs.ts';
import { agentSource } from '../helpers/catalogue.ts';
import { lines, read } from '../helpers/fs.ts';
import { ROOT, SH } from '../helpers/run.ts';

const source = (file: string): string => read(join(ROOT, file));
const agent = (role: string): string => source(agentSource(role));

// a space in the path, so that an unquoted command fails
const scratch = mkdtempSync(join(tmpdir(), 'evidence logs '));
after(() => rmSync(scratch, { recursive: true, force: true }));

function line(text: string, start: string): string {
    const found = lines(text).filter((l) => l.startsWith(start));
    assert.equal(found.length, 1, `one line starting ${start}`);
    return found[0]!;
}

function includesAll(text: string, phrases: string[]): void {
    for (const phrase of phrases) assert.ok(text.includes(phrase), phrase);
}

const logged = [
    { role: 'developer', report: '## Checks run' },
    { role: 'tester', report: '## Commands run' },
];

describe('Command logs', () => {
    for (const { role, report } of logged) {
        it(`${role}: the log command keeps the output and prints the exit code`, () => {
            const found = [...agent(role).matchAll(/`(mkdir -p [^`]*)`/g)];
            assert.equal(found.length, 1);
            const folder = join(scratch, `${role} run`);
            const filled = found[0]![1]!
                .replaceAll('<run folder>', folder)
                .replaceAll('<round>', '0')
                .replaceAll('<n>', '1')
                .replaceAll('<command>', "( printf 'line\\n'; exit 3 )");
            const r = spawnSync(SH, ['-c', filled], { encoding: 'utf8' });
            assert.equal(r.status, 0, r.stderr);
            assert.equal(r.stdout, 'exit 3\n');
            assert.equal(
                read(join(folder, 'logs', `${role}-0-1.log`)),
                'line\n',
            );
        });

        it(`${role}: reports the result and the log path, not the output`, () => {
            includesAll(line(agent(role), report), [
                'exit code',
                'pass and fail counts',
                'up to 20 failure lines',
                'log path',
            ]);
            includesAll(agent(role), [
                `<run folder>/logs/${role}-<round>-<n>.log`,
            ]);
        });
    }

    it('allows the writes under the logs folder only', () => {
        const handoffs = source('.agents/handoffs.md');
        includesAll(handoffs, [
            'logs/<role>-<round>-<n>.log',
            'Do not edit anything in `.shield/`, apart from the command logs described under Run folder',
        ]);
        includesAll(source('.agents/dispatcher.md'), [
            'command logs, which roles write to `<run folder>/logs/`',
        ]);
    });

    it("keeps the Tester's evidence rules, and rules out another role's log", () => {
        const all = lines(agent('tester'));
        for (const rule of [
            '- Every result you report must come from a command you ran yourself in this context.',
            "- **Fresh evidence only.** Every result must come from a command you ran in this context. Never copy results from another role's report.",
        ])
            assert.ok(all.includes(rule), rule);
        includesAll(agent('tester'), ["another role's log never is"]);
    });

    it('never tells a role to remove its own logs', () => {
        const developer = line(agent('developer'), 'Before reporting, run');
        assert.doesNotMatch(developer, /such as[^.]*\blogs\b/);
        includesAll(developer, ['Keep your logs in `<run folder>/logs/`']);
        includesAll(line(agent('developer'), '- Never edit files in'), [
            'apart from your command logs in `<run folder>/logs/`',
        ]);
        includesAll(line(agent('tester'), '- Never edit source or test'), [
            'apart from your logs in `<run folder>/logs/`',
        ]);
    });

    it('installs the logs text only with a role that writes logs', () => {
        for (const roles of ['all', 'reviewer', 'architect']) {
            const dir = fixture(roles);
            for (const file of ['handoffs', 'dispatcher', 'README'])
                assert.equal(
                    read(join(dir, `.agents/${file}.md`)).includes('logs/'),
                    roles === 'all',
                    `${roles}: ${file}`,
                );
        }
    });
});

describe("The Reviewer's file list", () => {
    it('starts from the changed files and reads diffs by area', () => {
        const text = agent('reviewer');
        includesAll(text, [
            'git diff --stat <base commit>',
            'git status --short --untracked-files=all',
            'by area',
            'git diff <base commit> -- <paths>',
            'lockfiles',
            'generated files',
            'unless the plan touches them',
            'every changed source file',
        ]);
        assert.ok(!text.includes('to see every modified file'));
    });

    it('lists the files not read line by line as residual risk', () =>
        includesAll(line(agent('reviewer'), '## Residual risk'), [
            'lockfiles and generated files',
            'did not read line by line',
        ]));
});

describe('Mechanical fields', () => {
    it('are copied from the command that produced them', () =>
        includesAll(source('.agents/handoffs.md'), [
            'changed paths, git status, exit codes and test counts from the output of the command that produced them',
            'never write them from memory',
        ]));

    it("takes the Developer's changed paths from Git status", () =>
        includesAll(line(agent('developer'), '## Files changed'), [
            'by file or area',
            'paths are in Git status',
            'without git',
        ]));

    for (const roles of ['all', 'architect,reviewer,tester']) {
        it(`takes What changed in the summary from git: ${roles}`, () => {
            const dispatcher = read(
                join(fixture(roles), '.agents/dispatcher.md'),
            );
            includesAll(line(dispatcher, '   - **What changed**'), [
                'git diff --stat <base commit>',
                'git status --short --untracked-files=all',
            ]);
        });
    }
});

describe('Fix-round self-check', () => {
    it('covers only the criteria the findings cite', () => {
        includesAll(line(agent('developer'), 'Round 0: compare your diff'), [
            'fix rounds: with the ones your findings cite',
        ]);
        includesAll(line(agent('developer'), '## Acceptance criteria'), [
            'fix rounds: only those your findings cite',
        ]);
    });
});
