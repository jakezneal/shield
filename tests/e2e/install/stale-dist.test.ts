import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { snapshot } from '../helpers/fs.ts';
import { fakeSource, inst, instFrom, project, work } from '../helpers/run.ts';

describe('A stale build in the clone', () => {
    const src = fakeSource(join(work(), 'stale-dist-source'));
    mkdirSync(join(src, 'dist/src'), { recursive: true });
    for (const file of ['dist/catalogue.js', 'dist/src/install.js'])
        writeFileSync(
            join(src, file),
            "throw new Error('install.sh read dist/');\n",
        );
    const built = project('stale-dist');
    const plain = project('stale-dist-plain');
    const withDist = instFrom(
        src,
        '--project',
        built,
        '--roles',
        'engineering',
    );
    const without = inst('--project', plain, '--roles', 'engineering');

    it('install.sh installs as usual', () => {
        assert.equal(withDist.status, 0, withDist.out);
        assert.equal(
            withDist.stdout.replaceAll(built, '<project>'),
            without.stdout.replaceAll(plain, '<project>'),
        );
        assert.equal(withDist.stderr, without.stderr);
    });
    it('writes the same files', () =>
        assert.equal(snapshot(built), snapshot(plain)));
});
