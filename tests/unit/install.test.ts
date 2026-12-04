import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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
import { sha256 } from '../../src/manifest.ts';

const ROOT = resolve(import.meta.dirname, '../..');

function installer(...args: string[]) {
    const r = spawnSync('sh', [join(ROOT, 'install.sh'), ...args], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

function snapshot(dir: string): Record<string, string> {
    const out: Record<string, string> = {};
    const walk = (rel: string) => {
        for (const entry of readdirSync(join(dir, rel), {
            withFileTypes: true,
        })) {
            const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
            if (entry.isDirectory()) walk(path);
            else out[path] = sha256(readFileSync(join(dir, path)));
        }
    };
    walk('');
    return out;
}

describe('a manifest that lists a path outside the project', () => {
    let work: string;
    before(() => {
        work = mkdtempSync(join(tmpdir(), 'shield-unit-'));
    });
    after(() => rmSync(work, { recursive: true, force: true }));

    function tampered(name: string, listed: (outside: string) => string) {
        const project = join(work, name);
        mkdirSync(project);
        const outside = join(work, `${name}-outside.txt`);
        writeFileSync(outside, 'keep me\n');
        assert.equal(
            installer('--project', project, '--roles', 'tester').status,
            0,
        );
        const manifest = join(project, '.agents/shield.manifest');
        writeFileSync(
            manifest,
            `${readFileSync(manifest, 'utf8')}${sha256('keep me\n')}  ${listed(outside)}\n`,
        );
        return { project, outside, before: snapshot(project) };
    }

    for (const mode of ['--update', '--uninstall']) {
        for (const [label, listed] of [
            [
                'a ../ path',
                (outside: string) =>
                    `../${outside.slice(outside.lastIndexOf('/') + 1)}`,
            ],
            ['an absolute path', (outside: string) => outside],
        ] as const) {
            it(`refuses ${mode} with ${label}, names the manifest, and changes nothing`, () => {
                const t = tampered(
                    `t${mode.slice(2)}-${label.replace(/\W+/g, '')}`,
                    listed,
                );
                const r = installer('--project', t.project, mode);
                assert.notEqual(r.status, 0);
                assert.match(
                    r.stderr,
                    /^error: \.agents\/shield\.manifest lists a path outside the project \(/m,
                );
                assert.equal(r.stdout, '');
                assert.equal(readFileSync(t.outside, 'utf8'), 'keep me\n');
                assert.deepEqual(snapshot(t.project), t.before);
            });
        }
    }
});

describe('the command line', () => {
    it('prints the version and the help', () => {
        const version = readFileSync(join(ROOT, 'VERSION'), 'utf8').trim();
        assert.deepEqual(installer('--version'), {
            status: 0,
            stdout: `${version}\n`,
            stderr: '',
        });
        const help = installer('--help');
        assert.equal(help.status, 0);
        assert.ok(
            help.stdout.startsWith(
                `S.H.I.E.L.D installer ${version}\n\nUsage:\n`,
            ),
        );
    });

    it('asks for a target and rejects unknown options, printing the usage first', () => {
        const none = installer();
        assert.equal(none.status, 1);
        assert.ok(none.stderr.includes('Usage:'));
        assert.ok(
            none.stderr.endsWith(
                'error: choose a target with --project <path> or --here\n',
            ),
        );
        assert.ok(
            installer('--bogus').stderr.endsWith(
                'error: unknown option: --bogus\n',
            ),
        );
    });
});
