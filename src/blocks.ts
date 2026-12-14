import { lines, unlines } from './text.ts';

// File contents here are handled as latin1 strings, one character per byte, so a
// user's AGENTS.md, CLAUDE.md or .gitignore comes back byte for byte whatever its encoding.

export function hasMarker(text: string, prefix: string): boolean {
    return lines(text).some((line) => line.startsWith(prefix));
}

export function replaceBlock(
    text: string,
    block: string,
    start: string,
    end: string,
): string {
    const out: string[] = [];
    let skipping = false;
    for (const line of lines(text)) {
        if (skipping) {
            if (line.startsWith(end)) skipping = false;
            continue;
        }
        if (line.startsWith(start)) {
            out.push(...lines(block));
            skipping = true;
            continue;
        }
        out.push(line);
    }
    return unlines(out);
}

export function appendBlock(text: string, block: string): string {
    let out = text;
    if (text.length > 0) {
        if (!text.endsWith('\n')) out += '\n';
        out += '\n';
    }
    return out + block;
}

export function removeBlock(text: string, start: string, end: string): string {
    const out: string[] = [];
    let skipping = false;
    let held: string | undefined;
    for (const line of lines(text)) {
        if (skipping) {
            if (line.startsWith(end)) skipping = false;
            continue;
        }
        if (line.startsWith(start)) {
            skipping = true;
            held = undefined;
            continue;
        }
        if (held !== undefined) {
            out.push(held);
            held = undefined;
        }
        if (/^[ \t\n\r\f\v]*$/.test(line)) {
            held = line;
            continue;
        }
        out.push(line);
    }
    if (held !== undefined) out.push(held);
    return unlines(out);
}

/** Claude Code's CLAUDE.md can import AGENTS.md. */
export function importsAgents(text: string): boolean {
    return lines(text).some((line) =>
        /^@(\.\/)?AGENTS\.md[ \t\n\r\f\v]*$/.test(line),
    );
}

/** A line outside shield's section that ignores .shield in one of the plain forms. Globs and negations aren't read. */
export function ignoresShield(
    text: string,
    start: string,
    end: string,
): boolean {
    let inside = false;
    for (const line of lines(text)) {
        if (inside) {
            if (line.startsWith(end)) inside = false;
            continue;
        }
        if (line.startsWith(start)) {
            inside = true;
            continue;
        }
        if (/^\/?\.shield\/?[ \t\r]*$/.test(line)) return true;
    }
    return false;
}

export function withoutMarkerLines(
    text: string,
    start: string,
    end: string,
): string {
    return unlines(
        lines(text).filter(
            (line) => !line.startsWith(start) && !line.startsWith(end),
        ),
    );
}
