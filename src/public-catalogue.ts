import { catalogue } from '../catalogue.ts';

export interface ShieldRole {
    /** What `--roles` and `--add-roles` take. */
    readonly id: string;
    readonly name: string;
    readonly description: string;
    readonly group: string;
    /** Role ids that must be installed with it, or the installer refuses it. */
    readonly requires: readonly string[];
}

export interface ShieldGroup {
    readonly id: string;
    readonly name: string;
    readonly roles: readonly ShieldRole[];
}

export const roles: readonly ShieldRole[] = Object.freeze(
    catalogue.roles.map((r) =>
        Object.freeze({
            id: r.id,
            name: r.name,
            description: r.job,
            group: r.group,
            requires: Object.freeze([...r.requires]),
        }),
    ),
);

export const groups: readonly ShieldGroup[] = Object.freeze(
    catalogue.groups.map((g) =>
        Object.freeze({
            id: g.id,
            name: g.name,
            roles: Object.freeze(roles.filter((r) => r.group === g.id)),
        }),
    ),
);
