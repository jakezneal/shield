import type { Role } from './catalogue.ts';
import { Die } from './die.ts';
import { lines, lower, unlines } from './text.ts';

/**
 * Comma-separated. Each tool that is skipped is reported through warn, without the
 * "warning: " prefix.
 */
export function roleTools(
    toolsTable: string | undefined,
    role: string,
    warn: (message: string) => void,
): string {
    if (toolsTable === undefined) return '';
    let cell = '';
    for (const line of lines(toolsTable)) {
        if (!/^ *[|]/.test(line)) continue;
        const f = line.split('|');
        const id = lower((f[1] ?? '').replace(/^ +| +$/g, '')).replace(
            / +/g,
            '-',
        );
        if (id === role) {
            cell = f[2] ?? '';
            break;
        }
    }
    const out: string[] = [];
    for (const item of cell.split(',')) {
        const t = item.replace(/[ `]/g, '');
        if (t === '' || t === '-') continue;
        if (/[^A-Za-z0-9_.*-]/.test(t)) {
            warn(
                `.skills/tools.md: skipped '${t}' for ${role} (not a tool name)`,
            );
            continue;
        }
        if (!/^mcp__[\s\S]+__\*$/.test(t)) {
            if (t.includes('*')) {
                warn(
                    `.skills/tools.md: skipped '${t}' for ${role} (use mcp__<server>__* for a whole server)`,
                );
                continue;
            }
            if (t === 'Agent') {
                warn(
                    `.skills/tools.md: skipped Agent for ${role} (roles never dispatch agents)`,
                );
                continue;
            }
            if (
                (t === 'Edit' || t === 'Write' || t === 'NotebookEdit') &&
                role !== 'developer' &&
                role !== 'writer'
            ) {
                warn(
                    `.skills/tools.md: skipped ${t} for ${role} (only the Developer edits files)`,
                );
                continue;
            }
        }
        out.push(t);
    }
    return out.join(', ');
}

/** "" when there is none. */
export function fmValue(text: string, key: string): string {
    const all = lines(text);
    if (all.length > 0 && all[0] !== '---') return '';
    for (let i = 1; i < all.length; i++) {
        const line = all[i]!;
        if (line === '---') return '';
        if (line.startsWith(`${key}: `)) return line.slice(key.length + 2);
    }
    return '';
}

export function fmBody(text: string): string {
    const out: string[] = [];
    let fences = 0;
    let started = false;
    for (const line of lines(text)) {
        if (fences >= 2) {
            if (!started && line === '') continue;
            started = true;
            out.push(line);
        } else if (line === '---') {
            fences++;
        }
    }
    return unlines(out);
}

/**
 * Refuses a role's source that lacks frontmatter naming and describing it, or any text
 * after it: the generated agents would have no instructions. Every frontmatter line must
 * be a key, so a missing closing --- isn't made up for by a rule later in the text.
 */
export function checkAgentSource(
    role: string,
    rendered: string,
    source: string,
): void {
    const all = lines(rendered);
    const close = all.indexOf('---', 1);
    const complete =
        all[0] === '---' &&
        close > 0 &&
        all
            .slice(1, close)
            .every((line) => /^[a-z][A-Za-z0-9_-]*: ?/.test(line)) &&
        fmValue(rendered, 'name') === `shield-${role}` &&
        fmValue(rendered, 'description').trim() !== '' &&
        fmBody(rendered).trim() !== '';
    if (!complete) {
        throw new Die(
            `${source} needs frontmatter (--- lines) with name and description, then the role's text`,
        );
    }
}

export function renderAgent(text: string, extra: string): string {
    const out: string[] = [];
    let inFrontmatter = false;
    lines(text).forEach((line, i) => {
        if (i === 0 && line === '---') {
            inFrontmatter = true;
            out.push(line);
        } else if (inFrontmatter && line === '---') {
            inFrontmatter = false;
            out.push(line);
        } else if (
            inFrontmatter &&
            extra !== '' &&
            line.startsWith('tools: ')
        ) {
            const seen = new Set(line.slice(7).split(/, */));
            let merged = line;
            for (const tool of extra.split(', ')) {
                if (!seen.has(tool)) {
                    merged += `, ${tool}`;
                    seen.add(tool);
                }
            }
            out.push(merged);
        } else {
            out.push(line);
        }
    });
    return unlines(out);
}

export function genCodex(
    role: string,
    rendered: string,
    { model, effort }: Role['models']['codex'],
): string {
    const description = fmValue(rendered, 'description')
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"');
    const body = fmBody(rendered);
    if (body.includes("'''")) {
        throw new Die(
            `the text for the ${role} role contains three single quotes, which Codex's developer_instructions can't hold`,
        );
    }
    let out = `name = "shield-${role}"\n`;
    out += `description = "${description}"\n`;
    out += `model = "${model}"\n`;
    if (effort !== undefined) out += `model_reasoning_effort = "${effort}"\n`;
    out += "developer_instructions = '''\n";
    out += body;
    out += "'''\n";
    return out;
}

export function genCursor(
    role: string,
    rendered: string,
    model: string,
    readonly: boolean,
): string {
    let out = '---\n';
    out += `name: shield-${role}\n`;
    out += `description: ${fmValue(rendered, 'description')}\n`;
    out += `model: ${model}\n`;
    out += `readonly: ${readonly}\n`;
    out += '---\n\n';
    out += fmBody(rendered);
    return out;
}
