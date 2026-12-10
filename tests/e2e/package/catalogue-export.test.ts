import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { z } from 'zod';
import { catalogue } from '../../../catalogue.ts';
import { lines } from '../helpers/fs.ts';
import { pack } from '../helpers/pack.ts';
import { ROOT, run, type Run, VERSION, work } from '../helpers/run.ts';

const dir = join(work(), 'catalogue-export');
mkdirSync(dir);
const packed = pack(dir);
const consumer = join(dir, 'consumer');
writeFileSync(join(consumer, 'package.json'), '{ "type": "module" }\n');

function script(name: string, text: string): Run {
    const file = join(consumer, name);
    writeFileSync(file, text);
    return run(process.execPath, [file]);
}

function typeCheck(name: string, module: string, file: string): Run {
    const config = join(consumer, `tsconfig.${name}.json`);
    writeFileSync(
        config,
        JSON.stringify({
            compilerOptions: {
                target: 'es2023',
                lib: ['es2023'],
                module,
                moduleResolution:
                    module === 'nodenext' ? 'nodenext' : 'bundler',
                strict: true,
                noUncheckedIndexedAccess: true,
                skipLibCheck: false,
                noEmit: true,
                types: [],
            },
            files: [file],
        }),
    );
    return run(process.execPath, [
        join(ROOT, 'node_modules/typescript/bin/tsc'),
        '-p',
        config,
    ]);
}

const expectedRoles = catalogue.roles.map(
    ({ id, name, job, group, requires }) => ({
        id,
        name,
        description: job,
        group,
        requires,
    }),
);

const Listed = z.object({
    groups: z.array(
        z.object({
            id: z.string(),
            name: z.string(),
            roles: z.array(z.unknown()),
        }),
    ),
    roles: z.array(z.unknown()),
    frozen: z.array(z.boolean()),
});

writeFileSync(
    join(consumer, 'check.ts'),
    `import {
    groups,
    roles,
    type ShieldGroup,
    type ShieldRole,
} from '@jakezneal/shield/catalogue';

export const ids: string[] = groups.flatMap((g) => g.roles.map((r) => r.id));
export const hints: string[] = roles.map(
    (r: ShieldRole) => \`\${r.description} (needs \${r.requires.join(', ')})\`,
);
export const named: readonly ShieldGroup[] = groups;

const [first] = groups;
if (first) {
    // @ts-expect-error The catalogue is read-only.
    first.name = 'x';
}
`,
);

describe('The catalogue export', () => {
    it('gives every group and role, frozen, at run time', () => {
        const listed = script(
            'list.mjs',
            `import { groups, roles } from '@jakezneal/shield/catalogue';
const frozen = [
    Object.isFrozen(roles),
    Object.isFrozen(groups),
    ...roles.flatMap((r) => [Object.isFrozen(r), Object.isFrozen(r.requires)]),
    ...groups.flatMap((g) => [Object.isFrozen(g), Object.isFrozen(g.roles)]),
    groups.every((g) => g.roles.every((r) => roles.includes(r))),
];
let threw = false;
try {
    roles[0].name = 'x';
} catch (e) {
    threw = e instanceof TypeError;
}
frozen.push(threw);
console.log(JSON.stringify({ groups, roles, frozen }));
`,
        );
        assert.equal(listed.status, 0, listed.out);
        const { groups, roles, frozen } = Listed.parse(
            JSON.parse(listed.stdout),
        );
        assert.deepEqual(roles, expectedRoles);
        assert.deepEqual(
            groups,
            catalogue.groups.map((g) => ({
                ...g,
                roles: expectedRoles.filter((r) => r.group === g.id),
            })),
        );
        assert.ok(frozen.length > 0);
        assert.ok(
            frozen.every((f) => f),
            JSON.stringify(frozen),
        );
    });

    it('refuses every other path but package.json', () => {
        const refusals = script(
            'refusals.mjs',
            `import { createRequire } from 'node:module';
for (const path of ['@jakezneal/shield', '@jakezneal/shield/dist/src/install.js']) {
    try {
        await import(path);
        console.log('imported');
    } catch (e) {
        console.log(e.code);
    }
}
console.log(createRequire(import.meta.url)('@jakezneal/shield/package.json').version);
`,
        );
        assert.equal(refusals.status, 0, refusals.out);
        assert.deepEqual(lines(refusals.stdout), [
            'ERR_PACKAGE_PATH_NOT_EXPORTED',
            'ERR_PACKAGE_PATH_NOT_EXPORTED',
            VERSION,
        ]);
    });

    it('ships self-contained declarations without models', () => {
        const declarations = readFileSync(
            join(packed.pkg, 'dist/src/public-catalogue.d.ts'),
            'utf8',
        );
        assert.doesNotMatch(declarations, /^import|\sfrom\s/m);
        assert.doesNotMatch(
            declarations,
            /models|scenarios|cursorReadonly|effort/,
        );
        for (const declared of [
            /^export interface ShieldRole \{$/m,
            /^export interface ShieldGroup \{$/m,
            /^export declare const roles: readonly ShieldRole\[\];$/m,
            /^export declare const groups: readonly ShieldGroup\[\];$/m,
        ])
            assert.match(declarations, declared);
        const fields = lines(declarations).filter((l) =>
            /^\s+(?:readonly\s+)?\w+\??:/.test(l),
        );
        assert.equal(fields.length, 8);
        for (const field of fields) assert.match(field, /^\s+readonly /);
    });

    for (const [name, module] of [
        ['nodenext', 'nodenext'],
        ['bundler', 'esnext'],
    ] as const)
        it(`type-checks a consumer under ${name} resolution`, () => {
            const checked = typeCheck(name, module, 'check.ts');
            assert.equal(checked.status, 0, checked.out);
            assert.equal(checked.out, '');
        });

    it('refuses a deep import when type-checking', () => {
        writeFileSync(
            join(consumer, 'bad.ts'),
            `import { validateCatalogue } from '@jakezneal/shield/dist/src/schema.js';\nexport const v: unknown = validateCatalogue;\n`,
        );
        const checked = typeCheck('bad', 'nodenext', 'bad.ts');
        assert.notEqual(checked.status, 0);
        assert.match(checked.out, /TS2307/);
    });
});
