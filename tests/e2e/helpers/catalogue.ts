import { loadCatalogue } from '../../../src/catalogue.ts';
import { ROOT } from './run.ts';

const catalogue = await loadCatalogue(ROOT);

/** Role ids in catalogue order. */
export const ROLES = catalogue.roles.map((r) => r.id);
export const ALL_ROLES = ROLES.join(' ');

export interface Models {
    claudeModel: string;
    claudeEffort: string;
    codexModel: string;
    codexEffort: string;
    cursorModel: string;
    cursorReadonly: string;
}

function role(id: string) {
    const found = catalogue.roles.find((r) => r.id === id);
    if (!found) throw new Error(`no role ${id} in the catalogue`);
    return found;
}

/** Where a role's agent source lives in shield's own folder. */
export function agentSource(id: string): string {
    return `.claude/agents/${role(id).group}/shield-${id}.md`;
}

export function roleName(id: string): string {
    return role(id).name;
}

/** A role's models; an effort the catalogue leaves out is "". */
export function models(id: string): Models {
    const { models: m, cursorReadonly } = role(id);
    return {
        claudeModel: m.claude.model,
        claudeEffort: m.claude.effort ?? '',
        codexModel: m.codex.model,
        codexEffort: m.codex.effort ?? '',
        cursorModel: m.cursor.model,
        cursorReadonly: String(cursorReadonly),
    };
}

export const SKILLS = [
    'shield',
    'shield-plan',
    'shield-review',
    'shield-ticket',
    'shield-init',
];

/** The software commands that install without a ticket source. */
const DEFAULT_SKILLS = SKILLS.filter((s) => s !== 'shield-ticket');

// The roles any of which install a command; the other commands install for every role.
const COMMAND_USERS: Record<string, string[]> = {
    shield: ['architect', 'reviewer', 'tester'],
    'shield-plan': ['architect'],
    'shield-review': ['reviewer', 'tester'],
};

/** The software commands installed with these roles, without a ticket source. */
export function commandsFor(roles: readonly string[]): string[] {
    return DEFAULT_SKILLS.filter(
        (s) => COMMAND_USERS[s]?.some((r) => roles.includes(r)) ?? true,
    );
}

/** Installed only with a ticket source, the commands' copies by tool. */
export const TICKET_FILES = [
    '.agents/tickets.md',
    '.agents/templates/queue.md',
    '.agents/templates/ticket.md',
];
export const TICKET_COMMANDS = [
    '.claude/skills/shield-ticket/SKILL.md',
    '.agents/skills/shield-ticket/SKILL.md',
];

export const CORE = [
    '.agents/README.md',
    '.agents/dispatcher.md',
    '.agents/handoffs.md',
    '.agents/models.md',
    '.agents/roles.md',
    '.agents/shield.manifest',
    '.skills/principles.md',
    '.skills/registry.md',
    '.skills/local.md',
    '.skills/tools.md',
    '.memory/README.md',
    '.memory/project.md',
    '.memory/product.md',
    '.memory/workflow.md',
    '.memory/commands.md',
    'AGENTS.md',
    '.gitignore',
];
export const CLAUDE_FILES = [
    'CLAUDE.md',
    ...ROLES.map((r) => `.claude/agents/shield-${r}.md`),
    ...DEFAULT_SKILLS.map((s) => `.claude/skills/${s}/SKILL.md`),
];
export const CODEX_FILES = ROLES.map((r) => `.codex/agents/shield-${r}.toml`);
export const CURSOR_FILES = ROLES.map((r) => `.cursor/agents/shield-${r}.md`);
export const SHARED_SKILLS = DEFAULT_SKILLS.map(
    (s) => `.agents/skills/${s}/SKILL.md`,
);
export const INSTALLED = [
    ...CORE,
    ...CLAUDE_FILES,
    ...CODEX_FILES,
    ...CURSOR_FILES,
    ...SHARED_SKILLS,
];

/** With all tools, in the order Claude Code, Codex, Cursor. */
export function roleFiles(id: string): string[] {
    return [
        `.claude/agents/shield-${id}.md`,
        `.codex/agents/shield-${id}.toml`,
        `.cursor/agents/shield-${id}.md`,
    ];
}
