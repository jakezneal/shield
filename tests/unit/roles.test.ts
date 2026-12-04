import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Die } from '../../src/die.ts';
import {
    joinNames,
    promptIntro,
    promptRoles,
    resolveRoles,
    roleHint,
} from '../../src/roles.ts';
import { validateCatalogue } from '../../src/schema.ts';

const models = {
    claude: { model: 'm' },
    codex: { model: 'm' },
    cursor: { model: 'm' },
};
const role = (
    id: string,
    name: string,
    group: string,
    job: string,
    requires: string[] = [],
) => ({ id, name, group, requires, job, cursorReadonly: true, models });
const c = validateCatalogue({
    groups: [
        { id: 'delivery', name: 'Delivery' },
        { id: 'product', name: 'Product work' },
    ],
    roles: [
        role('architect', 'Architect', 'delivery', 'Plans'),
        role('designer', 'Designer', 'delivery', 'Designs', ['architect']),
        role('developer', 'Developer', 'delivery', 'Builds'),
        role('product-owner', 'Product Owner', 'product', 'Writes tickets'),
        role('product-manager', 'Product Manager', 'product', 'Shapes work', [
            'product-owner',
            'architect',
        ]),
    ],
});

function roles(list: string): string[] {
    const r = resolveRoles(c, list);
    assert.ok(r.ok, r.ok ? '' : r.error);
    return r.roles;
}

function refused(list: string): string {
    const r = resolveRoles(c, list);
    assert.equal(r.ok, false);
    return r.ok ? '' : r.error;
}

describe('resolving roles', () => {
    it('returns the chosen roles in catalogue order', () => {
        assert.deepEqual(roles('developer,architect'), [
            'architect',
            'developer',
        ]);
    });

    it('accepts a group, all, spaces, commas, any case and repeats', () => {
        assert.deepEqual(roles('product,architect'), [
            'architect',
            'product-owner',
            'product-manager',
        ]);
        assert.deepEqual(roles('all'), c.ids);
        assert.deepEqual(roles(' Developer , ARCHITECT  developer'), [
            'architect',
            'developer',
        ]);
        assert.deepEqual(roles('delivery,product'), c.ids);
    });

    it('refuses an empty list', () => {
        assert.equal(refused(''), 'No roles given');
        assert.equal(refused(' , ,'), 'No roles given');
    });

    it('names the first unknown word, with odd characters shown as ?', () => {
        assert.equal(refused('architect,cto,bogus'), 'Not a role: cto');
        assert.equal(refused('c$t;o!'), 'Not a role: c?t?o?');
    });

    it('refuses a role whose requirements are missing, naming each', () => {
        assert.equal(
            refused('designer'),
            'Missing roles: designer needs architect',
        );
        assert.equal(
            refused('designer,product-manager'),
            'Missing roles: designer needs architect; product-manager needs product-owner; product-manager needs architect',
        );
        assert.deepEqual(roles('designer,architect'), [
            'architect',
            'designer',
        ]);
    });

    it('does not mistake object property names for roles', () => {
        assert.equal(refused('constructor'), 'Not a role: constructor');
        assert.equal(refused('__proto__'), 'Not a role: ??proto??');
    });
});

describe('role text', () => {
    it('gives the hint listing roles and groups', () => {
        assert.equal(
            roleHint(c),
            'Choose from roles (architect designer developer product-owner product-manager), groups (delivery, product) or all.',
        );
    });

    it('joins display names', () => {
        assert.equal(joinNames(c, ['architect']), 'Architect');
        assert.equal(
            joinNames(c, ['architect', 'developer']),
            'Architect and Developer',
        );
        assert.equal(
            joinNames(c, ['architect', 'designer', 'product-owner']),
            'Architect, Designer and Product Owner',
        );
    });

    it("describes each role under its group's name in the prompt", () => {
        assert.deepEqual(promptIntro(c), [
            'Choose the roles to install: names separated by commas, a group (delivery, product) or all.',
            '',
            'Delivery',
            '  architect       Plans',
            '  designer        Designs (needs architect)',
            '  developer       Builds',
            '',
            'Product work',
            '  product-owner   Writes tickets',
            '  product-manager Shapes work (needs product-owner, architect)',
            '',
        ]);
    });
});

function fakeIo(answers: (string | null)[]) {
    const out: string[] = [];
    const err: string[] = [];
    let i = 0;
    return {
        out,
        err,
        io: {
            write: (s: string) => out.push(s),
            warn: (s: string) => err.push(s),
            readLine: () => (i < answers.length ? answers[i++]! : null),
        },
    };
}

describe('the role prompt', () => {
    it('asks until the answer is valid, explaining each bad one on stderr', () => {
        const f = fakeIo(['bogus', 'designer', 'all']);
        assert.deepEqual(promptRoles(c, f.io), c.ids);
        assert.equal(f.out.filter((s) => s === 'Roles: ').length, 3);
        assert.deepEqual(f.err, [
            'Not a role: bogus. Try again.\n',
            'Missing roles: designer needs architect. Try again.\n',
        ]);
    });

    it('stops with a message at the end of input', () => {
        const f = fakeIo([]);
        assert.throws(
            () => promptRoles(c, f.io),
            new Die(
                'no roles were chosen, so nothing was installed. Pass --roles, for example --roles delivery.',
            ),
        );
        assert.equal(f.out.at(-1), '\n');
    });
});
