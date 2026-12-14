import { createHash } from 'node:crypto';
import { z } from 'zod';
import { Die } from './die.ts';
import { lines } from './text.ts';

export function sha256(data: string | Buffer): string {
    return createHash('sha256').update(data).digest('hex');
}

function fields(line: string): string[] {
    return line.split(/[ \t]+/).filter((f) => f !== '');
}

function entries(text: string): string[][] {
    return lines(text)
        .filter((line) => !line.startsWith('#'))
        .map(fields);
}

function headerValue(text: string, prefix: string): string {
    const line = lines(text).find((l) => l.startsWith(prefix));
    return line === undefined ? '' : line.slice(prefix.length);
}

/** "" when the first line records none. */
export function installedVersion(text: string): string {
    const first = lines(text)[0];
    return first?.startsWith('# shield ')
        ? first.slice('# shield '.length)
        : '';
}

/** The tools recorded at the last install or update, or "" for a manifest that predates --tools. */
export function installedTools(text: string): string {
    return headerValue(text, '# tools: ');
}

/** The roles recorded at the last install or update, or "" for a manifest that predates --roles. */
export function installedRoles(text: string): string {
    return headerValue(text, '# roles: ');
}

/** Set by --local, and kept by later updates until --no-local. */
export function installedLocal(text: string): boolean {
    return headerValue(text, '# local: ') === 'yes';
}

/** "" when none is recorded. */
export function recordedHash(text: string, path: string): string {
    for (const f of entries(text)) if (f[1] === path) return f[0] ?? '';
    return '';
}

/** Only lines of exactly two fields, a hash and a path, count. */
export function manifestPaths(text: string): string[] {
    return entries(text)
        .filter((f) => f.length === 2)
        .map((f) => f[1]!);
}

const insideProject = z
    .string()
    .refine((p) => !p.startsWith('/') && !p.split('/').includes('..'));

/** Refuses a manifest that lists a path outside the project, before anything is changed. */
export function checkManifestPaths(
    paths: readonly string[],
    manifest: string,
): void {
    for (const path of paths) {
        if (!insideProject.safeParse(path).success) {
            throw new Die(
                `${manifest} lists a path outside the project (${path}), so nothing was changed. Check the file, or delete it and reinstall.`,
            );
        }
    }
}

export function serialiseManifest(
    version: string,
    tools: string,
    roles: string,
    fileLines: readonly string[],
    local = false,
): string {
    return [
        `# shield ${version}`,
        `# tools: ${tools}`,
        `# roles: ${roles}`,
        ...(local ? ['# local: yes'] : []),
        "# Checksums of the shield files installed here, used by shield's installer for --update and --uninstall. Do not edit.",
        ...fileLines,
    ]
        .map((l) => `${l}\n`)
        .join('');
}
