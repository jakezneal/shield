import type { Catalogue } from "./catalogue.ts";

export const MANIFEST = ".agents/shield.manifest";
export const SEED_FILES = [
  ".skills/local.md",
  ".skills/tools.md",
  ".memory/project.md",
  ".memory/commands.md",
  ".memory/decisions.md",
  ".memory/pitfalls.md",
  ".memory/product.md",
  ".memory/workflow.md",
];
export const ALL_TOOLS = "claude codex cursor";
export const MD_START = "<!-- shield:start";
export const MD_END = "<!-- shield:end";
export const GI_START = "# shield:start";
export const GI_END = "# shield:end";

/** Everything one run of the installer knows and changes. */
export interface Context {
  /** The shield folder the installer runs from. */
  srcDir: string;
  /** The project being changed. */
  target: string;
  version: string;
  dryRun: boolean;
  force: boolean;
  /** Names the .shield/backups folder for this run. */
  stamp: string;
  /** The chosen tools, space-separated. */
  tools: string;
  /** The chosen roles, in catalogue order. */
  roles: string[];
  catalogue: Catalogue;
  /** Every file to install, as it will be written, by path. */
  stage: Map<string, string>;
  /** The paths of the managed files, sorted. */
  managed: string[];
  /** The project's manifest as it was when the run started. */
  oldManifest: string;
  /** The manifest lines for the files this run installs. */
  newManifest: string[];
  changes: number;
  keptEdits: boolean;
}

export function toolList(tools: string): string[] {
  return tools.split(/[ \t\n]+/).filter((t) => t !== "");
}

export function hasTool(ctx: Context, tool: string): boolean {
  return ` ${ctx.tools} `.includes(` ${tool} `);
}

export function hasRole(ctx: Context, id: string): boolean {
  return ctx.roles.includes(id);
}
