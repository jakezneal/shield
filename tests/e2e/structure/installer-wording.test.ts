import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { files, isDir, read } from '../helpers/fs.ts';
import { ENTRY } from '../helpers/references.ts';
import { ROOT } from '../helpers/run.ts';

const SOURCES = [
    '.agents',
    '.skills',
    '.memory',
    '.claude/agents',
    '.claude/hooks',
    '.claude/skills',
    '.claude/shield-mechanics.md',
    '.codex',
    '.cursor',
    'templates',
];

const sources = SOURCES.flatMap((path) =>
    isDir(join(ROOT, path))
        ? files(join(ROOT, path)).map((f) => `${path}/${f}`)
        : [path],
);

describe('Installer wording', () => {
    const hits = sources.flatMap((file) =>
        read(join(ROOT, file))
            .split('\n')
            .filter((line) => ENTRY.test(line))
            .map((line) => ({ file, line })),
    );

    it('only the team paragraph of the guide names the installer', () => {
        assert.equal(
            hits.length,
            1,
            hits.map((h) => `${h.file}: ${h.line}`).join('\n'),
        );
        assert.equal(hits[0]?.file, '.agents/README.md');
        assert.ok(
            hits[0]?.line.startsWith('The roles installed in this project'),
        );
    });

    it('that paragraph gives both ways to run the installer', () => {
        assert.ok(hits[0]?.line.includes('npx @jakezneal/shield@latest'));
        assert.ok(hits[0]?.line.includes('install.sh'));
    });
});
