import {
    chmodSync,
    copyFileSync,
    existsSync,
    lstatSync,
    mkdirSync,
    readFileSync,
    rmdirSync,
    rmSync,
    statSync,
    utimesSync,
    writeFileSync,
} from 'node:fs';
import { dirname as pathDirname, join } from 'node:path';
import type { Context } from './context.ts';
import { Die } from './die.ts';
import { isErrnoException } from './guards.ts';
import { writeOut } from './io.ts';
import { sha256 } from './manifest.ts';
import { dirname, padEnd } from './text.ts';

// Every change to the project goes through these, so --dry-run is honoured everywhere.

export function report(ctx: Context, label: string, text: string): void {
    writeOut(`  ${padEnd(label, 9)} ${text}\n`);
    ctx.changes++;
}

/** Not counted as a change. */
export function notice(label: string, text: string): void {
    writeOut(`  ${padEnd(label, 9)} ${text}\n`);
}

export function at(ctx: Context, rel: string): string {
    return join(ctx.target, rel);
}

/** True when the path exists, following symlinks, like test -e. */
export function exists(path: string): boolean {
    return existsSync(path);
}

/** True for a regular file, following symlinks, like test -f. */
export function isFile(path: string): boolean {
    try {
        return statSync(path).isFile();
    } catch {
        return false;
    }
}

export function isDirectory(path: string): boolean {
    try {
        return statSync(path).isDirectory();
    } catch {
        return false;
    }
}

export function isSymlink(path: string): boolean {
    try {
        return lstatSync(path).isSymbolicLink();
    } catch {
        return false;
    }
}

/** True for a symlink that points to nothing, or to something that can't be reached. Writing there would follow it. */
export function isDangling(path: string): boolean {
    return isSymlink(path) && !exists(path);
}

export function readText(path: string): string | undefined {
    try {
        return readFileSync(path, 'utf8');
    } catch {
        return undefined;
    }
}

export function readFailure(e: unknown): string {
    const code = isErrnoException(e) ? e.code : undefined;
    if (code === 'EISDIR') return "it's a folder";
    if (code === 'EACCES' || code === 'EPERM') return 'permission denied';
    return code ?? String(e);
}

/**
 * The text of a project file that needn't be there: undefined unless it is a file.
 * One that can't be read ends the run with exit code 2, as it always has.
 */
export function readOptional(ctx: Context, rel: string): string | undefined {
    const path = at(ctx, rel);
    if (!isFile(path)) return undefined;
    try {
        return readFileSync(path, 'utf8');
    } catch (e) {
        throw new Die(
            `couldn't read ${rel} (${readFailure(e)}). Fix it and rerun.`,
            2,
        );
    }
}

export function hashFile(path: string): string {
    return sha256(readFileSync(path));
}

/** True when the staged text is exactly what the project file holds, like cmp -s. */
export function sameAsStaged(ctx: Context, rel: string, path: string): boolean {
    try {
        return Buffer.from(ctx.stage.get(rel) ?? '').equals(readFileSync(path));
    } catch {
        return false;
    }
}

export function copyIn(ctx: Context, from: string, to: string = from): void {
    if (ctx.dryRun) return;
    const dest = at(ctx, to);
    mkdirSync(pathDirname(dest), { recursive: true });
    writeFileSync(dest, ctx.stage.get(from) ?? '');
}

export function backup(ctx: Context, rel: string): void {
    if (ctx.dryRun) return;
    const from = at(ctx, rel);
    const kept = `.shield/backups/${ctx.stamp}/${rel}`;
    const dest = at(ctx, kept);
    if (isDangling(dest))
        throw new Die(
            `${kept} is a symlink that points to nothing, so shield won't write through it`,
        );
    mkdirSync(pathDirname(dest), { recursive: true });
    const info = statSync(from);
    copyFileSync(from, dest);
    chmodSync(dest, info.mode & 0o7777);
    utimesSync(dest, info.atime, info.mtime);
}

function pruneDirs(ctx: Context, rel: string): void {
    let dir = dirname(rel);
    while (dir !== '.') {
        try {
            rmdirSync(at(ctx, dir));
        } catch {
            break;
        }
        dir = dirname(dir);
    }
}

export function removeFile(ctx: Context, rel: string): void {
    if (ctx.dryRun) return;
    rmSync(at(ctx, rel), { force: true });
    pruneDirs(ctx, rel);
}

/** The text is latin1, one character per byte. */
export function writeOver(ctx: Context, text: string, rel: string): void {
    if (ctx.dryRun) return;
    writeFileSync(at(ctx, rel), Buffer.from(text, 'latin1'));
}

export function createFrom(ctx: Context, source: string, rel: string): void {
    if (ctx.dryRun) return;
    writeFileSync(at(ctx, rel), readFileSync(source), {
        mode: statSync(source).mode & 0o777,
    });
}
