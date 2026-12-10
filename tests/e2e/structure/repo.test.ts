import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { grep } from '../helpers/fs.ts';
import { ROOT, run, VERSION } from '../helpers/run.ts';

describe('Structure', () => {
    it('the changelog has an entry for this version', () =>
        assert.ok(
            grep(
                join(ROOT, 'CHANGELOG.md'),
                new RegExp(`^## ${VERSION.replaceAll('.', '\\.')}( |$)`),
            ),
        ));
    it("no em dashes in shield's files", () => {
        const include = ['md', 'mdc', 'toml', 'block'].map(
            (e) => `--include=*.${e}`,
        );
        const exclude = ['.git', '.shield', 'node_modules'].map(
            (d) => `--exclude-dir=${d}`,
        );
        const r = run('grep', ['-rl', '\u2014', ROOT, ...include, ...exclude]);
        assert.equal(r.status, 1, r.out); // 1 is no match; 2 is a grep error
    });
});
