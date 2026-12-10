import assert from 'node:assert/strict';
import {
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { catalogue as data } from '../../catalogue.ts';
import { fmValue } from '../../src/agents.ts';
import { loadCatalogue, roleName } from '../../src/catalogue.ts';
import { Die } from '../../src/die.ts';
import { refreshSource, SOURCE_TABLES } from '../../src/tables.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');
const catalogue = await loadCatalogue(ROOT);

describe('loading the catalogue', () => {
    let work: string;
    before(() => {
        work = mkdtempSync(join(tmpdir(), 'shield-catalogue-'));
    });
    after(() => rmSync(work, { recursive: true, force: true }));

    function source(text?: string): string {
        const dir = mkdtempSync(join(work, 'src-'));
        writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
        if (text !== undefined) writeFileSync(join(dir, 'catalogue.ts'), text);
        return dir;
    }

    it("gives shield's own catalogue", () => {
        assert.deepEqual(catalogue.roles, data.roles);
        assert.deepEqual(catalogue.groups, data.groups);
        assert.deepEqual(
            catalogue.ids,
            data.roles.map((r) => r.id),
        );
    });

    it('names a missing file', async () => {
        const dir = source();
        await assert.rejects(
            loadCatalogue(dir),
            new Die(
                `shield's role catalogue wasn't found (catalogue.ts in ${dir})`,
            ),
        );
    });

    it('names a file that fails to load, with the first line of the reason', async () => {
        await assert.rejects(
            loadCatalogue(source('export const catalogue = {\n  a b\n};\n')),
            (e: Die) => {
                assert.match(
                    e.message,
                    /^catalogue\.ts couldn't be loaded \([^\n]+\)$/,
                );
                return e instanceof Die;
            },
        );
        await assert.rejects(
            loadCatalogue(source('export const catalogue = missing;\n')),
            new Die("catalogue.ts couldn't be loaded (missing is not defined)"),
        );
    });

    it("refuses a file that doesn't export a catalogue", async () => {
        await assert.rejects(
            loadCatalogue(source('export const roles = [];\n')),
            new Die("catalogue.ts doesn't export a catalogue"),
        );
    });

    it('loads a compiled catalogue from the file it is given', async () => {
        const dir = source();
        const file = 'dist/catalogue.js';
        await assert.rejects(
            loadCatalogue(dir, file),
            new Die(`shield's role catalogue wasn't found (${file} in ${dir})`),
        );
        mkdirSync(join(dir, 'dist'));
        writeFileSync(
            join(dir, file),
            `export const catalogue = ${JSON.stringify(data)};\n`,
        );
        const loaded = await loadCatalogue(dir, file);
        assert.deepEqual(loaded.roles, catalogue.roles);
        assert.deepEqual(loaded.groups, catalogue.groups);
    });

    it("looks up a role's display name", () => {
        assert.equal(roleName(catalogue, 'product-owner'), 'Product Owner');
        assert.equal(roleName(catalogue, 'missing'), '');
    });
});

/**
 * The value written in a catalogue module, if it is plain data: one `import type`,
 * then an object literal of strings, booleans, lists and objects, and nothing else.
 */
function literalData(text: string): unknown {
    const body =
        /^(?:\/\/[^\n]*\n)*import type \{ CatalogueInput \} from "\.\/src\/schema\.ts";\n\nexport const catalogue = (\{[\s\S]*\}) satisfies CatalogueInput;\n$/.exec(
            text,
        );
    assert.ok(
        body,
        'catalogue.ts must be comments, one import type and `export const catalogue = {...} satisfies CatalogueInput;`',
    );
    const tokens = body[1]!
        .match(/"(?:[^"\\\n]|\\.)*"|\/\/[^\n]*|[A-Za-z_]\w*|\s+|[\s\S]/g)!
        .filter((t) => !/^(\s|\/\/)/.test(t));
    const json = tokens.map((t, i) => {
        if (
            t.startsWith('"') ||
            /^[{}[\]:]$/.test(t) ||
            t === 'true' ||
            t === 'false'
        )
            return t;
        if (t === ',') return /^[}\]]$/.test(tokens[i + 1] ?? '') ? '' : t;
        assert.ok(
            /^[A-Za-z_]\w*$/.test(t) && tokens[i + 1] === ':',
            `catalogue.ts holds something that isn't data: ${t}`,
        );
        return JSON.stringify(t);
    });
    return JSON.parse(json.join(''));
}

