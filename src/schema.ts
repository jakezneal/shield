import { z } from 'zod';
import { Die } from './die.ts';
import { isObject } from './guards.ts';
import { writeErr } from './io.ts';
import { SETTING_TERMS } from './markers.ts';
import { lower } from './text.ts';

// Every broken rule is reported with the path of the field.

const SLUG = /^[a-z][a-z0-9-]*$/;
/** The characters that are safe to write into every tool's agent file. */
const MODEL = /^[\][A-Za-z0-9._:=/-]+$/;
const UNPRINTABLE = /[|\r\n]/;

/** Kept to one line, as each problem gets a line of its own. */
function show(value: unknown): string {
    if (typeof value === 'string')
        return `'${value.replace(/\r/g, '\\r').replace(/\n/g, '\\n')}'`;
    if (Array.isArray(value)) return 'a list';
    if (
        value === null ||
        typeof value === 'number' ||
        typeof value === 'boolean'
    )
        return String(value);
    return typeof value === 'object' ? 'an object' : `a ${typeof value}`;
}

const id = z.string().regex(SLUG, {
    error: (i) =>
        `${show(i.input)} isn't a valid id (lower-case letters, digits and hyphens, starting with a letter)`,
});

/** Text that goes into a table cell. */
const label = z.string().superRefine((value, ctx) => {
    if (value === '') ctx.addIssue('is empty');
    else if (UNPRINTABLE.test(value))
        ctx.addIssue(`${show(value)} can't contain | or a line break`);
});

const named = (what: string) =>
    z.string().regex(MODEL, {
        error: (i) =>
            i.input === '' ? 'is empty' : `${show(i.input)} isn't ${what}`,
    });
const model = named('a valid model name');
const effort = named('a valid effort').refine((v) => v !== '-', {
    error: "'-' isn't an effort; leave it out for the tool's default",
});

const group = z.strictObject({ id, name: label });

const role = z.strictObject({
    id,
    name: label,
    group: z.string(),
    requires: z.array(z.string()),
    job: label,
    cursorReadonly: z.boolean(),
    models: z.strictObject({
        claude: z.strictObject({ model, effort: effort.optional() }),
        codex: z.strictObject({ model, effort: effort.optional() }),
        cursor: z.strictObject({ model }),
    }),
});

/** Each tool it names replaces the role's models in that tool; the others keep them. */
const override = z
    .strictObject({
        claude: z.strictObject({ model, effort: effort.optional() }).optional(),
        codex: z.strictObject({ model, effort: effort.optional() }).optional(),
        cursor: z.strictObject({ model }).optional(),
    })
    .refine((o) => Object.keys(o).length > 0, {
        error: 'names no tool',
    });

const scenario = z.strictObject({
    id,
    useWhen: label,
    /** The Developer's seniority in this scenario. */
    level: label,
    models: z.record(z.string(), override),
});

type Report = (path: (string | number)[], message: string) => void;

function record(value: unknown): Record<string, unknown> {
    return isObject(value) ? value : {};
}

function list(value: unknown): Record<string, unknown>[] {
    return Array.isArray(value) ? value.map(record) : [];
}

/**
 * The rules that involve more than one field. They run even when other rules are
 * broken, so that every issue is reported, and so can't assume the shape is right.
 */
