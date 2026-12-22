import assert from 'node:assert/strict';
import {
    existsSync,
    lstatSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    readlinkSync,
} from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { z } from 'zod';
import { lines, sha256 } from '../helpers/fs.ts';
import { pack } from '../helpers/pack.ts';
import {
    inst,
    project,
    ROOT,
    run,
    type Run,
    VERSION,
    withAllTools,
    work,
} from '../helpers/run.ts';

const PACKED_FOLDERS = [
    '.agents',
    '.claude/agents',
    '.claude/hooks',
    '.claude/skills',
    '.memory',
    '.skills',
    'templates',
];

const dir = join(work(), 'packed');
mkdirSync(dir);
const packed = pack(dir);
const cli = join(packed.pkg, 'dist/src/cli.js');

const fromPackage = (...args: string[]): Run =>
    run(process.execPath, [cli, ...args]);
const fromBin = (...args: string[]): Run => run(packed.bin, args);

/** Every entry under a folder, with its mode and its content or link target. */
function tree(root: string): string[] {
    const out: string[] = [];
    const walk = (rel: string) => {
        for (const name of readdirSync(join(root, rel)).sort()) {
            const path = rel === '' ? name : `${rel}/${name}`;
            const full = join(root, path);
            const stat = lstatSync(full);
            const mode = (stat.mode & 0o7777).toString(8);
            if (stat.isSymbolicLink())
                out.push(`${path} link ${readlinkSync(full)}`);
            else if (stat.isDirectory()) {
                out.push(`${path} dir ${mode}`);
                walk(path);
            } else out.push(`${path} ${mode} ${sha256(full)}`);
        }
    };
    walk('');
    return out;
}

function normalised(r: Run, target: string) {
    return {
        status: r.status,
        stdout: r.stdout.replaceAll(target, '<project>'),
        stderr: r.stderr.replaceAll(target, '<project>'),
    };
}

type Runner = (...args: string[]) => Run;

/** Runs each step in a project of its own with each runner, comparing every output and the files left. */
function sameAsInstallSh(
    name: string,
    steps: string[][],
    runner: Runner = fromPackage,
): Run[] {
    const viaPackage = project(`${name}-package`);
    const viaScript = project(`${name}-script`);
    return steps.map((args) => {
        const a = runner('--project', viaPackage, ...withAllTools(args));
        const b = inst('--project', viaScript, ...args);
        assert.deepEqual(
            normalised(a, viaPackage),
            normalised(b, viaScript),
            `${name}: ${args.join(' ')}`,
        );
        assert.deepEqual(
            tree(viaPackage),
            tree(viaScript),
            `${name}: ${args.join(' ')}`,
        );
        return a;
    });
}

describe('The npm package', () => {
    it('packs exactly the files installs need', () => {
        const listed = lines(run('tar', ['-tzf', packed.tarball]).stdout)
            .map((p) => p.replace(/^package\//, ''))
            .sort();
        const tracked = lines(
            run('git', [
                '-C',
                ROOT,
                'ls-files',
                '--cached',
                '--others',
                '--exclude-standard',
                '--',
                ...PACKED_FOLDERS,
            ]).stdout,
        ).filter((p) => existsSync(join(ROOT, p)));
        const compiled = readdirSync(join(ROOT, 'src'))
            .filter((f) => f.endsWith('.ts'))
            .flatMap((f) => [
                `dist/src/${f.replace(/\.ts$/, '.js')}`,
                `dist/src/${f.replace(/\.ts$/, '.d.ts')}`,
            ]);
        const expected = [
            'package.json',
            'README.md',
            'CHANGELOG.md',
            'LICENSE',
            'VERSION',
            '.claude/shield-mechanics.md',
            '.codex/shield-mechanics.md',
            '.cursor/shield-mechanics.md',
            'dist/catalogue.js',
            'dist/catalogue.d.ts',
            ...compiled,
            ...tracked,
        ].sort();
        assert.deepEqual(listed, expected);
        const excluded =
            /^(src|tests|scripts|node_modules|\.shield)\/|^(catalogue\.ts|install\.sh|ROADMAP\.md|AGENTS\.md|CLAUDE\.md)$|^tsconfig.*\.json$|^\.claude\/settings/;
        assert.deepEqual(
            listed.filter((p) => excluded.test(p)),
            [],
        );
    });

    it('is named for its version', () =>
        assert.ok(
            packed.tarball.endsWith(`/jakezneal-shield-${VERSION}.tgz`),
            packed.tarball,
        ));

    it('installs, updates and uninstalls every role as install.sh does', () => {
        const [, update] = sameAsInstallSh('all', [
            ['--roles', 'all'],
            ['--update'],
            ['--uninstall'],
        ]);
        assert.match(update?.stdout ?? '', /Already up to date\./);
    });

    it('adds roles as install.sh does', () => {
        sameAsInstallSh('adding', [
            ['--roles', 'engineering', '--tools', 'claude'],
            ['--add-roles', 'product-owner'],
        ]);
    });

    it('installs the ticket files as install.sh does', () => {
        const [install] = sameAsInstallSh('tickets', [
            ['--roles', 'engineering', '--tickets', 'local'],
        ]);
        assert.match(install?.stdout ?? '', /added +\.agents\/tickets\.md/);
    });

    it('does a dry run as install.sh does', () => {
        sameAsInstallSh('dry-run', [['--roles', 'engineering', '--dry-run']]);
    });

    it('refuses a fresh install without roles or a terminal as install.sh does', () => {
        const [refusal] = sameAsInstallSh('no-roles', [[]]);
        assert.notEqual(refusal?.status, 0);
    });

    it('works through its node_modules/.bin link', () => {
        sameAsInstallSh(
            'bin',
            [['--roles', 'engineering', '--tools', 'claude']],
            fromBin,
        );
    });

    it('names itself shield in its help', () => {
        const help = fromPackage('--help');
        assert.equal(help.status, 0);
        assert.match(help.stdout, /^ {2}shield --project <path> \[options\]$/m);
        assert.match(help.stdout, /^ {2}shield --here \[options\]$/m);
        assert.equal(
            help.stdout,
            inst('--help').stdout.replace(/^ {2}install\.sh /gm, '  shield '),
        );
        assert.equal(fromBin('--help').stdout, help.stdout);
    });

    it('gives its version', () => {
        const version = fromPackage('--version');
        assert.equal(version.status, 0);
        assert.equal(version.stdout, `${VERSION}\n`);
        const manifest = z
            .object({ version: z.string() })
            .parse(
                JSON.parse(
                    readFileSync(join(packed.pkg, 'package.json'), 'utf8'),
                ),
            );
        assert.equal(manifest.version, VERSION);
    });
});
