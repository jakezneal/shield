import type { Catalogue } from './catalogue.ts';
import type { TicketSourceType } from './tickets.ts';

export const MANIFEST = '.agents/shield.manifest';
export const SEED_FILES = [
    '.skills/local.md',
    '.skills/tools.md',
    '.memory/project.md',
    '.memory/commands.md',
    '.memory/product.md',
    '.memory/workflow.md',
];
export const ALL_TOOLS = 'claude codex cursor';
export const DEFAULT_TOOLS = 'claude';
export const MD_START = '<!-- shield:start';
export const MD_END = '<!-- shield:end';
export const GI_START = '# shield:start';
export const GI_END = '# shield:end';
/** Shield's guidance for Claude Code in a local install, in place of the AGENTS.md section. */
export const LOCAL_RULES = '.claude/rules/shield.md';

export interface Context {
    srcDir: string;
    target: string;
    version: string;
    dryRun: boolean;
    force: boolean;
    /** Writes nothing to AGENTS.md, CLAUDE.md or .gitignore (--local). */
    local: boolean;
    /** Names the .shield/backups folder for this run. */
    stamp: string;
    /** The chosen tools, space-separated. */
    tools: string;
    /** The chosen roles, in catalogue order. */
    roles: string[];
    /** The ticket source in effect. */
    ticketSource: TicketSourceType;
    catalogue: Catalogue;
    /** Contents as they will be written, by path. */
    stage: Map<string, string>;
    /** The paths of the managed files, sorted. */
    managed: string[];
    /** The project's manifest as it was when the run started. */
    oldManifest: string;
    newManifest: string[];
    changes: number;
    keptEdits: boolean;
}

export function toolList(tools: string): string[] {
    return tools.split(/[ \t\n]+/).filter((t) => t !== '');
}

export function hasTool(ctx: Context, tool: string): boolean {
    return ` ${ctx.tools} `.includes(` ${tool} `);
}

export function hasRole(ctx: Context, id: string): boolean {
    return ctx.roles.includes(id);
}