function crossReferences(catalogue: unknown, report: Report): void {
    const { groups: rawGroups, roles: rawRoles } = record(catalogue);
    const groups = list(rawGroups);
    const roles = list(rawRoles);

    const reserved: readonly string[] = ['all', ...SETTING_TERMS];
    const used = new Set<string>();
    for (const [key, entries] of [
        ['groups', groups],
        ['roles', roles],
    ] as const) {
        entries.forEach((entry, i) => {
            if (typeof entry.id !== 'string') return;
            if (reserved.includes(entry.id))
                report([key, i, 'id'], `${show(entry.id)} is reserved`);
            else if (used.has(entry.id))
                report([key, i, 'id'], `${show(entry.id)} is already used`);
            used.add(entry.id);
        });
    }

    const roleIds = new Set(roles.map((r) => r.id));
    const groupIds = new Set(groups.map((g) => g.id));
    roles.forEach((r, i) => {
        const { id, name } = r;
        if (
            typeof id === 'string' &&
            SLUG.test(id) &&
            typeof name === 'string' &&
            name !== '' &&
            !UNPRINTABLE.test(name)
        ) {
            const expected = lower(name).replace(/ +/g, '-');
            if (id !== expected)
                report(
                    ['roles', i, 'id'],
                    `${show(id)} doesn't match the name ${show(name)} (expected ${show(expected)})`,
                );
        }
        if (
            typeof r.group === 'string' &&
            Array.isArray(rawGroups) &&
            !groupIds.has(r.group)
        ) {
            report(['roles', i, 'group'], `${show(r.group)} isn't a group`);
        }
        if (!Array.isArray(r.requires)) return;
        const listed = new Set<string>();
        r.requires.forEach((needed: unknown, j) => {
            if (typeof needed !== 'string') return;
            if (listed.has(needed))
                report(
                    ['roles', i, 'requires', j],
                    `${show(needed)} is listed twice`,
                );
            else if (needed === id)
                report(
                    ['roles', i, 'requires', j],
                    `${show(needed)} can't require itself`,
                );
            else if (!roleIds.has(needed))
                report(
                    ['roles', i, 'requires', j],
                    `${show(needed)} isn't a role`,
                );
            listed.add(needed);
        });
    });
    const scenarioIds = new Set<string>();
    list(record(catalogue).scenarios).forEach((s, i) => {
        if (typeof s.id === 'string') {
            if (scenarioIds.has(s.id))
                report(['scenarios', i, 'id'], `${show(s.id)} is already used`);
            scenarioIds.add(s.id);
        }
        for (const key of Object.keys(record(s.models)))
            if (Array.isArray(rawRoles) && !roleIds.has(key))
                report(
                    ['scenarios', i, 'models', key],
                    `${show(key)} isn't a role`,
                );
    });
    if (!Array.isArray(rawRoles)) return;
    groups.forEach((g, i) => {
        if (typeof g.id === 'string' && !roles.some((r) => r.group === g.id))
            report(['groups', i], `no role is in the group ${show(g.id)}`);
    });
}

export const catalogueSchema = z
    .strictObject({
        groups: z.array(group),
        roles: z.array(role).min(1, { error: 'there are no roles' }),
        scenarios: z.array(scenario).default([]),
    })
    .superRefine(
        (value, ctx) =>
            crossReferences(value, (path, message) =>
                ctx.addIssue({ code: 'custom', path, message }),
            ),
        { when: () => true },
    );

export type CatalogueInput = z.input<typeof catalogueSchema>;
export type Role = z.output<typeof role>;
export type Group = z.output<typeof group>;
export type Scenario = z.output<typeof scenario>;

export interface Catalogue {
    /** In display order. */
    roles: Role[];
    /** Role ids in catalogue order. */
    ids: string[];
    /** In display order. */
    groups: Group[];
    /** In display order. */
    scenarios: Scenario[];
}

function pathText(path: readonly PropertyKey[]): string {
    let out = '';
    for (const part of path)
        out +=
            typeof part === 'number'
                ? `[${part}]`
                : `${out === '' ? '' : '.'}${String(part)}`;
    return out === '' ? '(top level)' : out;
}

function valueAt(value: unknown, path: readonly PropertyKey[]): unknown {
    return path.reduce<unknown>((v, part) => record(v)[String(part)], value);
}

/** One "path: reason" line per problem with a catalogue, or none. */
export function catalogueIssues(raw: unknown): string[] {
    const result = catalogueSchema.safeParse(raw);
    if (result.success) return [];
    return result.error.issues.flatMap((issue) => {
        if (issue.code === 'unrecognized_keys')
            return issue.keys.map(
                (key) => `${pathText([...issue.path, key])}: unknown key`,
            );
        if (issue.code === 'invalid_type') {
            const value = valueAt(raw, issue.path);
            const kind =
                issue.expected === 'array'
                    ? 'a list'
                    : `${issue.expected === 'object' ? 'an' : 'a'} ${issue.expected}`;
            return [
                `${pathText(issue.path)}: ${value === undefined ? 'is missing' : `must be ${kind}, not ${show(value)}`}`,
            ];
        }
        return [`${pathText(issue.path)}: ${issue.message}`];
    });
}

export function validateCatalogue(
    raw: unknown,
    warn: (text: string) => void = writeErr,
): Catalogue {
    const issues = catalogueIssues(raw);
    if (issues.length > 0) {
        for (const issue of issues) warn(`error: catalogue.ts: ${issue}\n`);
        throw new Die("shield's role catalogue (catalogue.ts) is not valid");
    }
    const { groups, roles, scenarios } = catalogueSchema.parse(raw);
    return { roles, ids: roles.map((r) => r.id), groups, scenarios };
}
