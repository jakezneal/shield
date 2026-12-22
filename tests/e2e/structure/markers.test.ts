import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { SETTING_TERMS } from '../../../src/markers.ts';
import { ROLES } from '../helpers/catalogue.ts';
import { files, read } from '../helpers/fs.ts';
import { ROOT } from '../helpers/run.ts';
import { markersOk } from '../helpers/text.ts';

const markdown = [
    '.agents',
    '.skills',
    '.memory',
    '.claude',
    '.codex',
    '.cursor',
]
    .flatMap((d) => files(join(ROOT, d)).map((f) => `${d}/${f}`))
    .filter((f) => /\.(md|mdc)$/.test(f));

describe('Structure', () => {
    for (const f of markdown)
        it(`role markers in ${f} are well formed`, () =>
            assert.ok(
                markersOk(read(join(ROOT, f)), [...ROLES, ...SETTING_TERMS]),
            ));
});
