import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { ALL_ROLES, ROLES } from '../helpers/catalogue.ts';
import {
    docsMatch,
    installedIn,
    noEmptySections,
    recordedRoles,
} from '../helpers/docs.ts';
import {
    append,
    has,
    isFile,
    manifestMatches,
    read,
    sameSnapshot,
    sha256,
    snapshot,
} from '../helpers/fs.ts';
import { inst, project, type Run } from '../helpers/run.ts';

const MANIFEST = '.agents/shield.manifest';
const FOUR = ['architect', 'developer', 'reviewer', 'tester'];
const FIVE = [...FOUR, 'product-owner'];
const ALREADY =
    'note      every role given to --add-roles is already installed';

const succeeds = (dir: string, ...args: string[]): Run => {
    const r = inst('--project', dir, ...args);
    assert.equal(r.status, 0, r.out);
    return r;
};

describe('Adding roles', () => {
    const base = project('add-base');
    const at = (file: string) => join(base, file);
    let memory: string;
    let tools: string;
    let r: Run;
    it('adds a role to an installation', () => {
        succeeds(base, '--roles', FOUR.join(','));
        memory = snapshot(at('.memory'));
        tools = sha256(at('.skills/tools.md'));
        r = succeeds(base, '--add-roles', 'product-owner');
    });
    it('records the old and new roles', () =>
        assert.equal(recordedRoles(base), FIVE.join(' ')));
    it("installs exactly those roles' files", () =>
        assert.ok(installedIn(base, ...FIVE)));
    it('writes docs that name only those roles', () =>
        assert.ok(docsMatch(base, 'managed') && noEmptySections(base)));
    it('writes matching manifest checksums', () =>
        assert.ok(manifestMatches(base)));
    it('leaves .memory and .skills/tools.md byte-identical', () => {
        assert.ok(sameSnapshot(memory, at('.memory')));
        assert.equal(sha256(at('.skills/tools.md')), tools);
    });
    it('says which tools.md rows to add', () =>
        assert.ok(has(r.out, 'add rows for Product Owner'), r.out));
    it('does nothing when every role given is installed', () => {
        const before = snapshot(base);
        r = succeeds(base, '--add-roles', 'product-owner,tester');
        assert.ok(has(r.stdout, ALREADY), r.out);
        assert.ok(has(r.stdout, 'Already up to date.'), r.out);
        assert.ok(sameSnapshot(before, base));
    });

    it('accepts a group', () => {
        const dir = project('add-group');
        succeeds(dir, '--roles', 'engineering');
        succeeds(
            dir,
            '--add-roles',
            'design,product,venture,career,marketing,sales,content,social,legal',
        );
        assert.equal(recordedRoles(dir), ALL_ROLES);
    });
    it('accepts all', () => {
        const dir = project('add-all');
        succeeds(dir, '--roles', 'developer');
        succeeds(dir, '--add-roles', 'all');
        assert.ok(installedIn(dir, ...ROLES));
    });
    it('accepts the = form, any case, and records catalogue order', () => {
        const dir = project('add-case');
        succeeds(dir, '--roles', 'tester');
        succeeds(dir, '--add-roles=Product-Owner Architect');
        assert.equal(recordedRoles(dir), 'architect tester product-owner');
    });
    it('adds every list when given more than once', () => {
        const dir = project('add-repeat');
        succeeds(dir, '--roles', 'architect');
        succeeds(dir, '--add-roles', 'designer', '--add-roles=product-owner');
        assert.equal(recordedRoles(dir), 'architect designer product-owner');
    });

    it('works alongside --update', () => {
        const dir = project('add-update');
        succeeds(dir, '--roles', 'architect');
        succeeds(dir, '--update', '--add-roles', 'designer');
        assert.equal(recordedRoles(dir), 'architect designer');
    });
    it('takes new tools with --tools', () => {
        const dir = project('add-tools');
        succeeds(dir, '--roles', 'architect');
        succeeds(dir, '--add-roles', 'designer', '--tools', 'claude');
        assert.ok(has(read(join(dir, MANIFEST)), /^# tools: claude$/));
        assert.equal(recordedRoles(dir), 'architect designer');
    });
    it('keeps the recorded tools without --tools', () => {
        const dir = project('add-same-tools');
        succeeds(dir, '--roles', 'architect', '--tools', 'claude');
        succeeds(dir, '--add-roles', 'designer');
        assert.ok(has(read(join(dir, MANIFEST)), /^# tools: claude$/));
        assert.ok(isFile(join(dir, '.claude/agents/shield-designer.md')));
        assert.ok(!isFile(join(dir, '.cursor/agents/shield-designer.md')));
    });
    it('writes .shield-new beside an edited managed file', () => {
        const dir = project('add-edited');
        const dispatcher = join(dir, '.agents/dispatcher.md');
        succeeds(dir, '--roles', 'architect');
        append(dispatcher, '\nMy dispatcher tweak.\n');
        const edited = sha256(dispatcher);
        succeeds(dir, '--add-roles', 'developer');
        assert.ok(isFile(`${dispatcher}.shield-new`));
        assert.equal(sha256(dispatcher), edited);
    });

    it('checks requirements against the combined set', () => {
        const dir = project('add-requires');
        succeeds(dir, '--roles', 'developer,reviewer,tester');
        const before = snapshot(dir);
        const refused = inst('--project', dir, '--add-roles', 'social-writer');
        assert.notEqual(refused.status, 0);
        assert.ok(
            has(
                refused.stderr,
                'Missing roles: social-writer needs social-strategist',
            ),
            refused.out,
        );
        assert.ok(sameSnapshot(before, dir));
        succeeds(dir, '--add-roles', 'social-strategist,social-writer');
        assert.equal(
            recordedRoles(dir),
            'developer reviewer tester social-strategist social-writer',
        );
    });

    it('changes nothing on a dry run', () => {
        const dir = project('add-dry');
        succeeds(dir, '--roles', 'architect');
        const before = snapshot(dir);
        const dry = succeeds(dir, '--dry-run', '--add-roles', 'developer');
        assert.ok(has(dry.out, 'would be made'), dry.out);
        assert.ok(sameSnapshot(before, dir));
    });
});
