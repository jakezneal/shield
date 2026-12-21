import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture } from '../helpers/docs.ts';
import {
    append,
    has,
    isDir,
    isFile,
    lines,
    manifestMatches,
    read,
    sha256,
} from '../helpers/fs.ts';
import {
    fakeSource,
    inst,
    instFrom,
    project,
    type Run,
    work,
} from '../helpers/run.ts';

const MANIFEST = '.agents/shield.manifest';
const GROUPS = [
    {
        role: 'market-researcher',
        set: 'venture',
        docs: ['ideas.md'],
        command: 'shield-idea',
    },
    {
        role: 'job-scout',
        set: 'career',
        docs: ['jobs.md', 'job-sources.md'],
        command: 'shield-jobs',
    },
    {
        role: 'marketing-strategist',
        set: 'marketing',
        docs: ['marketing.md'],
        command: 'shield-market',
    },
    {
        role: 'lead-researcher',
        set: 'sales',
        docs: ['sales.md'],
        command: 'shield-sales',
    },
    {
        role: 'social-strategist',
        set: 'social',
        docs: ['social.md'],
        command: 'shield-social',
    },
    {
        role: 'legal-analyst',
        set: 'legal',
        docs: ['legal.md'],
        command: 'shield-legal',
    },
];
const SCRIPTS = [
    ['.agents/scripts/shield-jobs.mjs', ['job-scout']],
    ['.agents/scripts/shield-site-check.mjs', ['technical-auditor']],
    [
        '.agents/scripts/shield-backlog.mjs',
        ['lead-researcher', 'product-manager'],
    ],
    ['.agents/scripts/shield-docs.mjs', ['legal-analyst']],
] satisfies [string, string[]][];
const SOFTWARE = [
    ['shield', ['architect', 'reviewer', 'tester']],
    ['shield-plan', ['architect']],
    ['shield-review', ['reviewer', 'tester']],
] satisfies [string, string[]][];
const ALWAYS = [
    '.agents/tickets.md',
    '.agents/templates/queue.md',
    '.agents/templates/ticket.md',
    '.claude/hooks/shield-save-report.mjs',
    ...['shield-init', 'shield-ticket'].flatMap(copies),
];

function copies(command: string): string[] {
    return [
        `.claude/skills/${command}/SKILL.md`,
        `.agents/skills/${command}/SKILL.md`,
    ];
}

function groupFiles(group: (typeof GROUPS)[number]): string[] {
    return [...group.docs.map((d) => `.agents/${d}`), ...copies(group.command)];
}

const isIn = (dir: string, file: string) => isFile(join(dir, file));

function manifestLists(dir: string, file: string): boolean {
    return lines(read(join(dir, MANIFEST))).some(
        (l) => l === `${sha256(join(dir, file))}  ${file}`,
    );
}

const succeeds = (dir: string, ...args: string[]): Run => {
    const r = inst('--project', dir, ...args);
    assert.equal(r.status, 0, r.out);
    return r;
};

