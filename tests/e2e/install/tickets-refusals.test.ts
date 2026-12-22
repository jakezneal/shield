import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { has, snapshot } from '../helpers/fs.ts';
import {
    inst,
    instInteractive,
    project,
    type Run,
    withAllTools,
} from '../helpers/run.ts';

const conflict = (source: string) =>
    `error: nothing was changed. .memory/workflow.md sets a different ticket source from --tickets ${source}. Shield never edits .memory/: change its Source line yourself, or with /shield-init, then rerun.\n`;
const NEEDS = 'error: --tickets needs a source: none, local, jira or github\n';
const UNINSTALL = 'error: choose only one of --tickets and --uninstall\n';
const FRESH = ['--roles', 'developer'];

function withWorkflow(name: string, workflow: string): string {
    const dir = project(name);
    mkdirSync(join(dir, '.memory'));
    writeFileSync(join(dir, '.memory/workflow.md'), workflow);
    return dir;
}

function refuses(dir: string, error: string, run: () => Run): Run {
    const before = snapshot(dir);
    const r = run();
    assert.equal(r.status, 1, r.out);
    assert.equal(r.stderr, error);
    assert.equal(snapshot(dir), before);
    return r;
}

describe('--tickets is refused when workflow.md says otherwise', () => {
    for (const [title, workflow, source] of [
        ['none over local', '- Source: local\n', 'none'],
        ['jira over local', '- Source: local\n', 'jira'],
        ['github over local', '- Source: local\n', 'github'],
        ['local over none', '- Source: none\n', 'local'],
        ['local over a missing Source', '# Workflow\n', 'local'],
        ['local over an empty Source', '- Source:\n', 'local'],
        ['none over an unknown Source', '- Source: linear\n', 'none'],
    ] satisfies [string, string, string][]) {
        it(`${title}, on a fresh install`, () => {
            const dir = withWorkflow(
                `conflict-${title.replaceAll(' ', '-')}`,
                workflow,
            );
            refuses(dir, conflict(source), () =>
                inst('--project', dir, ...FRESH, '--tickets', source),
            );
            assert.ok(!existsSync(join(dir, '.agents')));
        });
    }

    it('jira over local, on an update', () => {
        const dir = project('conflict-update');
        const made = inst('--project', dir, ...FRESH, '--tickets', 'local');
        assert.equal(made.status, 0, made.out);
        for (const mode of [['--update'], ['--add-roles', 'tester']])
            refuses(dir, conflict('jira'), () =>
                inst('--project', dir, ...mode, '--tickets', 'jira'),
            );
    });

    it('before the role prompt', () => {
        const dir = withWorkflow('conflict-prompt', '- Source: none\n');
        const r = refuses(dir, conflict('local'), () =>
            instInteractive('all\n', '--project', dir, '--tickets', 'local'),
        );
        assert.equal(r.stdout, '');
    });

    it('the prompt is there without the conflict', () => {
        const dir = project('no-conflict-prompt');
        const r = instInteractive(
            'developer\n\n',
            '--project',
            dir,
            '--tickets',
            'local',
            '--dry-run',
        );
        assert.ok(has(r.stdout, 'product-manager'), r.out);
    });
});

describe('--tickets is refused', () => {
    const dir = project('refused');
    it('with --uninstall, in either order', () => {
        const made = inst('--project', dir, ...FRESH);
        assert.equal(made.status, 0, made.out);
        for (const args of [
            ['--tickets', 'none', '--uninstall'],
            ['--uninstall', '--tickets', 'none'],
            ['--uninstall', '--tickets=local'],
        ])
            refuses(dir, UNINSTALL, () => inst('--project', dir, ...args));
    });

    const empty = project('refused-empty');
    it('with an unknown source', () => {
        for (const args of [['--tickets', 'linear'], ['--tickets=linear']])
            refuses(
                empty,
                'error: unknown ticket source in --tickets: linear (choose from none, local, jira, github)\n',
                () => inst('--project', empty, ...FRESH, ...args),
            );
    });
    it('without a source', () => {
        for (const args of [['--tickets'], ['--tickets='], ['--tickets', '']])
            refuses(empty, NEEDS, () =>
                inst('--project', empty, ...withAllTools([...FRESH, ...args])),
            );
    });
});
