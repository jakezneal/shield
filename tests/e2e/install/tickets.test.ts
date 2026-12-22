import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { TICKET_COMMANDS, TICKET_FILES } from '../helpers/catalogue.ts';
import { fixture } from '../helpers/docs.ts';
import { has, isFile, lines, read, sha256 } from '../helpers/fs.ts';
import { inst, instDefault, project, type Run } from '../helpers/run.ts';

const WORKFLOW = '.memory/workflow.md';
const RECORD = '.memory/templates/memory-record.md';
const UNKNOWN =
    "warning: .memory/workflow.md's Source isn't none, local, jira or github, so shield treats it as none and doesn't install the ticket files.";
const UNUSED_BOARD =
    "warning: .tickets/ exists, but .memory/workflow.md doesn't set Source: local, so shield won't use it. To use it, set Source: local and rerun with --update.";
const ALL_PATHS = [...TICKET_FILES, ...TICKET_COMMANDS];

const manifest = (dir: string) =>
    lines(read(join(dir, '.agents/shield.manifest')));
const installed = (dir: string) =>
    ALL_PATHS.filter((f) => existsSync(join(dir, f)));

function recorded(dir: string, file: string): boolean {
    return manifest(dir).includes(`${sha256(join(dir, file))}  ${file}`);
}

/** Installs the Developer over a workflow.md with this text. */
function over(name: string, workflow: string, ...args: string[]) {
    const dir = project(name);
    mkdirSync(join(dir, '.memory'));
    writeFileSync(join(dir, WORKFLOW), workflow);
    const r = inst('--project', dir, '--roles', 'developer', ...args);
    assert.equal(r.status, 0, r.out);
    assert.equal(read(join(dir, WORKFLOW)), workflow);
    return { dir, r };
}

describe('Ticket files are off by default', () => {
    it('--roles all installs and lists none of them', () => {
        const dir = fixture('all');
        assert.deepEqual(installed(dir), []);
        assert.ok(!existsSync(join(dir, '.agents/templates')));
        for (const f of ALL_PATHS)
            assert.ok(!manifest(dir).some((l) => l.endsWith(`  ${f}`)), f);
        assert.ok(has(read(join(dir, WORKFLOW)), /^- Source: none$/));
    });
});

describe('--tickets on a fresh install', () => {
    for (const source of ['local', 'jira', 'github']) {
        for (const [tools, commands] of [
            ['claude', [TICKET_COMMANDS[0]!]],
            ['codex', [TICKET_COMMANDS[1]!]],
            ['cursor', [TICKET_COMMANDS[1]!]],
            ['claude,codex', TICKET_COMMANDS],
        ] satisfies [string, string[]][]) {
            it(`${source} with ${tools} installs the ticket files for its tools`, () => {
                const dir = fixture('engineering', tools, source);
                const wanted = [...TICKET_FILES, ...commands];
                assert.deepEqual(installed(dir), wanted);
                for (const f of wanted) assert.ok(recorded(dir, f), f);
            });
        }
        it(`${source} changes only the Source line of workflow.md`, () => {
            const plain = lines(read(join(fixture('all'), WORKFLOW)));
            const set = lines(
                read(join(fixture('all', undefined, source), WORKFLOW)),
            );
            assert.equal(set.length, plain.length);
            assert.deepEqual(
                set.filter((l, i) => l !== plain[i]),
                [`- Source: ${source}`],
            );
        });
    }
    it('none installs what no option does', () =>
        assert.deepEqual(
            manifest(fixture('all', undefined, 'none')),
            manifest(fixture('all')),
        ));
    it('--tickets=local is the same option', () => {
        const dir = project('tickets-equals');
        const r = inst(
            '--project',
            dir,
            '--roles',
            'developer',
            '--tickets=local',
        );
        assert.equal(r.status, 0, r.out);
        assert.deepEqual(installed(dir), ALL_PATHS);
    });
});

