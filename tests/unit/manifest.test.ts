import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Die } from '../../src/die.ts';
import {
    checkManifestPaths,
    installedLocal,
    installedRoles,
    installedTools,
    installedVersion,
    manifestPaths,
    recordedHash,
    serialiseManifest,
    sha256,
} from '../../src/manifest.ts';

const text = [
    '# shield 0.6.0',
    '# tools: claude codex',
    '# roles: architect developer',
    '# Checksums of the shield files installed here. Do not edit.',
    'aaa  .agents/README.md',
    'bbb  .claude/agents/shield-architect.md',
    '',
    'ccc  .agents/sub dir.md',
    '  ddd   .agents/spaced.md  ',
    '# eee  .agents/commented.md',
    'fff  .agents/README.md',
    'onlyone',
    '',
].join('\n');

describe('the manifest', () => {
    it('hashes like sha256sum', () => {
        assert.equal(
            sha256('abc'),
            'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
        );
        assert.equal(
            sha256(''),
            'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        );
        assert.equal(
            sha256(Buffer.from('abc')),
            'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
        );
    });

    it('reads the version, tools and roles from the header lines', () => {
        assert.equal(installedVersion(text), '0.6.0');
        assert.equal(installedTools(text), 'claude codex');
        assert.equal(installedRoles(text), 'architect developer');
    });

    it('gives empty values for what a manifest lacks, and reads the version only from line 1', () => {
        assert.equal(installedVersion('# tools: x\n# shield 0.1.0\n'), '');
        assert.equal(installedTools('# shield 0.1.0\n'), '');
        assert.equal(installedRoles('# roles: \n'), '');
    });

    it('finds the recorded hash by the second field, taking the first match', () => {
        assert.equal(recordedHash(text, '.agents/README.md'), 'aaa');
        assert.equal(recordedHash(text, '.agents/spaced.md'), 'ddd');
        assert.equal(recordedHash(text, '.agents/commented.md'), '');
        assert.equal(recordedHash(text, '.agents/sub'), 'ccc');
        assert.equal(recordedHash(text, 'missing'), '');
    });

    it('lists the paths of lines that have exactly two fields', () => {
        assert.deepEqual(manifestPaths(text), [
            '.agents/README.md',
            '.claude/agents/shield-architect.md',
            '.agents/spaced.md',
            '.agents/README.md',
        ]);
    });

    it('writes the header and one line per file', () => {
        assert.equal(
            serialiseManifest('0.7.0', 'claude cursor', 'tester', [
                'h1  a.md',
                'h2  b.md',
            ]),
            "# shield 0.7.0\n# tools: claude cursor\n# roles: tester\n# Checksums of the shield files installed here, used by shield's installer for --update and --uninstall. Do not edit.\nh1  a.md\nh2  b.md\n",
        );
    });

    it('writes # local: yes after the roles only for a local install', () => {
        const header =
            "# Checksums of the shield files installed here, used by shield's installer for --update and --uninstall. Do not edit.\n";
        assert.equal(
            serialiseManifest('0.7.0', 'claude', 'tester', ['h1  a.md'], true),
            `# shield 0.7.0\n# tools: claude\n# roles: tester\n# local: yes\n${header}h1  a.md\n`,
        );
        assert.equal(
            serialiseManifest('0.7.0', 'claude', 'tester', ['h1  a.md'], false),
            `# shield 0.7.0\n# tools: claude\n# roles: tester\n${header}h1  a.md\n`,
        );
        assert.equal(
            serialiseManifest('0.7.0', 'claude', 'tester', ['h1  a.md'], false),
            serialiseManifest('0.7.0', 'claude', 'tester', ['h1  a.md']),
        );
    });

    it('reads whether the install is local', () => {
        assert.equal(installedLocal('# shield 0.7.0\n# local: yes\n'), true);
        assert.equal(installedLocal(text), false);
        assert.equal(installedLocal('# local: no\n'), false);
        assert.equal(
            installedLocal(
                serialiseManifest('0.7.0', 'claude', 'tester', [], true),
            ),
            true,
        );
    });

    it('round-trips through its own reader', () => {
        const out = serialiseManifest('0.7.0', 'claude', 'tester developer', [
            `${sha256('x')}  .agents/a.md`,
        ]);
        assert.equal(installedVersion(out), '0.7.0');
        assert.equal(installedTools(out), 'claude');
        assert.equal(installedRoles(out), 'tester developer');
        assert.equal(recordedHash(out, '.agents/a.md'), sha256('x'));
        assert.deepEqual(manifestPaths(out), ['.agents/a.md']);
    });
});

describe('the path guard', () => {
    it('accepts paths inside the project', () => {
        assert.doesNotThrow(() =>
            checkManifestPaths(
                [
                    '.agents/a.md',
                    'AGENTS.md',
                    '.claude/skills/shield/SKILL.md',
                    'a..b/c',
                    '..hidden',
                ],
                '.agents/shield.manifest',
            ),
        );
    });

    it('refuses an absolute path or one with .. in it, naming the manifest', () => {
        for (const bad of ['../x', '/tmp/x', 'a/../../x', 'a/..', './../x']) {
            assert.throws(
                () =>
                    checkManifestPaths(
                        ['.agents/a.md', bad],
                        '.agents/shield.manifest',
                    ),
                new Die(
                    `.agents/shield.manifest lists a path outside the project (${bad}), so nothing was changed. Check the file, or delete it and reinstall.`,
                ),
                bad,
            );
        }
    });
});
