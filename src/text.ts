// Small helpers that reproduce the text handling of the awk, sed and sh code
// the installer was ported from. Keeping them in one place keeps the port exact.

/** Splits file text into lines the way awk reads them: a final newline does not start another line. */
export function lines(text: string): string[] {
    const parts = text.split('\n');
    if (parts[parts.length - 1] === '') parts.pop();
    return parts;
}

/** Joins lines the way awk prints them: every line ends with a newline. */
export function unlines(list: readonly string[]): string {
    return list.length === 0 ? '' : list.join('\n') + '\n';
}

/** awk's split(s, a, " "): whitespace-separated words, ignoring leading and trailing blanks. */
export function words(text: string): string[] {
    return text.split(/[ \t\n]+/).filter((w) => w !== '');
}

/** ASCII-only lower-casing, like awk's tolower in the C locale. */
export function lower(text: string): string {
    return text.replace(/[A-Z]/g, (c) => c.toLowerCase());
}

/** Trims spaces and tabs only, like gsub(/^[ \t]+|[ \t]+$/, ""). */
export function trimBlanks(text: string): string {
    return text.replace(/^[ \t]+|[ \t]+$/g, '');
}

/** Orders strings by their UTF-8 bytes, like LC_ALL=C sort. */
export function compareBytes(a: string, b: string): number {
    return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

/** Sorted, with duplicates removed: LC_ALL=C sort -u. */
export function sortUnique(list: readonly string[]): string[] {
    return [...new Set(list)].sort(compareBytes);
}

/** Pads on the right to a minimum width, like printf's %-Ns. */
export function padEnd(text: string, width: number): string {
    return text.length >= width ? text : text + ' '.repeat(width - text.length);
}

/** The folder part of a relative path, like dirname. */
export function dirname(path: string): string {
    const i = path.lastIndexOf('/');
    if (i === -1) return '.';
    if (i === 0) return '/';
    return path.slice(0, i);
}
