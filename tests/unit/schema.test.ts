import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Die } from '../../src/die.ts';
import { catalogueIssues, validateCatalogue } from '../../src/schema.ts';

interface RoleDraft {
    [key: string]: unknown;
    models: Record<string, Record<string, unknown>>;
}

interface CatalogueDraft {
    [key: string]: unknown;
    groups: Record<string, unknown>[];
    roles: RoleDraft[];
}

/** A small valid catalogue, fresh for each call so a test can break it. */
function fixture(): CatalogueDraft {
    return {
        groups: [
            { id: 'engineering', name: 'Engineering' },
            { id: 'product', name: 'Product' },
        ],
        roles: [
            {
                id: 'architect',
                name: 'Architect',
                group: 'engineering',
                requires: [],
                job: 'Plans',
                cursorReadonly: true,
                models: {
                    claude: { model: 'opus', effort: 'high' },
                    codex: { model: 'gpt-1', effort: 'high' },
                    cursor: { model: 'claude-x[effort=high]' },
                },
            },
            {
                id: 'product-owner',
                name: 'Product   Owner',
                group: 'product',
                requires: ['architect'],
                job: 'Writes tickets',
                cursorReadonly: false,
                models: {
                    claude: { model: 'sonnet' },
                    codex: { model: 'a.b_c:d=e/f-g' },
                    cursor: { model: 'm' },
                },
            },
        ],
    };
}

function issues(change: (c: CatalogueDraft) => void): string[] {
    const c = fixture();
    change(c);
    return catalogueIssues(c);
}

/** Exactly these paths are refused, in any order. */
function paths(change: (c: CatalogueDraft) => void): string[] {
    return issues(change)
        .map((i) => i.slice(0, i.indexOf(': ')))
        .sort();
}

describe('a valid catalogue', () => {
    it('has no issues and gives the roles, their ids and the groups', () => {
        assert.deepEqual(catalogueIssues(fixture()), []);
        const c = validateCatalogue(fixture());
        assert.deepEqual(c.ids, ['architect', 'product-owner']);
        assert.deepEqual(c.groups, fixture().groups);
        assert.deepEqual(c.roles, fixture().roles);
        assert.deepEqual(c.scenarios, []);
    });

    it('gives its scenarios, in order', () => {
        const scenarios = [
            { id: 'light', useWhen: 'Small', level: 'a', models: {} },
            {
                id: 'heavy',
                useWhen: 'Big',
                level: 'b',
                models: { architect: { claude: { model: 'opus' } } },
            },
        ];
        assert.deepEqual(
            validateCatalogue({ ...fixture(), scenarios }).scenarios,
            scenarios,
        );
    });
});

describe('a catalogue with scenarios that break a rule', () => {
    const scenario = (models: Record<string, unknown>, id = 'light') => ({
        id,
        useWhen: 'Small',
        level: 'a',
        models,
    });

    it('changes a role the catalogue lacks', () => {
        assert.deepEqual(
            issues((c) => {
                c.scenarios = [scenario({ cto: { claude: { model: 'x' } } })];
            }),
            ["scenarios[0].models.cto: 'cto' isn't a role"],
        );
    });

    it('reuses an id', () => {
        assert.deepEqual(
            issues((c) => {
                c.scenarios = [scenario({}), scenario({})];
            }),
            ["scenarios[1].id: 'light' is already used"],
        );
    });

    it('names no tool for a role, or an unknown tool', () => {
        assert.deepEqual(
            issues((c) => {
                c.scenarios = [
                    scenario({
                        architect: {},
                        'product-owner': { claude: { model: 'x' }, vim: {} },
                    }),
                ];
            }),
            [
                'scenarios[0].models.architect: names no tool',
                'scenarios[0].models.product-owner.vim: unknown key',
            ],
        );
    });

    it('has an empty use-when line or a bad model', () => {
        assert.deepEqual(
            issues((c) => {
                c.scenarios = [
                    {
                        ...scenario({
                            architect: { cursor: { model: 'a b' } },
                        }),
                        useWhen: '',
                    },
                ];
            }),
            [
                'scenarios[0].useWhen: is empty',
                "scenarios[0].models.architect.cursor.model: 'a b' isn't a valid model name",
            ],
        );
    });
});

