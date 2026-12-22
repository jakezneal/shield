import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { loadCatalogue } from '../../src/catalogue.ts';
import { INSTALL_CONDITIONS } from '../../src/managed.ts';
import { conditionHolds, renderDoc, SETTING_TERMS } from '../../src/markers.ts';
import { words } from '../../src/text.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const catalogue = await loadCatalogue(ROOT);

// A new procedure or command must be added to one list or the other, so that whoever adds it
// decides which roles or settings need it.
const ALWAYS = [
    '.agents/README.md',
    '.agents/dispatcher.md',
    '.agents/handoffs.md',
    '.agents/models.md',
    '.agents/roles.md',
    '.claude/skills/shield-init/SKILL.md',
];

const conditions: Record<string, string> = INSTALL_CONDITIONS;

function below(rel: string): string[] {
    return readdirSync(join(ROOT, rel), { withFileTypes: true }).map(
        (e) => `${rel}/${e.name}`,
    );
}

function filesBelow(rel: string): string[] {
    return readdirSync(join(ROOT, rel), { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? filesBelow(`${rel}/${e.name}`) : [`${rel}/${e.name}`],
    );
}

describe('conditionHolds', () => {
    const have = ['architect', 'tester'];
    for (const [condition, wanted] of [
        ['architect', true],
        ['reviewer', false],
        ['architect tester', true],
        ['architect reviewer', false],
        ['reviewer|tester', true],
        ['reviewer|developer', false],
        ['!reviewer', true],
        ['!tester', false],
        ['architect !reviewer', true],
        ['unknown', false],
        ['!unknown', true],
    ] satisfies [string, boolean][]) {
        it(`${condition} ${wanted ? 'holds' : "doesn't hold"}`, () =>
            assert.equal(conditionHolds(condition, have), wanted));
    }
    for (const [condition, on, off] of [
        ['tickets', true, false],
        ['!tickets', false, true],
        ['tickets architect', true, false],
        ['tickets reviewer', false, false],
        ['tickets|reviewer', true, false],
    ] satisfies [string, boolean, boolean][]) {
        it(`${condition} follows the tickets setting`, () => {
            assert.equal(conditionHolds(condition, [...have, 'tickets']), on);
            assert.equal(conditionHolds(condition, have), off);
        });
    }
});

describe('INSTALL_CONDITIONS', () => {
    for (const [path, condition] of Object.entries(conditions)) {
        it(`${path} is in shield's source`, () =>
            assert.ok(existsSync(join(ROOT, path))));
        // renderDoc stops at the first term that fails, so each term is also rendered alone.
        it(`${path} is a valid role marker condition`, () => {
            for (const part of [condition, ...words(condition)]) {
                const result = renderDoc(
                    path,
                    `<!-- role: ${part} -->\nx\n<!-- /role -->`,
                    catalogue.ids,
                    catalogue.ids,
                    SETTING_TERMS,
                );
                assert.ok(result.ok, result.ok ? '' : result.error);
            }
        });
    }

    const sources = [
        ...filesBelow('.agents').filter(
            (p) =>
                p.endsWith('.md') ||
                (p.startsWith('.agents/scripts/') && p.endsWith('.mjs')),
        ),
        ...filesBelow('.memory/templates').filter((p) => p.endsWith('.md')),
        ...below('.claude/skills')
            .filter((p) => /\/shield[^/]*$/.test(p))
            .map((p) => `${p}/SKILL.md`),
    ];
    for (const path of sources) {
        it(`${path} has a condition or is listed as always installed`, () =>
            assert.ok(path in conditions !== ALWAYS.includes(path)));
    }
    it('the always-installed list names only real files', () => {
        for (const path of ALWAYS)
            assert.ok(existsSync(join(ROOT, path)), path);
    });
});
