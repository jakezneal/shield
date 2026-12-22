import assert from 'node:assert/strict';
import { cpSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { ALL_ROLES, ROLES, roleFiles } from '../helpers/catalogue.ts';
import {
    docsMatch,
    hasNoRoleFiles,
    hasRoleFiles,
    installedIn,
    noEmptySections,
    recordedRoles,
} from '../helpers/docs.ts';
import {
    append,
    dropLines,
    grep,
    has,
    isFile,
    manifestMatches,
    sameFile,
    sameSnapshot,
    sed,
    sha256,
    snapshot,
} from '../helpers/fs.ts';
import { inst, project, type Run, work } from '../helpers/run.ts';

const MANIFEST = '.agents/shield.manifest';
const tmp = (name: string) => join(work(), name);
const succeeds = (dir: string, ...args: string[]) =>
    assert.equal(inst('--project', dir, ...args).status, 0);

describe('Updating roles', () => {
    let before: string;
    let r: Run;
    const unchangedBy = (dir: string) => {
        before = snapshot(dir);
        r = inst('--project', dir, '--update');
        assert.ok(sameSnapshot(before, dir));
    };
    const upToDate = () => assert.ok(has(r.out, 'Already up to date'));

    const keep = project('upd-keep');
    it('update without --roles succeeds with no terminal', () => {
        inst(
            '--project',
            keep,
            '--roles',
            'architect,developer,reviewer,tester,product-owner',
        );
        before = snapshot(keep);
        succeeds(keep, '--update');
    });
    it('update without --roles changes nothing', () =>
        assert.ok(sameSnapshot(before, keep)));
    it('update without --roles keeps the recorded roles', () =>
        assert.equal(
            recordedRoles(keep),
            'architect developer reviewer tester product-owner',
        ));
    it('a second update is already up to date', () =>
        assert.ok(
            has(inst('--project', keep, '--update').out, 'Already up to date'),
        ));

    const old = project('upd-old');
    it('update from a manifest without roles succeeds', () => {
        inst('--project', old, '--roles', 'all');
        dropLines(
            join(old, MANIFEST),
            /^# roles: /,
            tmp('manifest-without-roles'),
        );
        cpSync(tmp('manifest-without-roles'), join(old, MANIFEST));
        succeeds(old, '--update');
    });
    it("it keeps every role's files", () =>
        assert.ok(installedIn(old, ...ROLES)));
    it('it records every role', () =>
        assert.equal(recordedRoles(old), ALL_ROLES));

    const X = project('upd-change');
    const at = (file: string) => join(X, file);
    const designer = at('.claude/agents/shield-designer.md');
    const dispatcherAndDocs = [
        '.agents/dispatcher.md',
        '.agents/README.md',
        '.agents/models.md',
    ].map(at);
    let memory: string;
    let tools: string;
    const memoryUnchanged = () =>
        assert.ok(sameSnapshot(memory, at('.memory')));
    const toolsUntouched = () =>
        assert.equal(sha256(at('.skills/tools.md')), tools);
    it('update to fewer roles succeeds', () => {
        inst('--project', X, '--roles', 'all', '--tickets', 'local');
        append(designer, '\nMy designer tweak.\n');
        append(at('.agents/tickets.md'), '\nMy ticket tweak.\n');
        sed(
            ['s/^- Product Owner: none/- Product Owner: agent/'],
            at('.memory/workflow.md'),
            tmp('workflow.md'),
        );
        cpSync(tmp('workflow.md'), at('.memory/workflow.md'));
        append(at('.skills/tools.md'), '\nMy note.\n');
        memory = snapshot(at('.memory'));
        tools = sha256(at('.skills/tools.md'));
        cpSync(designer, tmp('designer.edited'));
        r = inst(
            '--project',
            X,
            '--update',
            '--roles',
            'architect,developer,reviewer,tester',
        );
        assert.equal(r.status, 0);
    });
    it('it removes the unedited files of the removed roles', () => {
        assert.ok(
            hasNoRoleFiles(X, 'product-owner') &&
                hasNoRoleFiles(X, 'product-manager'),
        );
        assert.ok(
            !existsSync(at('.codex/agents/shield-designer.toml')) &&
                !existsSync(at('.cursor/agents/shield-designer.md')),
        );
    });
    it("it keeps the core roles' files", () =>
        assert.ok(
            ['architect', 'developer', 'reviewer', 'tester'].every((id) =>
                isFile(at(`.claude/agents/shield-${id}.md`)),
            ),
        ));
    it('it keeps an edited role file', () =>
        assert.ok(sameFile(designer, tmp('designer.edited'))));
    it('it says the edited file is kept', () =>
        assert.ok(has(r.out, /kept .*designer.md/)));
    it('it records the new roles', () =>
        assert.equal(recordedRoles(X), 'architect developer reviewer tester'));
    it('it writes .shield-new beside an edited shared doc', () =>
        assert.ok(isFile(at('.agents/tickets.md.shield-new'))));
    it('it leaves .memory byte-identical', memoryUnchanged);
    it('it leaves .skills/tools.md untouched', toolsUntouched);
    it('it warns about a product role still set to agent', () =>
        assert.ok(has(r.out, 'Product Owner: agent')));
    it('it reminds you about .skills/tools.md', () =>
        assert.ok(has(r.out, /tools.md/)));
    it('the tools.md notice uses the table names', () =>
        assert.ok(
            has(
                r.out,
                'remove the rows for Designer, Information Architect, UX Designer, Product Owner, Product Manager, Market Researcher, Evidence Reviewer, Venture Planner, Job Scout, Job Matcher, Marketing Strategist, SEO and Analytics Analyst, Lead Researcher, Outreach Writer, Solutions Consultant, Proposal Writer, Technical Auditor, Writer, Editor, Social Strategist, Social Writer, Social Editor, Legal Analyst and Legal Drafter',
            ),
        ));
    it('unedited shared docs no longer name removed roles', () =>
        assert.ok(
            !grep(dispatcherAndDocs, /product owner|product manager|designer/i),
        ));
    it('repeating the update changes nothing', () => unchangedBy(X));
    it('repeating the update reports nothing new', upToDate);
    it('update to a set without the core roles succeeds', () =>
        succeeds(X, '--update', '--roles', 'product-owner'));
    it('it removes the unedited files of the six other roles', () => {
        const six = [
            'architect',
            'developer',
            'reviewer',
            'tester',
            'product-manager',
        ];
        assert.ok(
            six.every((id) => roleFiles(id).every((f) => !existsSync(at(f)))),
        );
    });
    it('it keeps the edited Designer file', () =>
        assert.ok(sameFile(designer, tmp('designer.edited'))));
    it("it leaves the product role's files", () =>
        assert.ok(hasRoleFiles(X, 'product-owner')));
    it('it records the one role', () =>
        assert.equal(recordedRoles(X), 'product-owner'));
    it('it leaves .memory byte-identical', memoryUnchanged);
    it('it leaves .skills/tools.md untouched', toolsUntouched);
    it('repeating that update changes nothing', () => {
        before = snapshot(X);
        succeeds(X, '--update');
    });
    it('repeating that update leaves every file as it was', () =>
        assert.ok(sameSnapshot(before, X)));
    it('update can add roles back', () =>
        succeeds(X, '--update', '--roles', 'all'));
    it('adding roles restores their files', () =>
        assert.ok(installedIn(X, ...ROLES)));

    const P = project('upd-product');
    it('update from all roles to the Product Owner alone succeeds', () => {
        inst('--project', P, '--roles', 'all');
        succeeds(P, '--update', '--roles', 'product-owner');
    });
    it('the updated docs name no missing role', () =>
        assert.ok(docsMatch(P, 'managed')));
    it('the updated docs have no empty section', () =>
        assert.ok(noEmptySections(P)));
    it('the updated manifest checksums match', () =>
        assert.ok(manifestMatches(P)));
    it('repeating the update succeeds', () => {
        before = snapshot(P);
        succeeds(P, '--update');
    });
    it('repeating the update changes nothing', () =>
        assert.ok(sameSnapshot(before, P)));
    it('update can then restore every role', () =>
        succeeds(P, '--update', '--roles', 'all'));
    it("restoring installs every role's files", () =>
        assert.ok(installedIn(P, ...ROLES)));

    const T = project('upd-tamper');
    const tamper = (roles: string) => {
        sed(
            [`s/^# roles: .*/# roles: ${roles}/`],
            join(T, MANIFEST),
            tmp('tampered'),
        );
        cpSync(tmp('tampered'), join(T, MANIFEST));
        before = snapshot(T);
    };
    it('an update with an unknown recorded role is refused', () => {
        inst('--project', T, '--roles', 'all');
        tamper('architect bogus');
        r = inst('--project', T, '--update');
        assert.notEqual(r.status, 0);
    });
    it('the refused update names the problem and the way out', () =>
        assert.ok(has(r.out, 'Not a role: bogus') && has(r.out, '--roles')));
    it('the refused update changes nothing', () =>
        assert.ok(sameSnapshot(before, T)));
    it('an update with recorded roles that miss a requirement is refused', () => {
        tamper('social-writer');
        assert.notEqual(inst('--project', T, '--update').status, 0);
    });
    it('that refused update changes nothing', () =>
        assert.ok(sameSnapshot(before, T)));
});