describe('catalogue.ts', () => {
    it('is data only', () => {
        assert.deepEqual(literalData(read('catalogue.ts')), data);
    });

    it('would be caught holding anything else', () => {
        const wrap = (value: string) =>
            `import type { CatalogueInput } from "./src/schema.ts";\n\nexport const catalogue = { a: ${value} } satisfies CatalogueInput;\n`;
        assert.deepEqual(literalData(wrap('["(x) => 1", true, { b: "c" },]')), {
            a: ['(x) => 1', true, { b: 'c' }],
        });
        for (const bad of [
            '() => 1',
            'function () {}',
            '"a" + "b"',
            'other',
            '`x`',
            '...rest',
            '1',
            '{ [key]: 1 }',
            '{ f() { return "" } }',
        ]) {
            assert.throws(() => literalData(wrap(bad)), bad);
        }
        assert.throws(() =>
            literalData(`import { x } from "y";\n${wrap('true')}`),
        );
    });

    it('has an agent source for every role in the folder named after its group, and a role for every agent source', () => {
        const sources = readdirSync(join(ROOT, '.claude/agents'), {
            encoding: 'utf8',
            recursive: true,
        }).filter((f) => f.endsWith('.md'));
        assert.deepEqual(
            sources.sort(),
            catalogue.roles
                .map((r) => join(r.group, `shield-${r.id}.md`))
                .sort(),
        );
    });

    for (const role of catalogue.roles) {
        it(`agrees with the frontmatter of shield-${role.id}.md, which holds no cursor-readonly`, () => {
            const text = read(
                `.claude/agents/${role.group}/shield-${role.id}.md`,
            );
            assert.equal(fmValue(text, 'model'), role.models.claude.model);
            assert.equal(
                fmValue(text, 'effort'),
                role.models.claude.effort ?? '',
            );
            assert.ok(!text.includes('cursor-readonly'));
        });
    }

    describe('its scenarios', () => {
        const lists = (id: string) =>
            catalogue.scenarios.flatMap((s) => s.models[id] ?? []);

        it('leave the Architect alone, since its plan picks the scenario', () => {
            assert.deepEqual(lists('architect'), []);
        });

        it("keep the Reviewer on Opus at high effort or more in Claude Code, the floor shield's benchmark found", () => {
            for (const o of lists('reviewer')) {
                if (o.claude === undefined) continue;
                assert.equal(o.claude.model, 'opus');
                assert.ok(
                    ['high', 'xhigh', 'max'].includes(o.claude.effort ?? ''),
                );
            }
        });

        it('never move the Tester below Sonnet', () => {
            for (const o of lists('tester'))
                assert.notEqual(o.claude?.model, 'haiku');
        });

        it('include one that changes nothing', () => {
            assert.ok(
                catalogue.scenarios.some(
                    (s) => Object.keys(s.models).length === 0,
                ),
            );
        });
    });

    for (const [file, names] of SOURCE_TABLES) {
        it(`matches the ${names.join(', ')} tables in ${file}`, () => {
            const text = read(file);
            const fresh = refreshSource(file, names, text, catalogue);
            assert.ok(fresh.ok, fresh.ok ? '' : fresh.error);
            assert.equal(
                text,
                fresh.text,
                `${file} is out of date: run pnpm catalogue`,
            );
        });
    }
});
