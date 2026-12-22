import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'node:test';
import {
    roleFiles,
    roleName,
    ROLES,
    TICKET_COMMANDS,
    TICKET_FILES,
} from './catalogue.ts';
import { chomp, grep, has, isFile, lines, read } from './fs.ts';
import { inst, instFrom, project, type Run, ROOT } from './run.ts';
import { bodyOf, tomlBody } from './text.ts';

const MANIFEST = '.agents/shield.manifest';
const SEEDS = [
    '.skills/local.md',
    '.skills/tools.md',
    '.memory/project.md',
    '.memory/commands.md',
    '.memory/product.md',
    '.memory/workflow.md',
    'AGENTS.md',
];

const fixtures = new Map<string, string>();

/** A project with the given roles installed, made once per process. Checks must not change it. */
export function fixture(
    roles: string,
    tools?: string,
    tickets?: string,
): string {
    const key = `${roles} ${tools ?? ''} ${tickets ?? ''}`;
    let dir = fixtures.get(key);
    if (dir === undefined) {
        dir = project(`fixture-${key.trim().replace(/[ ,]/g, '-')}`);
        const r = inst(
            '--project',
            dir,
            '--roles',
            roles,
            ...(tools === undefined ? [] : ['--tools', tools]),
            ...(tickets === undefined ? [] : ['--tickets', tickets]),
        );
        assert.equal(r.status, 0, r.out);
        fixtures.set(key, dir);
    }
    return dir;
}

/** The roles a project's manifest records, separated by spaces. */
export function recordedRoles(dir: string): string {
    return lines(read(join(dir, MANIFEST)))
        .filter((l) => l.startsWith('# roles: '))
        .map((l) => l.slice('# roles: '.length))
        .join('\n');
}

const hasInstalled = (dir: string, id: string) =>
    recordedRoles(dir).split(' ').includes(id);

export function hasRoleFiles(dir: string, id: string): boolean {
    return roleFiles(id).every((f) => isFile(join(dir, f)));
}

export function hasNoRoleFiles(dir: string, id: string): boolean {
    return roleFiles(id).every((f) => !existsSync(join(dir, f)));
}

export function installedIn(dir: string, ...ids: string[]): boolean {
    return ROLES.every((r) =>
        ids.includes(r) ? hasRoleFiles(dir, r) : hasNoRoleFiles(dir, r),
    );
}

/**
 * Setup runs at the start of the first check. The titles nest because they are the old suite's,
 * which the inventory matches word for word.
 */
export function refused(
    description: string,
    text: string,
    list: string,
    src: () => string = () => ROOT,
    setup?: () => void,
): void {
    let dir: string;
    let r: Run;
    it(`refuses ${description}`, () => {
        setup?.();
        dir = project(`refused-${description.replace(/[^a-z0-9]/g, '-')}`);
        r = instFrom(src(), '--project', dir, '--roles', list);
        assert.notEqual(r.status, 0);
    });
    it(`says why for refuses ${description}`, () =>
        assert.ok(has(chomp(r.out), text), r.out));
    it(`changes nothing for says why for refuses ${description}`, () =>
        assert.deepEqual(readdirSync(dir), []));
}

/** Files shield installed or created, as relative paths; "managed" leaves out the write-once seeds. */
export function shieldFiles(dir: string, managed?: 'managed'): string[] {
    const listed = lines(read(join(dir, MANIFEST)))
        .filter((l) => !l.startsWith('#'))
        .map((l) => l.trim().split(/[ \t]+/)[1] ?? '')
        .filter((f) => f !== '' && !/shield.manifest$/.test(f));
    return managed ? listed : [...listed, ...SEEDS];
}

/** The listed files that hold a matching line. As with grep, a missing file holds none. */
export function holding(
    dir: string,
    names: string[],
    pattern: RegExp,
): string[] {
    return names.filter(
        (f) => isFile(join(dir, f)) && grep(join(dir, f), pattern),
    );
}

function report(hits: string[]): boolean {
    if (hits.length > 0) console.error(hits.join('\n'));
    return hits.length === 0;
}

// "Reviewer" inside "Evidence Reviewer" or "evidence-reviewer" names a different role, so a longer role name ending in this one doesn't count.
const longerNames = (name: string): string =>
    ROLES.map(roleName)
        .filter((n) => n.endsWith(` ${name}`))
        .map((n) => n.slice(0, -name.length - 1))
        .map((prefix) => `(?<!${prefix}[ -])`)
        .join('');

