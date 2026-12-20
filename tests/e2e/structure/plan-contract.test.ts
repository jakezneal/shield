import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { agentSource } from '../helpers/catalogue.ts';
import { lines, read } from '../helpers/fs.ts';
import { ROOT } from '../helpers/run.ts';

const source = (file: string): string => read(join(ROOT, file));
const agent = (role: string): string => source(agentSource(role));

// a space in the path, so that an unquoted command fails
const scratch = mkdtempSync(join(tmpdir(), 'plan contract '));
after(() => rmSync(scratch, { recursive: true, force: true }));

function planHeadings(): string[] {
    const section = agent('architect').split('## 5. Write the plan')[1] ?? '';
    const block = section.split('```')[1] ?? '';
    const names = lines(block)
        .filter((l) => l.startsWith('## '))
        .map((l) =>
            l
                .slice(3)
                .split(/\s{2,}/)[0]!
                .trim(),
        );
    // a section may have one line per marker variant
    return [...new Set(names)];
}

function command(role: string, start: string): string {
    const found = [...agent(role).matchAll(/`(sed [^`]*)`/g)]
        .map((m) => m[1]!)
        .find((c) => c.startsWith(start));
    assert.ok(found, `${role} has no ${start} command`);
    return found;
}

function runOn(template: string, body: string, heading = ''): string {
    const file = join(scratch, 'sample.md');
    writeFileSync(file, body);
    assert.match(template, /"[^"]+"$/);
    const filled = template
        .replace('<heading>', heading)
        .replace(/"[^"]+"$/, `"${file}"`);
    const r = spawnSync('sh', ['-c', filled], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
}

describe('Plan contract', () => {
    it('puts the contract first and Background last in the plan template', () => {
        assert.deepEqual(planHeadings(), [
            'Outcome',
            'Acceptance criteria',
            'Steps',
            'Test plan',
            'Verification',
            'Risks and rollback',
            'Scenario',
            'Team',
            'Design',
            'Skills',
            'Out of scope',
            'Background',
        ]);
        assert.doesNotMatch(
            agent('architect'),
            /^## (Context inspected|Approach|Decisions and assumptions)/m,
        );
    });

    it('tells the Architect to copy ticket criteria and what Background may hold', () => {
        assert.ok(agent('architect').includes('word for word'));
        assert.ok(
            agent('architect').includes(
                'no other line starts with `## Background`',
            ),
        );
    });

    it('scopes what the Tester reads', () => {
        const text = agent('tester');
        for (const phrase of [
            "sed '/^## Background/q'",
            '## Notes for the Tester',
            '## Concerns and gaps',
        ])
            assert.ok(text.includes(phrase), phrase);
        assert.ok(!text.includes('the latest develop and review reports'));
    });

    it('scopes what a fix-round Developer reads', () => {
        assert.ok(
            lines(agent('developer')).some(
                (l) =>
                    l.startsWith('- Fix rounds:') &&
                    l.includes('## Findings') &&
                    l.includes('those findings cite'),
            ),
        );
    });

    it('keeps the Reviewer on the whole plan', () =>
        assert.ok(agent('reviewer').includes('Background included')));

    it('names the reports in fix briefs and the section in findings', () => {
        const handoffs = source('.agents/handoffs.md');
        assert.ok(handoffs.includes('the reports that hold them'));
        assert.ok(handoffs.includes('the AC or plan section it concerns'));
        assert.ok(
            source('.agents/dispatcher.md').includes(
                'the reports that hold them',
            ),
        );
    });
});

describe('Plan read commands', () => {
    const plan = '## Outcome\none\n## Background\n### Approach\ntwo\n';

    it('prints a plan up to and including the Background heading', () =>
        assert.equal(
            runOn(command('tester', "sed '/"), plan),
            '## Outcome\none\n## Background\n',
        ));

    it('prints a whole plan that has no Background', () => {
        const old = '## Outcome\none\n## Approach\ntwo\n';
        assert.equal(runOn(command('tester', "sed '/"), old), old);
    });

    for (const role of ['tester', 'developer']) {
        const section = (): string => command(role, 'sed -n');

        it(`${role}: prints one section and the next heading line`, () =>
            assert.equal(
                runOn(
                    section(),
                    '## Summary\na\n## Concerns and gaps\nb\n### Detail\nc\n## Git status\nd\n',
                    'Concerns and gaps',
                ),
                '## Concerns and gaps\nb\n### Detail\nc\n## Git status\n',
            ));

        it(`${role}: prints a last section to the end of the file`, () =>
            assert.equal(
                runOn(
                    section(),
                    '## Summary\na\n## Concerns and gaps\nb\nc\n',
                    'Concerns and gaps',
                ),
                '## Concerns and gaps\nb\nc\n',
            ));
    }
});
