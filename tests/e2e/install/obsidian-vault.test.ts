import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture } from '../helpers/docs.ts';
import { files, grep, isDir, isFile, lines, read } from '../helpers/fs.ts';
import { project } from '../helpers/run.ts';

const OLD_TEMPLATE = '.agents/templates/memory-record.md';
const SECTION = [
    "# shield:start (managed by shield's installer)",
    '.shield/',
    '.memory/.obsidian/',
    '# shield:end',
];

function section(dir: string): string[] {
    const all = lines(read(join(dir, '.gitignore')));
    const start = all.findIndex((l) => l.startsWith('# shield:start'));
    const end = all.indexOf('# shield:end');
    return all.slice(start, end + 1);
}

function git(dir: string, ...args: string[]): number | null {
    return spawnSync('git', args, { cwd: dir, encoding: 'utf8' }).status;
}

describe("The .gitignore section ignores Obsidian's settings", () => {
    for (const roles of ['engineering', 'venture']) {
        it(`--roles ${roles} writes the four section lines`, () =>
            assert.deepEqual(section(fixture(roles)), SECTION));
    }
    it('git ignores a file in .memory/.obsidian/', () => {
        const copy = project('obsidian-git');
        cpSync(fixture('engineering'), copy, { recursive: true });
        assert.equal(git(copy, 'init', '-q'), 0);
        assert.equal(
            git(copy, 'check-ignore', '-q', '.memory/.obsidian/app.json'),
            0,
        );
    });
});

describe('The record template lives in the vault', () => {
    for (const roles of ['engineering', 'product-manager', 'venture']) {
        it(`--roles ${roles} installs nothing at ${OLD_TEMPLATE}`, () =>
            assert.ok(!isFile(join(fixture(roles), OLD_TEMPLATE))));
    }
    it('--roles venture installs no .memory/templates/ folder', () =>
        assert.ok(!isDir(join(fixture('venture'), '.memory/templates'))));
    it(`no installed file names ${OLD_TEMPLATE}`, () => {
        const dir = fixture('all');
        const naming = files(dir).filter((f) =>
            grep(join(dir, f), /\.agents\/templates\/memory-record\.md/),
        );
        assert.deepEqual(naming, []);
    });
});

describe('The memory guide explains the vault', () => {
    it('an engineering install lists aliases, the template and the Obsidian setup', () => {
        const text = read(join(fixture('engineering'), '.memory/README.md'));
        assert.ok(text.includes('\n- `aliases`'), 'aliases field');
        assert.ok(text.includes('`.memory/templates/memory-record.md`'));
        const obsidian = text.split('\n### Obsidian\n')[1];
        assert.ok(obsidian !== undefined, 'no Obsidian section');
        const body = obsidian.split(/\n##? /)[0] ?? '';
        for (const words of [
            '.memory/.obsidian/',
            'Template folder location',
            '`templates`',
            '`records`',
            'check',
        ])
            assert.ok(body.includes(words), words);
    });
    it('a venture install has no Obsidian section or template path', () => {
        const text = read(join(fixture('venture'), '.memory/README.md'));
        assert.ok(!text.includes('### Obsidian'));
        assert.ok(!text.includes('.memory/templates/'));
    });
});
