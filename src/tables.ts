import type { Catalogue, Role, Scenario } from './schema.ts';
import type { RenderResult } from './markers.ts';
import { lines, unlines } from './text.ts';

// The tables generated from the role catalogue. A document marks where one goes with
// a line `<!-- table: <name> -->` and a line `<!-- /table -->`.

export const SOURCE_TABLES = [
    ['.agents/roles.md', ['roles']],
    ['.agents/models.md', ['models', 'scenarios', 'scenario-models']],
    ['.skills/tools.md', ['tools']],
] as const;

function grid(columns: readonly string[], rows: readonly string[][]): string {
    const row = (values: readonly string[]) => `| ${values.join(' | ')} |`;
    return unlines([
        row(columns),
        `|${'---|'.repeat(columns.length)}`,
        ...rows.map(row),
    ]);
}

/** Rows are in catalogue order, whatever the order of the ids. */
function table(
    catalogue: Catalogue,
    ids: readonly string[],
    columns: readonly string[],
    cells: (role: Role) => string[],
): string {
    return grid(
        columns,
        catalogue.roles.filter((r) => ids.includes(r.id)).map(cells),
    );
}

const MODEL_COLUMNS = [
    'Claude Code model',
    'Claude Code effort',
    'Codex model',
    'Codex effort',
    'Cursor model',
];

function modelCells({ claude, codex, cursor }: Role['models']): string[] {
    return [
        claude.model,
        claude.effort ?? '-',
        codex.model,
        codex.effort ?? '-',
        cursor.model,
    ].map((v) => `\`${v}\``);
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
    return table(catalogue, ids, ['Role', ...MODEL_COLUMNS], (r) => [
        r.name,
        ...modelCells(r.models),
    ]);
}

/** The level column only when a Developer is installed. */
export function scenariosTable(
    catalogue: Catalogue,
    ids: readonly string[],
): string {
    const level = ids.includes('developer');
    return grid(
        ['Scenario', 'Use when', ...(level ? ['Developer level'] : [])],
        catalogue.scenarios.map((s) => [
            `\`${s.id}\``,
            s.useWhen,
            ...(level ? [s.level] : []),
        ]),
    );
}

/** A tool the scenario doesn't name keeps the role's own models. */
function scenarioModels(role: Role, scenario: Scenario): Role['models'] {
    return { ...role.models, ...scenario.models[role.id] };
}

/** One row per scenario and installed role it changes; a sentence if there are none. */
export function scenarioModelsTable(
    catalogue: Catalogue,
    ids: readonly string[],
): string {
    const rows = catalogue.scenarios.flatMap((s) =>
        catalogue.roles
            .filter((r) => ids.includes(r.id) && Object.hasOwn(s.models, r.id))
            .map((r) => [
                `\`${s.id}\``,
                r.name,
                ...modelCells(scenarioModels(r, s)),
            ]),
    );
    if (rows.length === 0) return 'No scenario changes an installed role.\n';
    return grid(['Scenario', 'Role', ...MODEL_COLUMNS], rows);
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
        scenarios: scenariosTable(catalogue, ids),
        'scenario-models': scenarioModelsTable(catalogue, ids),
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
    names: readonly string[],
    text: string,
    catalogue: Catalogue,
): RenderResult {
    const opening = (name: string) => `<!-- table: ${name} -->`;
    const openings = lines(text).filter((l) => OPENING.test(l));
    if (
        openings.length !== names.length ||
        names.some((n) => !openings.includes(opening(n)))
    ) {
        const each = names.map((n) => `${opening(n)} block`).join(', one ');
        return {
            ok: false,
            error: `${label}: needs exactly one ${each} and no other table`,
        };
    }
    const tables = tablesFor(catalogue, catalogue.ids);
    return fillTables(
        label,
        text,
        Object.fromEntries(
            names.map((n) => [
                n,
                `${opening(n)}\n${tables[n]!}<!-- /table -->\n`,
            ]),
        ),
    );
}
