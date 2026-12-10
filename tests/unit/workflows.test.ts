import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { z } from 'zod';

const ROOT = resolve(import.meta.dirname, '../..');
const WORKFLOWS = join(ROOT, '.github/workflows');

const PINNED = /^[\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/;
const LOCAL = /^\.\/\.github\/workflows\/([\w.-]+\.yml)$/;

const { packageManager } = z
    .object({ packageManager: z.string() })
    .parse(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')));
const pnpmVersion = packageManager.replace(/^pnpm@/, '');

interface Uses {
    where: string;
    target: string;
    /** The step's lines after its uses: line, up to the next step. */
    rest: string[];
}

function uses(): Uses[] {
    const found: Uses[] = [];
    for (const name of readdirSync(WORKFLOWS).filter((f) =>
        f.endsWith('.yml'),
    )) {
        const lines = readFileSync(join(WORKFLOWS, name), 'utf8').split('\n');
        lines.forEach((line, i) => {
            const match = /^(\s*)(?:- )?uses: (.+)$/.exec(line);
            if (match?.[2] === undefined) return;
            const end = lines.findIndex(
                (next, j) => j > i && /^\s*- /.test(next),
            );
            found.push({
                where: `${name}:${i + 1}`,
                target: match[2],
                rest: lines.slice(i + 1, end === -1 ? undefined : end),
            });
        });
    }
    return found;
}

describe('GitHub workflows', () => {
    it('exist', () => assert.ok(existsSync(WORKFLOWS), WORKFLOWS));

    it('pin every action to a full commit SHA with its version', () => {
        const all = uses();
        assert.ok(all.length > 0);
        for (const { where, target } of all) {
            const local = LOCAL.exec(target)?.[1];
            if (local !== undefined)
                assert.ok(existsSync(join(WORKFLOWS, local)), where);
            else assert.match(target, PINNED, where);
        }
    });

    it("install the pnpm in package.json's packageManager", () => {
        const setups = uses().filter(({ target }) =>
            target.startsWith('pnpm/action-setup@'),
        );
        assert.ok(setups.length > 0);
        for (const { where, rest } of setups) {
            const version = rest
                .map((line) => /^\s*version: (\S+)$/.exec(line)?.[1])
                .find((v) => v !== undefined);
            assert.equal(version, pnpmVersion, where);
        }
    });

    it('keep no token in .git/config after checkout', () => {
        const checkouts = uses().filter(({ target }) =>
            target.startsWith('actions/checkout@'),
        );
        assert.ok(checkouts.length > 0);
        for (const { where, rest } of checkouts)
            assert.ok(
                rest.some((line) =>
                    /^\s*persist-credentials: false$/.test(line),
                ),
                where,
            );
    });
});