describe('An existing workflow.md decides', () => {
    for (const [title, workflow, on] of [
        ['local', '- Source: local\n', true],
        ['jira with spaces and a capital', '- Source:  Jira \n', true],
        ['github', '- Source: github\n', true],
        ['github in its own capitals', '- Source: GitHub \n', true],
        ['local with carriage returns', '- Source: local\r\n', true],
        ['none', '- Source: none\n', false],
        ['an empty value', '- Source:\n', false],
        ['no Source line', '# Workflow\n', false],
    ] satisfies [string, string, boolean][]) {
        it(`${title} turns them ${on ? 'on' : 'off'}, with no warning`, () => {
            const { dir, r } = over(
                `existing-${title.replaceAll(' ', '-')}`,
                workflow,
            );
            assert.deepEqual(installed(dir), on ? ALL_PATHS : []);
            assert.equal(r.stderr, '');
        });
    }
    it('any other value turns them off, with a warning that never repeats it', () => {
        const { dir, r } = over('existing-unknown', '- Source: linear-xyz\n');
        assert.deepEqual(installed(dir), []);
        assert.equal(r.stderr, `${UNKNOWN}\n`);
        assert.ok(!has(r.out, /linear-xyz/i));
    });
    it('--tickets that agrees with it is accepted', () => {
        const { dir } = over(
            'existing-agrees',
            '- Source: Local\n',
            '--tickets',
            'local',
        );
        assert.deepEqual(installed(dir), ALL_PATHS);
        const none = over(
            'existing-agrees-none',
            '- Source:\n',
            '--tickets',
            'none',
        );
        assert.deepEqual(installed(none.dir), []);
    });
});

describe('A .tickets/ folder without local tickets', () => {
    const withBoard = (name: string, workflow: string) => {
        const dir = project(name);
        mkdirSync(join(dir, '.memory'));
        mkdirSync(join(dir, '.tickets'));
        writeFileSync(join(dir, WORKFLOW), workflow);
        return dir;
    };
    const run = (dir: string, ...args: string[]): Run => {
        const r = inst('--project', dir, ...args);
        assert.equal(r.status, 0, r.out);
        return r;
    };
    for (const source of ['none', 'jira', 'github']) {
        it(`warns on dry run, install and update with ${source}`, () => {
            const dir = withBoard(`board-${source}`, `- Source: ${source}\n`);
            for (const args of [
                ['--roles', 'developer', '--dry-run'],
                ['--roles', 'developer'],
                ['--update'],
                ['--update', '--dry-run'],
            ])
                assert.equal(
                    run(dir, ...args).stderr,
                    `${UNUSED_BOARD}\n`,
                    args.join(' '),
                );
        });
    }
    it('says nothing with local', () => {
        const dir = withBoard('board-local', '- Source: local\n');
        assert.equal(run(dir, '--roles', 'developer').stderr, '');
        assert.equal(run(dir, '--update').stderr, '');
    });
    it('says nothing on uninstall', () => {
        const dir = withBoard('board-uninstall', '- Source: none\n');
        run(dir, '--roles', 'developer');
        assert.equal(run(dir, '--uninstall').stderr, '');
    });
});

describe('--tickets with --dry-run', () => {
    it('reports the files and writes nothing', () => {
        const dir = project('tickets-dry');
        const r = inst(
            '--project',
            dir,
            '--roles',
            'engineering',
            '--dry-run',
            '--tickets',
            'local',
        );
        assert.equal(r.status, 0, r.out);
        for (const f of ALL_PATHS)
            assert.ok(has(r.stdout, `  added     ${f}`), f);
        assert.ok(has(r.stdout, `  created   ${WORKFLOW}`));
        assert.deepEqual(readdirSync(dir), []);
    });
});

describe('The record template', () => {
    it('follows the software roles, whatever the ticket source', () => {
        assert.ok(isFile(join(fixture('engineering'), RECORD)));
        assert.ok(
            isFile(join(fixture('engineering', undefined, 'local'), RECORD)),
        );
        assert.ok(
            !existsSync(join(fixture('venture', undefined, 'local'), RECORD)),
        );
    });
});

describe('Help', () => {
    it('describes --tickets', () => {
        const help = instDefault('--help').stdout;
        assert.match(help, /^ {2}--tickets <none\|local\|jira\|github>$/m);
        assert.match(help, /^ +install only for local, jira or github\.$/m);
        assert.match(help, /ticket files/);
    });
});
