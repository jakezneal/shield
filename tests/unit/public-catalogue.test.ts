import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { catalogue } from '../../catalogue.ts';
import { groups, roles } from '../../src/public-catalogue.ts';

const ROOT = resolve(import.meta.dirname, '../..');

describe('the public catalogue', () => {
    it('lists every role in catalogue order, with its public fields', () =>
        assert.deepEqual(
            roles,
            catalogue.roles.map(({ id, name, job, group, requires }) => ({
                id,
                name,
                description: job,
                group,
                requires,
            })),
        ));

    it('lists every group in display order', () =>
        assert.deepEqual(
            groups.map(({ id, name }) => ({ id, name })),
            catalogue.groups,
        ));

    it('gives each group its roles, as the same objects as in roles', () => {
        for (const g of groups) {
            const own = roles.filter((r) => r.group === g.id);
            assert.equal(g.roles.length, own.length, g.id);
            own.forEach((r, i) => assert.strictEqual(g.roles[i], r, g.id));
        }
        for (const r of roles)
            assert.equal(
                groups.filter((g) => g.roles.includes(r)).length,
                1,
                r.id,
            );
    });

    it('has exactly the public keys', () => {
        for (const r of roles)
            assert.deepEqual(Object.keys(r).sort(), [
                'description',
                'group',
                'id',
                'name',
                'requires',
            ]);
        for (const g of groups)
            assert.deepEqual(Object.keys(g).sort(), ['id', 'name', 'roles']);
    });

    it('is frozen throughout', () => {
        assert.ok(Object.isFrozen(roles));
        assert.ok(Object.isFrozen(groups));
        for (const r of roles) {
            assert.ok(Object.isFrozen(r), r.id);
            assert.ok(Object.isFrozen(r.requires), r.id);
        }
        for (const g of groups) {
            assert.ok(Object.isFrozen(g), g.id);
            assert.ok(Object.isFrozen(g.roles), g.id);
        }
        const [first] = roles;
        assert.ok(first);
        assert.equal(Reflect.set(first, 'name', 'x'), false);
        assert.throws(
            () => Object.defineProperty(first, 'name', { value: 'x' }),
            TypeError,
        );
        assert.throws(
            () => Reflect.apply(Array.prototype.push, roles, [first]),
            TypeError,
        );
    });

    it('imports only the catalogue data', () =>
        assert.deepEqual(
            readFileSync(join(ROOT, 'src/public-catalogue.ts'), 'utf8')
                .split('\n')
                .filter((l) =>
                    /^\s*import\b|\bfrom\s+['"]|\bimport\s*\(/.test(l),
                ),
            ["import { catalogue } from '../catalogue.ts';"],
        ));
});
