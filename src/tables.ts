import type { Catalogue, Role } from './schema.ts';
import type { RenderResult } from './markers.ts';
import { lines, unlines } from './text.ts';

// The tables generated from the role catalogue. A document marks where one goes with
// a line `<!-- table: <name> -->` and a line `<!-- /table -->`.

export const SOURCE_TABLES = [
    ['.agents/roles.md', 'roles'],
    ['.agents/models.md', 'models'],
    ['.skills/tools.md', 'tools'],
] as const;

/** Rows are in catalogue order, whatever the order of the ids. */
function table(
    catalogue: Catalogue,
    ids: readonly string[],
    columns: readonly string[],
    cells: (role: Role) => string[],
): string {
    const row = (values: readonly string[]) => `| ${values.join(' | ')} |`;
    const roles = catalogue.roles.filter((r) => ids.includes(r.id));
    return unlines([
        row(columns),
        `|${'---|'.repeat(columns.length)}`,
        ...roles.map((r) => row(cells(r))),
    ]);
}

export function rolesTable(
    catalogue: Catalogue,
    ids: readonly string[],
): string {
    return table(catalogue, ids, ['Role', 'Group', 'Requires', 'Job'], (r) => [
        r.name,
        r.group,
        r.requires.join(', ') || '-',
        r.job,
    ]);
}

export function modelsTable(
    catalogue: Catalogue,
    ids: readonly string[],
): string {
    const columns = [
        'Role',
        'Claude Code model',
        'Claude Code effort',
        'Codex model',
        'Codex effort',
        'Cursor model',
    ];
    return table(
        catalogue,
        ids,
        columns,
        ({ name, models: { claude, codex, cursor } }) => [
            name,
            ...[
                claude.model,
                claude.effort ?? '-',
                codex.model,
                codex.effort ?? '-',
                cursor.model,
            ].map((v) => `\`${v}\``),
        ],
    );
}

export function toolsTable(
    catalogue: Catalogue,
    ids: readonly string[],
): string {
    return table(catalogue, ids, ['Role', 'Extra tools'], (r) => [r.name, '-']);
}

export function tablesFor(
    catalogue: Catalogue,
    ids: readonly string[],
): Record<string, string> {
    return {
        roles: rolesTable(catalogue, ids),
        models: modelsTable(catalogue, ids),
        tools: toolsTable(catalogue, ids),
    };
}

const OPENING = /^<!-- table: (.*) -->$/;

/** On failure the error is the text that follows "error: " on stderr. */
export function fillTables(
    label: string,
    text: string,
    tables: Readonly<Record<string, string>>,
): RenderResult {
    const fail = (message: string): RenderResult => ({
        ok: false,
        error: `${label}: ${message}`,
    });
    const out: string[] = [];
    let inBlock = false;
    for (const line of lines(text)) {
        const name = OPENING.exec(line)?.[1];
        if (name !== undefined) {
            if (inBlock) return fail('a table block opened inside another');
            if (!Object.hasOwn(tables, name))
                return fail(`unknown table: ${name}`);
            out.push(...lines(tables[name]!));
            inBlock = true;
        } else if (line === '<!-- /table -->') {
            if (!inBlock)
                return fail('closing table marker without an opening one');
            inBlock = false;
        } else if (/<!-- \/?table/.test(line)) {
            return fail('malformed table marker');
        } else if (!inBlock) {
            out.push(line);
        }
    }
    if (inBlock) return fail('a table block is never closed');
    return { ok: true, text: unlines(out) };
}

/** The markers are kept, so that the source can be refreshed again. */
export function refreshSource(
    label: string,
    name: string,
    text: string,
    catalogue: Catalogue,
): RenderResult {
    const opening = `<!-- table: ${name} -->`;
    const openings = lines(text).filter((l) => OPENING.test(l));
    if (openings.length !== 1 || openings[0] !== opening) {
        return {
            ok: false,
            error: `${label}: needs exactly one ${opening} block and no other table`,
        };
    }
    const table = tablesFor(catalogue, catalogue.ids)[name]!;
    return fillTables(label, text, {
        [name]: `${opening}\n${table}<!-- /table -->\n`,
    });
}