const roleAlternatives = (id: string, name: string) =>
    `(^|[^\\p{L}\\p{N}])${longerNames(name)}${name}(s)?([^\\p{L}\\p{N}_]|_([^\\p{L}\\p{N}]|$)|$)|\\.agents/${id}\\.md|shield-${id}`;

export function rolePattern(id: string, name: string): RegExp {
    return new RegExp(roleAlternatives(id, name), 'iu');
}

// The memory script takes every software role's id as a --role value, whichever roles are installed, so only the strategy keys naming them are allowed.
const MEMORY_SCRIPT = '.agents/scripts/shield-memory.mjs';
const STRATEGY_KEY = /^ {4}(?:'[a-z-]+'|[a-z]+): (?:\{|PRODUCT,)$/;

export function docsMatch(dir: string, managed?: 'managed'): boolean {
    const missing = ROLES.filter((r) => !hasInstalled(dir, r)).map((r) =>
        roleAlternatives(r, roleName(r)),
    );
    const pattern = new RegExp(
        ['<!-- role:', '<!-- /role', ...missing].join('|'),
        'iu',
    );
    const files = shieldFiles(dir, managed);
    const hits = holding(
        dir,
        files.filter((f) => f !== MEMORY_SCRIPT),
        pattern,
    );
    if (
        files.includes(MEMORY_SCRIPT) &&
        isFile(join(dir, MEMORY_SCRIPT)) &&
        lines(read(join(dir, MEMORY_SCRIPT))).some(
            (l) => !STRATEGY_KEY.test(l) && pattern.test(l),
        )
    )
        hits.push(MEMORY_SCRIPT);
    return report(hits);
}

export function noEmptySections(dir: string): boolean {
    const empty: string[] = [];
    const markdown = shieldFiles(dir).filter(
        (f) =>
            f.endsWith('.md') && !/^\.(?:agents|memory)\/templates\//.test(f),
    );
    for (const file of markdown) {
        let open: { level: number; heading: string } | undefined;
        let fence = false;
        for (const line of lines(read(join(dir, file)))) {
            if (line.startsWith('```')) fence = !fence;
            const level = fence ? undefined : /^(#+) /.exec(line)?.[1]?.length;
            if (level !== undefined) {
                if (open && level <= open.level)
                    empty.push(`${file}: ${open.heading}`);
                open = { level, heading: line };
            } else if (/[^ \t]/.test(line)) open = undefined;
        }
        if (open) empty.push(`${file}: ${open.heading}`);
    }
    return report(empty);
}

export function rowsMatch(dir: string): boolean {
    return ['.agents/roles.md', '.agents/models.md', '.skills/tools.md'].every(
        (f) => {
            const text = isFile(join(dir, f)) ? read(join(dir, f)) : '';
            return ROLES.every(
                (r) =>
                    lines(text).some((l) =>
                        l.startsWith(`| ${roleName(r)} |`),
                    ) === hasInstalled(dir, r),
            );
        },
    );
}

const holds = (path: string, phrase: string) =>
    isFile(path) && grep(path, phrase);

export function fallbacksOk(dir: string): boolean {
    const dispatcher = join(dir, '.agents/dispatcher.md');
    const missing = (id: string) => !hasInstalled(dir, id);
    const [a, dev, t] = [
        missing('architect'),
        missing('developer'),
        missing('tester'),
    ];
    const d = dev && missing('writer');
    const rv = missing('reviewer') && missing('editor');
    const phrases = [
        ['No planning role is installed', a],
        ['No coding role is installed', d],
        ['No review role is installed', rv],
        ['No testing role is installed', t],
        ['No review or test role is installed', rv && t],
    ] satisfies [string, boolean][];
    if (
        !phrases.every(
            ([phrase, wanted]) => holds(dispatcher, phrase) === wanted,
        )
    )
        return false;
    if (a && isFile(dispatcher) && grep(dispatcher, /^### Plan$/)) return false;
    if (dev && holds(dispatcher, 'Dispatch the **Developer**')) return false;
    if (!a && !dev && !holds(dispatcher, 'Dispatch the **Developer**'))
        return false;
    if (
        holds(dispatcher, 'Dispatch the **Writer**') !==
        (dev && hasInstalled(dir, 'writer'))
    )
        return false;
    if (
        holds(dispatcher, 'Dispatch a **new Editor**') !==
        (missing('reviewer') && hasInstalled(dir, 'editor'))
    )
        return false;
    if (!dev) {
        const agent = join(dir, '.claude/agents/shield-developer.md');
        return (
            holds(agent, 'No testing role is installed') === t &&
            holds(agent, 'full test suite') === t
        );
    }
    return true;
}

export function checksOk(dir: string): boolean {
    const f = join(dir, '.agents/dispatcher.md');
    const any = (...ids: string[]) => ids.some((id) => hasInstalled(dir, id));
    const phrase = (p: string) => holds(f, p);
    if (any('architect', 'reviewer', 'tester', 'editor')) {
        if (!(
            phrase('### Wrap-up') &&
            phrase('Apply memory updates') &&
            phrase('**Open issues**')
        ))
            return false;
    } else if (phrase('### Wrap-up')) return false;
    if (any('reviewer', 'tester', 'editor')) {
        if (!(
            phrase('Wrap up as in Wrap-up') &&
            !phrase('Write `summary.md` and report the findings')
        ))
            return false;
    }
    return (
        phrase('Never check work produced in the same context.') ===
        any('reviewer', 'tester', 'editor', 'product-owner')
    );
}

/** For installs with every tool: the ticket files are there exactly when workflow.md sets a source. */
export function ticketsOk(dir: string): boolean {
    const f = join(dir, '.agents/tickets.md');
    const paths = [...TICKET_FILES, ...TICKET_COMMANDS];
    const listed = shieldFiles(dir, 'managed');
    if (grep(join(dir, '.memory/workflow.md'), /^- Source: none$/))
        return (
            paths.every(
                (p) => !existsSync(join(dir, p)) && !listed.includes(p),
            ) && !existsSync(join(dir, '.agents/templates'))
        );
    if (!paths.every((p) => isFile(join(dir, p)) && listed.includes(p)))
        return false;
    const has = (id: string) => hasInstalled(dir, id);
    const product = has('product-owner') || has('product-manager');
    if (has('architect') && !holds(f, 'Architect in ticket mode')) return false;
    if (!has('architect') && !product) {
        if (!(
            !holds(f, 'ticket mode') &&
            holds(
                f,
                'the user writes the ticket from `.agents/templates/ticket.md`',
            )
        ))
            return false;
    }
    return product || holds(f, 'reorder');
}

export function noOldPaths(dir: string): boolean {
    if (ROLES.some((r) => existsSync(join(dir, `.agents/${r}.md`))))
        return false;
    const old = [
        '.claude/skills/shield/mechanics.md',
        '.codex/shield-mechanics.md',
        '.cursor/rules/shield-mechanics.mdc',
        '.claude/shield-mechanics.md',
        '.cursor/shield-mechanics.md',
    ];
    if (old.some((f) => existsSync(join(dir, f)))) return false;
    const pattern = new RegExp(
        `\\.agents/(${ROLES.join('|')})\\.md|mechanics\\.mdc?|mechanics file|<!-- /?mechanics`,
    );
    return report(holding(dir, shieldFiles(dir), pattern));
}

export function noDoubleBlanks(dir: string): boolean {
    const blank = (l: string | undefined) =>
        l !== undefined && /^[ \t]*$/.test(l);
    return report(
        shieldFiles(dir)
            .filter((f) => /\.(md|toml)$/.test(f))
            .filter((f) =>
                lines(read(join(dir, f))).some(
                    (l, i, all) => blank(l) && blank(all[i - 1]),
                ),
            ),
    );
}

export function agentsAgree(dir: string): boolean {
    return recordedRoles(dir)
        .split(/\s+/)
        .filter(Boolean)
        .every((r) => {
            const [claude, codex, cursor] = roleFiles(r).map((f) =>
                join(dir, f),
            );
            if (![claude, codex, cursor].every(isFile)) return false;
            const body = bodyOf(read(claude));
            return (
                body !== '' &&
                tomlBody(read(codex)) === body &&
                bodyOf(read(cursor)) === body &&
                grep(claude, '.agents/handoffs.md')
            );
        });
}
