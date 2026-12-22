import { lines, lower, unlines, words } from './text.ts';

export type RenderResult =
    { ok: true; text: string } | { ok: false; error: string };

/** The marker terms that aren't roles: settings of the project. */
export const SETTING_TERMS = ['tickets'] as const;

class MarkerError extends Error {}

function roleId(cell: string): string {
    return lower(cell.replace(/^[ \t]+|[ \t]+$/g, '')).replace(/[ \t]+/g, '-');
}

/** A role marker's condition, as a file's install condition. Unlike in a marker, an unknown role isn't an error: it is absent. */
export function conditionHolds(
    condition: string,
    have: readonly string[],
): boolean {
    return words(condition).every((term) =>
        term.startsWith('!')
            ? !have.includes(term.slice(1))
            : term.split('|').some((id) => have.includes(id)),
    );
}

/**
 * Settings are the setting terms that hold. On failure the error is the text that
 * follows "error: " on stderr.
 */
export function renderDoc(
    label: string,
    text: string,
    have: readonly string[],
    all: readonly string[],
    settings: readonly string[] = [],
): RenderResult {
    const known = (id: string) => all.includes(id);
    const present = (id: string) => have.includes(id);
    // Settings count in conditions only, so a table row or column named like one is never dropped.
    const terms: readonly string[] = [...all, ...SETTING_TERMS];
    const holding = [...have, ...settings];
    let line = 0;
    const fail = (message: string): never => {
        throw new MarkerError(`${label} line ${line}: ${message}`);
    };

    const holds = (condition: string): boolean => {
        const tokens = words(condition);
        if (tokens.length === 0) fail('role marker without a condition');
        for (let token of tokens) {
            let negated = false;
            if (token.startsWith('!')) {
                negated = true;
                token = token.slice(1);
            }
            if (token === '') fail('empty role in marker');
            const alternatives = token.split('|');
            if (negated && alternatives.length > 1)
                fail('a negated role condition takes one role');
            let any = false;
            for (const alternative of alternatives) {
                if (!terms.includes(alternative))
                    fail(`unknown role in marker: ${alternative}`);
                if (holding.includes(alternative)) any = true;
            }
            // Later tokens are not looked at once one has failed, as before.
            if (negated ? any : !any) return false;
        }
        return true;
    };

    const out: string[] = [];
    let blank = false;
    const emit = (s: string) => {
        if (/^[ \t]*$/.test(s)) {
            if (blank) return;
            blank = true;
        } else {
            blank = false;
        }
        out.push(s);
    };

    const enclosing: boolean[] = []; // ok[] by depth, from the outermost block
    let live = true;
    let inTable = false;
    let drop = new Set<number>();

    try {
        for (const current of lines(text)) {
            line++;
            if (/^<!-- role: .* -->$/.test(current)) {
                const condition = current
                    .replace(/^<!-- role: /, '')
                    .replace(/ -->$/, '');
                const ok = holds(condition);
                enclosing.push(ok);
                live = live && ok;
                continue;
            }
            if (/^<!-- \/role -->$/.test(current)) {
                if (enclosing.length === 0)
                    fail('closing role marker without an opening one');
                enclosing.pop();
                live = enclosing.every(Boolean);
                continue;
            }
            if (/<!-- \/?role/.test(current)) fail('malformed role marker');
            if (!live) continue;
            if (/^[ \t]*\|/.test(current)) {
                const fields = current.split('|'); // fields[0] is awk's $1
                const count = fields.length;
                if (!inTable) {
                    inTable = true;
                    drop = new Set();
                    for (let i = 2; i < count; i++) {
                        const id = roleId(fields[i - 1]!);
                        if (known(id) && !present(id)) drop.add(i);
                    }
                } else {
                    const id = roleId(fields[1]!);
                    if (known(id) && !present(id)) continue;
                }
                if (drop.size > 0) {
                    let kept = fields[0]!;
                    for (let i = 2; i <= count; i++)
                        if (!drop.has(i)) kept += '|' + fields[i - 1]!;
                    emit(kept);
                    continue;
                }
                emit(current);
                continue;
            }
            inTable = false;
            emit(current);
        }
        if (enclosing.length > 0)
            throw new MarkerError(`${label}: a role block is never closed`);
    } catch (e) {
        if (e instanceof MarkerError) return { ok: false, error: e.message };
        throw e;
    }
    return { ok: true, text: unlines(out) };
}
