import assert from 'node:assert/strict';
import {
    existsSync,
    mkdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { TICKET_COMMANDS, TICKET_FILES } from '../helpers/catalogue.ts';
import {
    append,
    has,
    lines,
    manifestMatches,
    read,
    snapshot,
} from '../helpers/fs.ts';
import { inst, project, type Run } from '../helpers/run.ts';

const WORKFLOW = '.memory/workflow.md';
const ALL_PATHS = [...TICKET_FILES, ...TICKET_COMMANDS];
const REMOVED = 'not used without a ticket source';

const succeeds = (dir: string, ...args: string[]): Run => {
    const r = inst('--project', dir, ...args);
    assert.equal(r.status, 0, r.out);
    return r;
};

function installed(name: string, ...args: string[]): string {
    const dir = project(name);
    succeeds(dir, '--roles', 'engineering', ...args);
    return dir;
}

function setSource(dir: string, source: string): void {
    const path = join(dir, WORKFLOW);
    writeFileSync(
        path,
        read(path).replace(/^- Source: .*$/m, `- Source: ${source}`),
    );
}

const listed = (dir: string, file: string) =>
    lines(read(join(dir, '.agents/shield.manifest'))).some((l) =>
        l.endsWith(`  ${file}`),
    );

function assertOn(dir: string, r: Run): void {
    for (const f of ALL_PATHS) {
        assert.ok(has(r.stdout, `  added     ${f}`), `${f}\n${r.out}`);
        assert.ok(listed(dir, f), f);
    }
    assert.ok(manifestMatches(dir));
}

describe('Turning tickets on', () => {
    for (const [name, args] of [
        ['--update', ['--update']],
        ['--add-roles', ['--add-roles', 'product-owner']],
    ] satisfies [string, string[]][]) {
        it(`setting a source and running ${name} adds the ticket files`, () => {
            const dir = installed(`on${name}`);
            setSource(dir, 'local');
            const workflow = read(join(dir, WORKFLOW));
            assertOn(dir, succeeds(dir, ...args));
            assert.equal(read(join(dir, WORKFLOW)), workflow);
            assert.ok(has(succeeds(dir, '--update').out, 'Already up to date'));
        });
    }
    it('--update --tickets local recreates a deleted workflow.md', () => {
        const dir = installed('on-recreated');
        const before = read(join(dir, WORKFLOW));
        rmSync(join(dir, WORKFLOW));
        const r = succeeds(dir, '--update', '--tickets', 'local');
        assertOn(dir, r);
        assert.ok(has(r.stdout, `  created   ${WORKFLOW}`));
        assert.equal(
            read(join(dir, WORKFLOW)),
            before.replace('- Source: none', '- Source: local'),
        );
    });
});

describe('Turning tickets off', () => {
    const dir = project('off');
    it('removes the unedited ticket files, saying why', () => {
        succeeds(dir, '--roles', 'engineering', '--tickets', 'local');
        mkdirSync(join(dir, '.tickets'));
        writeFileSync(join(dir, '.tickets/T-1.md'), '# Mine\n');
        setSource(dir, 'none');
        const kept = [
            snapshot(join(dir, '.tickets')),
            read(join(dir, WORKFLOW)),
        ];
        const r = succeeds(dir, '--update');
        for (const f of ALL_PATHS) {
            assert.ok(has(r.stdout, `  removed   ${f} (${REMOVED})`), r.out);
            assert.ok(!existsSync(join(dir, f)), f);
            assert.ok(!listed(dir, f), f);
        }
        assert.ok(!existsSync(join(dir, '.agents/templates')));
        assert.ok(manifestMatches(dir));
        assert.deepEqual(
            [snapshot(join(dir, '.tickets')), read(join(dir, WORKFLOW))],
            kept,
        );
    });
    it('repeating the update changes nothing', () =>
        assert.ok(has(succeeds(dir, '--update').out, 'Already up to date')));

    it('keeps an edited one, with a notice, and drops it from the manifest', () => {
        const P = installed('off-edited', '--tickets', 'local');
        const edited = ['.agents/tickets.md', ...TICKET_COMMANDS];
        for (const f of edited) append(join(P, f), 'Mine.\n');
        const before = edited.map((f) => readFileSync(join(P, f), 'utf8'));
        setSource(P, 'none');
        const out = succeeds(P, '--update').stdout;
        for (const f of edited) {
            assert.ok(
                has(
                    out,
                    `  kept      ${f} (you edited it; ${REMOVED}, so delete it when ready)`,
                ),
                out,
            );
            assert.ok(!listed(P, f), f);
        }
        assert.deepEqual(
            edited.map((f) => read(join(P, f))),
            before,
        );
        assert.ok(!existsSync(join(P, '.agents/templates')));
    });

    it('keeps a file that an edited, kept file still names', () => {
        const P = installed('off-carried', '--tickets', 'local');
        append(join(P, '.agents/dispatcher.md'), 'Mine.\n');
        setSource(P, 'none');
        const out = succeeds(P, '--update').stdout;
        assert.ok(
            has(
                out,
                "  kept      .agents/tickets.md (shield no longer ships it, but your edited .agents/dispatcher.md still reads it. Merge shield's new version of that file, and the next update removes this one)",
            ),
            out,
        );
        assert.ok(listed(P, '.agents/tickets.md'));
        assert.ok(existsSync(join(P, '.agents/dispatcher.md.shield-new')));
    });

    it('a dropped role or tool keeps its own note', () => {
        const P = installed('off-notes', '--tickets', 'local');
        const out = succeeds(P, '--update', '--tools', 'claude').stdout;
        assert.ok(
            has(
                out,
                `  removed   ${TICKET_COMMANDS[1]} (no longer part of shield for these tools and roles)`,
            ),
            out,
        );
        setSource(P, 'none');
        const roles = succeeds(P, '--update', '--roles', 'developer').stdout;
        assert.ok(
            has(
                roles,
                '  removed   .claude/skills/shield-plan/SKILL.md (no longer part of shield for these tools and roles)',
            ),
            roles,
        );
        assert.ok(
            has(roles, `  removed   ${TICKET_COMMANDS[0]} (${REMOVED})`),
            roles,
        );
    });
});
