// Ports of the old suite's awk helpers. Each takes a file's text.
import assert from 'node:assert/strict';
import { chomp, lines } from './fs.ts';

/** "" when there is none. */
export function frontmatter(text: string, key: string): string {
    const all = lines(text);
    if (all[0] !== '---') return '';
    for (const line of all.slice(1)) {
        if (line === '---') break;
        if (line.startsWith(`${key}: `)) return line.slice(key.length + 2);
    }
    return '';
}

/** "" when there is none. */
export function tomlValue(text: string, key: string): string {
    const start = `${key} = "`;
    const line = lines(text).find((l) => l.startsWith(start));
    if (line === undefined) return '';
    return line
        .slice(start.length)
        .replace(/"$/, '')
        .replaceAll('\\"', '"')
        .replaceAll('\\\\', '\\');
}

export function bodyOf(text: string): string {
    const out: string[] = [];
    let fences = 0;
    let started = false;
    for (const line of lines(text)) {
        if (fences >= 2) {
            if (!started && line === '') continue;
            started = true;
            out.push(line);
        } else if (line === '---') fences++;
    }
    return chomp(out.join('\n'));
}

/** From a heading line to the next `## ` heading. */
export function section(text: string, heading: string): string {
    const start = text.indexOf(`\n${heading}\n`);
    assert.notEqual(start, -1, heading);
    const end = text.indexOf('\n## ', start + heading.length + 2);
    return text.slice(start, end === -1 ? undefined : end);
}

export function tomlBody(text: string): string {
    const out: string[] = [];
    let on = false;
    for (const line of lines(text)) {
        if (line === "developer_instructions = '''") on = true;
        else if (on && line === "'''") break;
        else if (on) out.push(line);
    }
    return chomp(out.join('\n'));
}

/** Blocks may nest. */
export function markersOk(text: string, ids: string[]): boolean {
    let open = 0;
    let bad = false;
    for (const line of lines(text)) {
        if (/^<!-- role: .* -->$/.test(line)) {
            open++;
            const terms = line
                .replace(/^<!-- role: /, '')
                .replace(/ -->$/, '')
                .split(/[ \t]+/)
                .filter(Boolean);
            if (terms.length === 0) bad = true;
            for (const term of terms) {
                if (
                    term
                        .replace(/^!/, '')
                        .split('|')
                        .some((n) => !ids.includes(n))
                )
                    bad = true;
            }
        } else if (line === '<!-- /role -->') {
            if (open === 0) bad = true;
            else open--;
        } else if (/<!-- \/?role/.test(line)) bad = true;
    }
    return !bad && open === 0;
}
