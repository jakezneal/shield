// Looking at files the way the old shell checks did: grep a line at a time, cmp, cksum and test.
import { createHash } from 'node:crypto';
import {
    appendFileSync,
    lstatSync,
    readdirSync,
    readFileSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { run } from './run.ts';

export function read(path: string): string {
    return readFileSync(path, 'utf8');
}

/** The lines of a text, as grep and awk see them. */
export function lines(text: string): string[] {
    const out = text.split('\n');
    if (out[out.length - 1] === '') out.pop();
    return out;
}

/** The text without its trailing newlines, as $(...) gives it. */
export function chomp(text: string): string {
    return text.replace(/\n+$/, '');
}

function matcher(pattern: string | RegExp): (line: string) => boolean {
    return typeof pattern === 'string'
        ? (line) => line.includes(pattern)
        : (line) => pattern.test(line);
}

/** grep -q on a text: does any line hold the fixed string, or match the expression? */
export function has(text: string, pattern: string | RegExp): boolean {
    return lines(text).some(matcher(pattern));
}

/** grep -q on one file or several: does any line of any of them match? Every file must exist. */
export function grep(
    paths: string | string[],
    pattern: string | RegExp,
): boolean {
    return [paths]
        .flat()
        .map(read)
        .some((text) => has(text, pattern));
}

/** grep -c: how many lines match. */
export function count(text: string, pattern: string | RegExp): number {
    return lines(text).filter(matcher(pattern)).length;
}

/** test -f */
export function isFile(path: string): boolean {
    return statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
}

/** test -d */
export function isDir(path: string): boolean {
    return statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;
}

/** test -L */
export function isLink(path: string): boolean {
    return (
        lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() ?? false
    );
}

/** cmp -s */
export function sameFile(a: string, b: string): boolean {
    return readFileSync(a).equals(readFileSync(b));
}

export function append(path: string, text: string): void {
    appendFileSync(path, text);
}

/** Rewrites a file without the lines that match (grep -v, then cp over it). */
export function dropLines(
    from: string,
    pattern: RegExp,
    to: string = from,
): void {
    writeFileSync(
        to,
        lines(read(from))
            .filter((l) => !pattern.test(l))
            .map((l) => `${l}\n`)
            .join(''),
    );
}

/** Runs sed over a file and writes the result to another, or back over it. */
export function sed(
    expressions: string[],
    from: string,
    to: string = from,
): void {
    const r = run('sed', [...expressions.flatMap((e) => ['-e', e]), from]);
    if (r.status !== 0) throw new Error(`sed failed on ${from}: ${r.stderr}`);
    writeFileSync(to, r.stdout);
}

/** Every regular file under a folder, as sorted relative paths. Symlinks aren't followed. */
export function files(dir: string): string[] {
    const out: string[] = [];
    const walk = (rel: string) => {
        for (const entry of readdirSync(join(dir, rel), {
            withFileTypes: true,
        })) {
            const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
            if (entry.isDirectory()) walk(path);
            else if (entry.isFile()) out.push(path);
        }
    };
    walk('');
    return out.sort();
}

export function sha256(path: string): string {
    return createHash('sha256').update(readFileSync(path)).digest('hex');
}

/** Checksums of every file in a folder, for before and after comparisons. */
export function snapshot(dir: string): string {
    return files(dir)
        .map((f) => `${sha256(join(dir, f))}  ${f}`)
        .join('\n');
}

export function sameSnapshot(before: string, dir: string): boolean {
    return before === snapshot(dir);
}

export function startsWith(path: string, prefix: string): boolean {
    const start = readFileSync(prefix);
    return readFileSync(path).subarray(0, start.length).equals(start);
}

/** Deliberately independent of src/manifest.ts. */
export function manifestMatches(project: string): boolean {
    return lines(read(join(project, '.agents/shield.manifest')))
        .filter((l) => !l.startsWith('#'))
        .every((line) => {
            const [, hash = '', file = ''] =
                /^[ \t]*([^ \t]*)[ \t]*(.*?)[ \t]*$/.exec(line) ?? [];
            return (
                isFile(join(project, file)) &&
                sha256(join(project, file)) === hash
            );
        });
}
