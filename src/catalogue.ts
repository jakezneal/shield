import { z } from "zod";
import { Die } from "./die.ts";
import { lines, lower, trimBlanks } from "./text.ts";

export interface Role {
  id: string;
  group: string;
  /** "-" for none, otherwise comma-separated role ids. */
  requires: string;
  name: string;
  job: string;
}

export interface Catalogue {
  roles: Role[];
  /** Role ids in catalogue order. A repeated id is repeated here, as before. */
  ids: string[];
  /** Group names in order of first appearance. */
  groups: string[];
}

const slug = z.string().regex(/^[a-z][a-z0-9-]*$/);
const roleRow = z.object({
  id: slug,
  group: slug,
  requires: z.string().regex(/^(-|[a-z][a-z0-9,-]*)$/),
  name: z.string(),
  job: z.string().min(1),
});

/** Reads .agents/roles.md: one table row per role (name, group, requires, job). */
export function parseCatalogue(text: string): Catalogue {
  const roles: Role[] = [];
  for (const line of lines(text)) {
    if (!/^[ \t]*\|/.test(line)) continue;
    const f = line.split("|");
    const name = trimBlanks(f[1] ?? "");
    const lowerName = lower(name);
    if (lowerName === "role" || /^:?-+:?$/.test(name)) continue;
    const row = roleRow.safeParse({
      id: lowerName.replace(/[ \t]+/g, "-"),
      group: lower(f[2] ?? "").replace(/[ \t]/g, ""),
      requires: lower(f[3] ?? "").replace(/[ \t]/g, "") || "-",
      name,
      job: trimBlanks(f[4] ?? ""),
    });
    if (!row.success) throw new Die(".agents/roles.md has a malformed row");
    roles.push(row.data);
  }
  if (roles.length === 0) throw new Die(".agents/roles.md lists no roles");
  return {
    roles,
    ids: roles.map((r) => r.id),
    groups: [...new Set(roles.map((r) => r.group))],
  };
}

/** The display name of a role, from the first row with that id, or "" if there is none. */
export function roleName(catalogue: Catalogue, id: string): string {
  return catalogue.roles.find((r) => r.id === id)?.name ?? "";
}

/**
 * One cell of .agents/models.md for a role, without spaces or backticks. Columns
 * count from the role name (2): Claude Code model (3), its effort (4), Codex
 * model (5), its effort (6), Cursor model (7). Empty when the role or cell is missing.
 */
export function modelCell(text: string, role: string, column: number): string {
  for (const line of lines(text)) {
    if (!/^[ \t]*\|/.test(line)) continue;
    const f = line.split("|");
    const id = lower(trimBlanks(f[1] ?? "")).replace(/[ \t]+/g, "-");
    if (id === role) return (f[column - 1] ?? "").replace(/[ \t`]/g, "");
  }
  return "";
}

/** A model name is present and safe to write into an agent file. */
export function checkModel(role: string, what: string, value: string): void {
  const name = z
    .string()
    .min(1, { error: `.agents/models.md has no ${what} for ${role}` })
    .regex(/^[\][A-Za-z0-9._:=/-]+$/, { error: (issue) => `.agents/models.md: '${String(issue.input)}' isn't a valid ${what} for ${role}` });
  const result = name.safeParse(value);
  if (!result.success) throw new Die(result.error.issues[0]!.message);
}
