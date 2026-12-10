import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, describe, it } from 'node:test';

const SCRIPT = resolve(import.meta.dirname, '../../scripts/version.ts');

const work = realpathSync(mkdtempSync(join(tmpdir(), 'shield-version-')));

after(() => rmSync(work, { recursive: true, force: true }));

describe('scripts/version.ts', () => {
    it("writes package.json's version to VERSION", () => {
        writeFileSync(
            join(work, 'package.json'),
            JSON.stringify({ version: '1.2.3' }),
        );
        execFileSync(
            process.execPath,
            ['--disable-warning=ExperimentalWarning', SCRIPT],
            { cwd: work, stdio: 'pipe' },
        );
        assert.equal(readFileSync(join(work, 'VERSION'), 'utf8'), '1.2.3\n');
    });
});
