import { type Catalogue, roleName } from "./catalogue.ts";
import { Die } from "./die.ts";
import { lower, padEnd, words } from "./text.ts";

export type Resolved = { ok: true; roles: string[] } | { ok: false; error: string };

/** Turns a --roles list (names, groups or all) into role ids in catalogue order, or says what is wrong. */
export function resolveRoles(catalogue: Catalogue, list: string): Resolved {
  const { roles } = catalogue;
  const index = new Map<string, number>(); // last row wins for a repeated id
  roles.forEach((r, i) => index.set(r.id, i));
  const groups = new Set(roles.map((r) => r.group));
  const given = words(lower(list.replace(/,/g, " ")));
  if (given.length === 0) return { ok: false, error: "No roles given" };

  const picked = new Set<number>();
  for (const word of given) {
    if (word === "all") roles.forEach((_, i) => picked.add(i));
    else if (groups.has(word)) roles.forEach((r, i) => r.group === word && picked.add(i));
    else if (index.has(word)) picked.add(index.get(word)!);
    else {
      const shown = Buffer.from(word).toString("latin1").replace(/[^a-z0-9-]/g, "?");
      return { ok: false, error: `Not a role: ${shown}` };
    }
  }

  let need = "";
  roles.forEach((r, i) => {
    if (!picked.has(i) || r.requires === "-") return;
    for (const q of r.requires.split(",")) {
      const at = index.get(q);
      if (at === undefined || !picked.has(at)) need += `${need === "" ? "" : "; "}${r.id} needs ${q}`;
    }
  });
  if (need !== "") return { ok: false, error: `Missing roles: ${need}` };
  return { ok: true, roles: roles.filter((_, i) => picked.has(i)).map((r) => r.id) };
}

export function roleHint(catalogue: Catalogue): string {
  return `Choose from roles (${catalogue.ids.join(" ")}), groups (${catalogue.groups.join(", ")}) or all.`;
}

/** "A, B and C" from role ids. */
export function joinNames(catalogue: Catalogue, ids: readonly string[]): string {
  let out = "";
  ids.forEach((id, i) => {
    const name = roleName(catalogue, id);
    if (i === 0) out = name;
    else if (i === ids.length - 1) out += ` and ${name}`;
    else out += `, ${name}`;
  });
  return out;
}

/** The lines the role prompt prints before it asks. */
export function promptIntro(catalogue: Catalogue): string[] {
  const out = [`Choose the roles to install: names separated by commas, a group (${catalogue.groups.join(", ")}) or all.`];
  for (const group of catalogue.groups) {
    out.push("", group.charAt(0).toUpperCase() + group.slice(1));
    for (const r of catalogue.roles) {
      if (r.group !== group) continue;
      const label = r.requires === "-" ? "" : ` (needs ${r.requires.replace(/,/g, ", ")})`;
      out.push(`  ${padEnd(r.id, 16)}${r.job}${label}`);
    }
  }
  out.push("");
  return out;
}

export interface PromptIo {
  write(text: string): void;
  warn(text: string): void;
  /** One line of input without its newline, or null at the end of input. */
  readLine(): string | null;
}

/** Asks which roles to install until the answer is valid. */
export function promptRoles(catalogue: Catalogue, io: PromptIo): string[] {
  for (const line of promptIntro(catalogue)) io.write(`${line}\n`);
  for (;;) {
    io.write("Roles: ");
    const answer = io.readLine();
    if (answer === null) {
      io.write("\n");
      throw new Die("no roles were chosen, so nothing was installed. Pass --roles, for example --roles delivery.");
    }
    const result = resolveRoles(catalogue, answer);
    if (result.ok) return result.roles;
    io.warn(`${result.error}. Try again.\n`);
  }
}