describe('a catalogue that breaks a rule', () => {
    it('has an unknown key anywhere', () => {
        const got = issues((c) => {
            c.extra = 1;
            c.groups[0].colour = 1;
            c.roles[0].level = 1;
            c.roles[0].models.gemini = {};
            c.roles[0].models.claude.tools = 1;
            c.roles[1].models.codex.tools = 1;
            c.roles[1].models.cursor.effort = 'high';
        });
        assert.deepEqual(got.sort(), [
            'extra: unknown key',
            'groups[0].colour: unknown key',
            'roles[0].level: unknown key',
            'roles[0].models.claude.tools: unknown key',
            'roles[0].models.gemini: unknown key',
            'roles[1].models.codex.tools: unknown key',
            'roles[1].models.cursor.effort: unknown key',
        ]);
    });

    it("has an id that isn't a lower-case slug", () => {
        for (const bad of ['9a', 'A', 'a_b', 'a b', '', '-a']) {
            const got = issues((c) => (c.groups[1].id = bad));
            assert.ok(
                got.some((i) =>
                    i.startsWith(`groups[1].id: '${bad}' isn't a valid id`),
                ),
                got.join('\n'),
            );
            assert.ok(
                paths((c) => (c.roles[0].id = bad)).includes('roles[0].id'),
            );
        }
    });

    it("has an id that isn't unique across roles, groups and all", () => {
        assert.deepEqual(
            issues((c) => c.groups.push({ id: 'product', name: 'Again' })),
            ["groups[2].id: 'product' is already used"],
        );
        assert.deepEqual(
            issues((c) => c.roles.push(structuredClone(c.roles[0]))),
            ["roles[2].id: 'architect' is already used"],
        );
        assert.ok(
            issues((c) =>
                Object.assign(c.roles[0], {
                    id: 'engineering',
                    name: 'Engineering',
                }),
            ).includes("roles[0].id: 'engineering' is already used"),
        );
        assert.ok(
            issues((c) =>
                Object.assign(c.roles[0], { id: 'all', name: 'All' }),
            ).includes("roles[0].id: 'all' is reserved"),
        );
        assert.deepEqual(
            issues((c) => (c.groups[1].id = c.roles[1].group = 'all')),
            ["groups[1].id: 'all' is reserved"],
        );
    });

    it('takes the name of a marker term that is not a role', () => {
        assert.ok(
            issues((c) =>
                Object.assign(c.roles[0], { id: 'tickets', name: 'Tickets' }),
            ).includes("roles[0].id: 'tickets' is reserved"),
        );
        assert.deepEqual(
            issues((c) => (c.groups[1].id = c.roles[1].group = 'tickets')),
            ["groups[1].id: 'tickets' is reserved"],
        );
    });

    it("has a role id that doesn't match its name", () => {
        assert.deepEqual(
            issues((c) => (c.roles[1].name = 'Product Manager')),
            [
                "roles[1].id: 'product-owner' doesn't match the name 'Product Manager' (expected 'product-manager')",
            ],
        );
        assert.deepEqual(
            paths((c) => (c.roles[1].name = 'Product Owner ')),
            ['roles[1].id'],
        );
    });

    it('has an empty name or job, or one with | or a line break', () => {
        for (const bad of ['', 'a|b', 'a\nb', 'a\rb']) {
            assert.deepEqual(
                paths((c) => (c.groups[0].name = bad)),
                ['groups[0].name'],
                JSON.stringify(bad),
            );
            assert.deepEqual(
                paths((c) => (c.roles[0].name = bad)),
                ['roles[0].name'],
                JSON.stringify(bad),
            );
            assert.deepEqual(
                paths((c) => (c.roles[0].job = bad)),
                ['roles[0].job'],
                JSON.stringify(bad),
            );
        }
        assert.deepEqual(
            issues((c) => (c.roles[0].job = 'a\nb')),
            ["roles[0].job: 'a\\nb' can't contain | or a line break"],
        );
        assert.deepEqual(
            issues((c) => (c.roles[0].job = '')),
            ['roles[0].job: is empty'],
        );
    });

    it("names a group that doesn't exist", () => {
        assert.deepEqual(
            issues((c) =>
                c.roles.push({
                    ...structuredClone(c.roles[0]),
                    id: 'x',
                    name: 'X',
                    group: 'ghost',
                }),
            ),
            ["roles[2].group: 'ghost' isn't a group"],
        );
    });

    it('has a group with no roles', () => {
        assert.deepEqual(
            issues((c) => c.groups.push({ id: 'empty', name: 'Empty' })),
            ["groups[2]: no role is in the group 'empty'"],
        );
    });

    it("requires something that isn't a role, or the role itself", () => {
        assert.deepEqual(
            issues((c) => (c.roles[1].requires = ['architect', 'ghost'])),
            ["roles[1].requires[1]: 'ghost' isn't a role"],
        );
        assert.deepEqual(
            issues((c) => (c.roles[1].requires = ['engineering'])),
            ["roles[1].requires[0]: 'engineering' isn't a role"],
        );
        assert.deepEqual(
            issues((c) => (c.roles[0].requires = ['architect'])),
            ["roles[0].requires[0]: 'architect' can't require itself"],
        );
        assert.deepEqual(
            paths((c) => (c.roles[0].requires = '-')),
            ['roles[0].requires'],
        );
    });

    it('lists a requirement twice', () => {
        assert.deepEqual(
            issues((c) => (c.roles[1].requires = ['architect', 'architect'])),
            ["roles[1].requires[1]: 'architect' is listed twice"],
        );
        assert.deepEqual(
            issues(
                (c) => (c.roles[1].requires = ['ghost', 'architect', 'ghost']),
            ),
            [
                "roles[1].requires[0]: 'ghost' isn't a role",
                "roles[1].requires[2]: 'ghost' is listed twice",
            ],
        );
    });

    it('has a model or effort with unsafe characters, or an effort of -', () => {
        for (const bad of [
            '',
            'a"b',
            'a b',
            'a;b',
            'a\\b',
            'a$b',
            "a'b",
            'a`b',
            'a|b',
            'a\nb',
        ]) {
            for (const [tool, key] of [
                ['claude', 'model'],
                ['claude', 'effort'],
                ['codex', 'model'],
                ['codex', 'effort'],
                ['cursor', 'model'],
            ] as const) {
                assert.deepEqual(
                    paths((c) => (c.roles[0].models[tool][key] = bad)),
                    [`roles[0].models.${tool}.${key}`],
                    JSON.stringify(bad),
                );
            }
        }
        assert.deepEqual(
            issues((c) => (c.roles[1].models.cursor.model = 'a b')),
            ["roles[1].models.cursor.model: 'a b' isn't a valid model name"],
        );
        assert.deepEqual(
            issues((c) => (c.roles[0].models.codex.effort = '-')),
            [
                "roles[0].models.codex.effort: '-' isn't an effort; leave it out for the tool's default",
            ],
        );
        assert.deepEqual(
            paths((c) => (c.roles[0].models.claude.effort = '-')),
            ['roles[0].models.claude.effort'],
        );
    });

    it('is missing a model', () => {
        assert.deepEqual(
            issues((c) => delete c.roles[0].models.cursor),
            ['roles[0].models.cursor: is missing'],
        );
        assert.deepEqual(
            issues((c) => delete c.roles[0].models.codex.model),
            ['roles[0].models.codex.model: is missing'],
        );
    });

    it("has a cursorReadonly that isn't a boolean", () => {
        assert.deepEqual(
            issues((c) => (c.roles[0].cursorReadonly = 'maybe')),
            ["roles[0].cursorReadonly: must be a boolean, not 'maybe'"],
        );
        assert.deepEqual(
            issues((c) => delete c.roles[0].cursorReadonly),
            ['roles[0].cursorReadonly: is missing'],
        );
    });

    it('has no roles at all', () => {
        assert.deepEqual(catalogueIssues({ groups: [], roles: [] }), [
            'roles: there are no roles',
        ]);
        assert.deepEqual(
            paths((c) => Reflect.deleteProperty(c, 'roles')).includes('roles'),
            true,
        );
    });

    it("isn't an object", () => {
        for (const bad of [undefined, null, 3, 'x', []])
            assert.equal(catalogueIssues(bad).length, 1, String(bad));
    });

    it('has every issue reported, not just the first', () => {
        assert.deepEqual(
            paths((c) => {
                c.extra = true;
                c.roles[0].cursorReadonly = 1;
                c.roles[0].models.cursor.model = 'a b';
                c.roles[1].group = 'ghost';
                c.roles[1].requires = ['nobody'];
                c.groups.push({ id: 'empty', name: 'Empty' });
            }),
            [
                'extra',
                'groups[1]',
                'groups[2]',
                'roles[0].cursorReadonly',
                'roles[0].models.cursor.model',
                'roles[1].group',
                'roles[1].requires[0]',
            ],
        );
    });

    it('copes with the wrong shapes while checking cross-references', () => {
        assert.doesNotThrow(() =>
            catalogueIssues({ groups: 'x', roles: [null, 3, { requires: 4 }] }),
        );
        assert.doesNotThrow(() =>
            catalogueIssues({ groups: [null], roles: { a: 1 } }),
        );
    });
});

describe('refusing a catalogue', () => {
    it('writes one line per issue and stops', () => {
        const written: string[] = [];
        const c = fixture();
        c.roles[0].job = '';
        c.roles[1].models.cursor.model = '';
        let thrown: unknown;
        try {
            validateCatalogue(c, (s) => written.push(s));
        } catch (e) {
            thrown = e;
        }
        assert.deepEqual(
            thrown,
            new Die("shield's role catalogue (catalogue.ts) is not valid"),
        );
        assert.equal(
            written.join(''),
            'error: catalogue.ts: roles[0].job: is empty\nerror: catalogue.ts: roles[1].models.cursor.model: is empty\n',
        );
    });
});