describe('Group procedures and commands install with their roles', () => {
    it('an engineering install has no group procedures or commands', () => {
        const dir = fixture('engineering');
        for (const group of GROUPS)
            for (const f of groupFiles(group))
                assert.ok(!isIn(dir, f), `${f} is installed`);
    });
    it('an engineering install keeps the software commands, ticket files and hook', () => {
        const dir = fixture('engineering');
        for (const f of [...ALWAYS, ...SOFTWARE.flatMap(([c]) => copies(c))])
            assert.ok(isIn(dir, f), `${f} is missing`);
    });

    for (const group of GROUPS) {
        it(`${group.set} installs ${group.command} and its procedures`, () => {
            const dir = fixture(group.set);
            for (const f of groupFiles(group))
                assert.ok(isIn(dir, f), `${f} is missing`);
            for (const other of GROUPS.filter((g) => g !== group))
                for (const f of groupFiles(other))
                    assert.ok(!isIn(dir, f), `${f} is installed`);
        });
    }
    it('the Claude Code copies follow the claude tool', () => {
        const dir = fixture('venture', 'claude');
        assert.ok(isIn(dir, '.claude/skills/shield-idea/SKILL.md'));
        assert.ok(isIn(dir, '.agents/ideas.md'));
        assert.ok(!isDir(join(dir, '.agents/skills')));
    });
    it('the shared copies follow the codex tool', () => {
        const dir = fixture('venture', 'codex');
        assert.ok(isIn(dir, '.agents/skills/shield-idea/SKILL.md'));
        assert.ok(isIn(dir, '.agents/ideas.md'));
        assert.ok(!isDir(join(dir, '.claude/skills')));
    });

    for (const set of [
        'venture',
        'reviewer',
        'tester',
        'reviewer,tester,product-owner',
        'architect',
        'product-owner',
        'developer',
        'architect,developer,reviewer,tester',
    ]) {
        it(`${set} gets the software commands its roles use`, () => {
            const dir = fixture(set);
            const roles = set.split(',');
            for (const [command, users] of SOFTWARE) {
                const wanted = users.some((u) => roles.includes(u));
                for (const f of copies(command))
                    assert.equal(isIn(dir, f), wanted, f);
            }
            for (const f of ALWAYS) assert.ok(isIn(dir, f), `${f} is missing`);
        });
    }

    for (const set of [
        'job-scout',
        'lead-researcher,technical-auditor',
        'lead-researcher,product-manager',
        'legal-analyst',
        'engineering',
    ]) {
        it(`${set} gets the scripts its roles use`, () => {
            const dir = fixture(set);
            const roles = set.split(',');
            for (const [script, users] of SCRIPTS)
                assert.equal(
                    isIn(dir, script),
                    users.every((u) => roles.includes(u)),
                    script,
                );
        });
    }
});

describe('Adding and removing a group', () => {
    const dir = project('group-files-change');
    const venture = groupFiles(GROUPS[0]!);
    let r: Run;
    it('--add-roles venture adds its procedure and command', () => {
        succeeds(dir, '--roles', 'engineering');
        r = succeeds(dir, '--add-roles', 'venture');
        for (const f of venture) {
            assert.ok(has(r.stdout, `  added     ${f}`), r.out);
            assert.ok(manifestLists(dir, f), `${f} isn't in the manifest`);
        }
        assert.ok(manifestMatches(dir));
    });
    it('--update --roles engineering removes them', () => {
        r = succeeds(dir, '--update', '--roles', 'engineering');
        for (const f of venture) {
            assert.ok(
                has(
                    r.stdout,
                    `  removed   ${f} (no longer part of shield for these tools and roles)`,
                ),
                r.out,
            );
            assert.ok(!isIn(dir, f), `${f} is still there`);
        }
        assert.ok(manifestMatches(dir));
    });
    it('an edited procedure is kept, with a notice, and leaves the manifest', () => {
        succeeds(dir, '--add-roles', 'venture');
        append(join(dir, '.agents/ideas.md'), 'My note.\n');
        const before = read(join(dir, '.agents/ideas.md'));
        r = succeeds(dir, '--update', '--roles', 'engineering');
        assert.ok(
            has(
                r.stdout,
                '  kept      .agents/ideas.md (you edited it; no longer part of shield for these tools and roles, so delete it when ready)',
            ),
            r.out,
        );
        assert.equal(read(join(dir, '.agents/ideas.md')), before);
        assert.ok(!has(read(join(dir, MANIFEST)), '.agents/ideas.md'));
        for (const f of copies('shield-idea'))
            assert.ok(!isIn(dir, f), `${f} is still there`);
    });
});

describe('Only scripts install from the scripts folder', () => {
    const src = () => join(work(), 'source-stray-scripts');
    const STRAY = [
        '.agents/scripts/.DS_Store',
        '.agents/scripts/shield-jobs.mjs~',
    ];
    it('a source copy with stray files beside the scripts', () => {
        fakeSource(src());
        for (const f of STRAY) append(join(src(), f), 'stray\n');
    });
    for (const set of ['engineering', 'all']) {
        it(`--roles ${set} installs neither stray file`, () => {
            const dir = project(`stray-scripts-${set}`);
            const r = instFrom(src(), '--project', dir, '--roles', set);
            assert.equal(r.status, 0, r.out);
            const manifest = read(join(dir, MANIFEST));
            for (const f of STRAY) {
                assert.ok(!isIn(dir, f), `${f} is installed`);
                assert.ok(!has(manifest, f), `${f} is in the manifest`);
            }
            for (const [script] of SCRIPTS)
                assert.equal(isIn(dir, script), set === 'all', script);
        });
    }
});
