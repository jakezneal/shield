import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { ALL_ROLES, commandsFor, ROLES, SKILLS } from '../helpers/catalogue.ts';
import { installedIn, recordedRoles, refused } from '../helpers/docs.ts';
import { grep, has, isFile, manifestMatches, sed } from '../helpers/fs.ts';
import {
    fakeSource,
    inst,
    project,
    type Run,
    ROOT,
    work,
} from '../helpers/run.ts';

const allCommands = (dir: string) =>
    commandsFor(ROLES).every((s) =>
        isFile(join(dir, `.claude/skills/${s}/SKILL.md`)),
    );
const succeeds = (dir: string, ...args: string[]) =>
    assert.equal(inst('--project', dir, ...args).status, 0);

describe('Choosing roles', () => {
    const five = project('roles-five');
    it('install with chosen roles succeeds', () =>
        succeeds(
            five,
            '--roles',
            'architect,developer,reviewer,tester,product-owner',
        ));
    it("installs exactly the chosen roles' files", () =>
        assert.ok(
            installedIn(
                five,
                'architect',
                'developer',
                'reviewer',
                'tester',
                'product-owner',
            ),
        ));
    it('records the chosen roles', () =>
        assert.equal(
            recordedRoles(five),
            'architect developer reviewer tester product-owner',
        ));
    it('manifest checksums match with chosen roles', () =>
        assert.ok(manifestMatches(five)));
    it('installs all four commands', () => {
        assert.equal(commandsFor(ROLES).length, 4);
        assert.ok(allCommands(five));
    });

    const engineering = project('roles-engineering');
    it('--roles engineering succeeds', () =>
        succeeds(engineering, '--roles', 'engineering'));
    it('engineering installs the four engineering roles', () =>
        assert.ok(
            installedIn(
                engineering,
                'architect',
                'developer',
                'reviewer',
                'tester',
            ),
        ));
    const both = project('roles-both-groups');
    it('--roles engineering,design,product,venture,career,marketing,sales,content,social,legal succeeds', () =>
        succeeds(
            both,
            '--roles',
            'engineering,design,product,venture,career,marketing,sales,content,social,legal',
        ));
    it('engineering,design,product,venture,career,marketing,sales,content,social,legal installs every role', () =>
        assert.ok(installedIn(both, ...ROLES)));
    const all = project('roles-all');
    it('--roles all succeeds', () => succeeds(all, '--roles', 'all'));
    it('all installs every role', () => assert.ok(installedIn(all, ...ROLES)));
    it('all records every role in catalogue order', () =>
        assert.equal(recordedRoles(all), ALL_ROLES));
    const order = project('roles-order');
    it('--roles accepts any order', () =>
        succeeds(
            order,
            '--roles=tester,product-owner,architect,reviewer,developer',
        ));
    it('records roles in catalogue order', () =>
        assert.equal(
            recordedRoles(order),
            'architect developer reviewer tester product-owner',
        ));

    for (const set of [
        'product',
        'reviewer,tester',
        'architect',
        'developer',
    ]) {
        const dir = project(`roles-only-${set.replaceAll(',', '-')}`);
        const want =
            set === 'product'
                ? 'product-owner product-manager'
                : set === 'reviewer,tester'
                  ? 'reviewer tester'
                  : set;
        it(`--roles ${set} succeeds`, () => succeeds(dir, '--roles', set));
        it(`--roles ${set} installs exactly those roles`, () =>
            assert.ok(installedIn(dir, ...want.split(' '))));
        it(`--roles ${set} records them`, () =>
            assert.equal(recordedRoles(dir), want));
        it(`--roles ${set}: manifest checksums match`, () =>
            assert.ok(manifestMatches(dir)));
        it(`--roles ${set} installs the commands its roles use`, () =>
            assert.deepEqual(
                SKILLS.filter((s) =>
                    isFile(join(dir, `.claude/skills/${s}/SKILL.md`)),
                ),
                commandsFor(want.split(' ')),
            ));
    }

    refused('an unknown role', 'Not a role: cto', 'engineering,cto');
    refused('an empty list', 'No roles', ',');
    refused(
        'the Social Writer without the Social Strategist',
        'social-writer needs social-strategist',
        'social-writer',
    );
    refused(
        'the Social Writer with only the Developer',
        'social-writer needs social-strategist',
        'social-writer,developer',
    );
    const RQ = () => join(work(), 'source-requires');
    it('the catalogue copy declares a requirement', () => {
        fakeSource(RQ());
        sed(
            [
                '/^      id: "product-manager",/,/^    },/s/requires: \\[\\],/requires: ["product-owner"],/',
            ],
            join(ROOT, 'catalogue.ts'),
            join(RQ(), 'catalogue.ts'),
        );
        assert.ok(
            grep(join(RQ(), 'catalogue.ts'), /requires: \["product-owner"\],/),
        );
    });
    refused(
        'a role without the role it requires',
        'product-manager needs product-owner',
        'engineering,product-manager',
        RQ,
    );

    const none = project('roles-none');
    let r: Run;
    it('a fresh install without --roles and without a terminal fails', () => {
        r = inst('--project', none);
        assert.notEqual(r.status, 0);
    });
    it('it lists the roles and groups', () =>
        assert.ok(
            ['--roles', 'product-manager', 'engineering'].every((t) =>
                has(r.out, t),
            ),
        ));
    it("it doesn't talk about required roles", () =>
        assert.ok(!has(r.out, /required/i)));
    it("usage doesn't talk about required roles", () =>
        assert.ok(!has(inst('--help').stdout, /required/i)));
    it('it creates nothing', () => assert.deepEqual(readdirSync(none), []));
    it('the same holds with --dry-run', () =>
        assert.notEqual(inst('--project', none, '--dry-run').status, 0));
    it('dry-run creates nothing either', () =>
        assert.deepEqual(readdirSync(none), []));
});
