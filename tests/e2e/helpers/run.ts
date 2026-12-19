import { spawnSync } from 'node:child_process';
import {
    cpSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export const ROOT = resolve(import.meta.dirname, '../../..');
export const SH = process.env.TEST_SHELL || 'sh';
export const VERSION = readFileSync(join(ROOT, 'VERSION'), 'utf8').replace(
    /\n+$/,
    '',
);

export interface Run {
    status: number | null;
    stdout: string;
    stderr: string;
    /** Standard output followed by standard error. */
    out: string;
}

export interface Options {
    input?: string;
    env?: Record<string, string>;
}

/** Standard input is empty unless given. */
export function run(
    command: string,
    args: string[],
    options: Options = {},
): Run {
    const r = spawnSync(command, args, {
        encoding: 'utf8',
        input: options.input ?? '',
        env: { ...process.env, ...options.env },
        maxBuffer: 64 * 1024 * 1024,
    });
    if (r.error) throw r.error;
    return {
        status: r.status,
        stdout: r.stdout,
        stderr: r.stderr,
        out: r.stdout + r.stderr,
    };
}

const NOT_INSTALL = new Set([
    '--update',
    '--add-roles',
    '--uninstall',
    '--tools',
    '-h',
    '--help',
    '--version',
]);

/**
 * Most tests check every tool's files, so a fresh install gets all three
 * unless the test names its tools. `instDefault` keeps the installer's own
 * default.
 */
export function withAllTools(args: string[]): string[] {
    const install = !args.some((a) => NOT_INSTALL.has(a.split('=')[0]!));
    return install ? ['--tools', 'claude,codex,cursor', ...args] : args;
}

export function instFrom(src: string, ...args: string[]): Run {
    return run(SH, [join(src, 'install.sh'), ...withAllTools(args)]);
}

export function instDefault(...args: string[]): Run {
    return run(SH, [join(ROOT, 'install.sh'), ...args]);
}

export function inst(...args: string[]): Run {
    return instFrom(ROOT, ...args);
}

/** SHIELD_INTERACTIVE stands in for a terminal. */
export function instInteractive(input: string, ...args: string[]): Run {
    return run(SH, [join(ROOT, 'install.sh'), ...withAllTools(args)], {
        input,
        env: { SHIELD_INTERACTIVE: '1' },
    });
}

let folder: string | undefined;

/** Removed when this process exits. */
export function work(): string {
    if (folder === undefined) {
        const made = mkdtempSync(join(tmpdir(), 'shield-test.'));
        process.on('exit', () =>
            rmSync(made, { recursive: true, force: true }),
        );
        folder = made;
    }
    return folder;
}

export function project(name: string): string {
    const dir = join(work(), name);
    mkdirSync(dir, { recursive: true });
    return dir;
}

/** A copy of shield's content and installer, for tests that change the source. */
export function fakeSource(dir: string): string {
    mkdirSync(dir, { recursive: true });
    for (const d of [
        '.agents',
        '.skills',
        '.memory',
        '.claude',
        '.codex',
        '.cursor',
        'templates',
        'src',
    ]) {
        cpSync(join(ROOT, d), join(dir, d), {
            recursive: true,
            verbatimSymlinks: true,
        });
    }
    for (const f of ['install.sh', 'VERSION', 'package.json', 'catalogue.ts'])
        cpSync(join(ROOT, f), join(dir, f));
    symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
    return dir;
}
