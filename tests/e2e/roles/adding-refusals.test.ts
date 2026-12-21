import assert from 'node:assert/strict';
import { cpSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { ALL_ROLES } from '../helpers/catalogue.ts';
import { has, sameSnapshot, sed, snapshot } from '../helpers/fs.ts';
import { inst, project, work } from '../helpers/run.ts';

const MANIFEST = '.agents/shield.manifest';
const HINT = `Choose from roles (${ALL_ROLES}), groups (engineering, design, product, venture, career, marketing, sales, content, social, legal) or all.`;

describe('Refusing to add roles', () => {
    const dir = project('add-refused');
    let before: string;
    const refuses = (args: string[], message: string) => {
        const r = inst('--project', dir, ...args);
        assert.notEqual(r.status, 0, r.out);
        assert.ok(has(r.stderr, `error: ${message}`), r.out);
        assert.ok(sameSnapshot(before, dir));
    };
    it('sets up an installation', () => {
        assert.equal(inst('--project', dir, '--roles', 'architect').status, 0);
        before = snapshot(dir);
    });

    const cases: [string, string[], string][] = [
        [
            '--add-roles before --roles',
            ['--add-roles', 'tester', '--roles', 'developer'],
            'choose only one of --roles and --add-roles',
        ],
        [
            '--roles before --add-roles',
            ['--roles', 'developer', '--add-roles', 'tester'],
            'choose only one of --roles and --add-roles',
        ],
        [
            '--add-roles before --uninstall',
            ['--add-roles', 'tester', '--uninstall'],
            'choose only one of --add-roles and --uninstall',
        ],
        [
            '--uninstall before --add-roles',
            ['--uninstall', '--add-roles', 'tester'],
            'choose only one of --add-roles and --uninstall',
        ],
        [
            '--add-roles with nothing after it',
            ['--add-roles'],
            '--add-roles needs a list, such as product-owner or product',
        ],
        ['an empty = list', ['--add-roles='], `No roles given. ${HINT}`],
        ['a list of commas', ['--add-roles', ','], `No roles given. ${HINT}`],
        ['an unknown role', ['--add-roles', 'cto'], `Not a role: cto. ${HINT}`],
        [
            'odd characters, shown as ?',
            ['--add-roles', 'c$t;o!'],
            `Not a role: c?t?o?. ${HINT}`,
        ],
    ];
    for (const [description, args, message] of cases)
        it(`refuses ${description}`, () => refuses(args, message));

    it('refuses a folder without shield, creating nothing', () => {
        const empty = project('add-no-shield');
        const r = inst('--project', empty, '--add-roles', 'tester');
        assert.notEqual(r.status, 0);
        assert.ok(
            has(
                r.stderr,
                `error: shield isn't installed in ${empty}. Install it with --roles instead of --add-roles.`,
            ),
            r.out,
        );
        assert.deepEqual(readdirSync(empty), []);
    });

    for (const [name, recorded, problem] of [
        ['an unknown role', 'architect bogus', 'Not a role: bogus'],
        [
            'a missing requirement',
            'social-writer',
            'Missing roles: social-writer needs social-strategist',
        ],
    ] satisfies [string, string, string][]) {
        it(`refuses when the recorded roles hold ${name}`, () => {
            const tampered = join(work(), 'add-tampered');
            sed(
                [`s/^# roles: .*/# roles: ${recorded}/`],
                join(dir, MANIFEST),
                tampered,
            );
            cpSync(tampered, join(dir, MANIFEST));
            before = snapshot(dir);
            refuses(
                ['--add-roles', 'tester'],
                `the roles recorded in ${MANIFEST} are not valid (${problem}). Pass --roles to choose them again.`,
            );
        });
    }

    it('is listed in --help', () => {
        const r = inst('--help');
        assert.equal(r.status, 0);
        assert.ok(has(r.stdout, '--add-roles <list>'), r.out);
    });
});
