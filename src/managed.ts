import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname as dirnameOf, join } from 'node:path';
import {
    checkAgentSource,
    genCodex,
    genCursor,
    renderAgent,
    roleTools,
} from './agents.ts';
import { withoutMarkerLines } from './blocks.ts';
import { roleName } from './catalogue.ts';
import {
    type Context,
    hasRole,
    hasTool,
    LOCAL_RULES,
    MANIFEST,
    MD_END,
    MD_START,
    SEED_FILES,
    toolList,
} from './context.ts';
import { Die } from './die.ts';
import {
    at,
    backup,
    copyIn,
    exists,
    hashFile,
    isDangling,
    isFile,
    notice,
    readFailure,
    readOptional,
    readText,
    removeFile,
    report,
    sameAsStaged,
} from './files.ts';
import { writeErr } from './io.ts';
import {
    manifestPaths,
    recordedHash,
    serialiseManifest,
    sha256,
} from './manifest.ts';
import { conditionHolds, renderDoc, type SETTING_TERMS } from './markers.ts';
import { joinNames } from './roles.ts';
import { buildMechanics, stageSkill } from './skills.ts';
import { fillTables, tablesFor } from './tables.ts';
import { lines, sortUnique, words } from './text.ts';
import { TicketSource, withSource } from './tickets.ts';

/** Paths are from the source folder. Symlinks are not followed. */
function filesBelow(srcDir: string, rel: string): string[] {
    const out: string[] = [];
    let entries;
    try {
        entries = readdirSync(join(srcDir, rel), { withFileTypes: true });
    } catch {
        return out;
    }
    for (const entry of entries) {
        const path = `${rel}/${entry.name}`;
        if (entry.isDirectory()) out.push(...filesBelow(srcDir, path));
        else if (entry.isFile()) out.push(path);
    }
    return out;
}

function skillFiles(ctx: Context): string[] {
    return filesBelow(ctx.srcDir, '.claude/skills').filter(
        (p) =>
            p.endsWith('/SKILL.md') &&
            p.startsWith('.claude/skills/shield') &&
            needed(ctx, p),
    );
}

export function agentSource(ctx: Context, id: string): string {
    const role = ctx.catalogue.roles.find((r) => r.id === id)!; // ctx.roles holds catalogue roles only
    return `.claude/agents/${role.group}/shield-${id}.md`;
}

/** Procedures, scripts and commands only some roles or settings use, keyed by source path. Anything else installs for every role. */
export const INSTALL_CONDITIONS = {
    '.agents/ideas.md': 'market-researcher',
    '.agents/jobs.md': 'job-scout',
    '.agents/job-sources.md': 'job-scout',
    '.agents/marketing.md': 'marketing-strategist',
    '.agents/sales.md': 'lead-researcher',
    '.agents/social.md': 'social-strategist',
    '.agents/legal.md': 'legal-analyst',
    '.agents/tickets.md': 'tickets',
    '.agents/templates/queue.md': 'tickets',
    '.agents/templates/ticket.md': 'tickets',
    '.agents/scripts/shield-jobs.mjs': 'job-scout',
    '.agents/scripts/shield-site-check.mjs': 'technical-auditor',
    '.agents/scripts/shield-backlog.mjs': 'lead-researcher product-manager',
    '.agents/scripts/shield-docs.mjs': 'legal-analyst',
    '.agents/scripts/shield-memory.mjs':
        'architect|developer|reviewer|tester|product-owner|product-manager|writer|editor',
    '.memory/templates/memory-record.md':
        'architect|developer|reviewer|tester|product-owner|product-manager|writer|editor',
    '.claude/skills/shield/SKILL.md': 'architect|reviewer|tester|editor',
    '.claude/skills/shield-plan/SKILL.md': 'architect',
    '.claude/skills/shield-review/SKILL.md': 'reviewer|tester|editor',
    '.claude/skills/shield-ticket/SKILL.md': 'tickets',
    '.claude/skills/shield-idea/SKILL.md': 'market-researcher',
    '.claude/skills/shield-jobs/SKILL.md': 'job-scout',
    '.claude/skills/shield-market/SKILL.md': 'marketing-strategist',
    '.claude/skills/shield-sales/SKILL.md': 'lead-researcher',
    '.claude/skills/shield-social/SKILL.md': 'social-strategist',
    '.claude/skills/shield-legal/SKILL.md': 'legal-analyst',
} satisfies Record<string, string>;

const conditions: Readonly<Record<string, string | undefined>> =
    INSTALL_CONDITIONS;

/** The marker setting terms that hold. */
function settingTerms(ctx: Context): (typeof SETTING_TERMS)[number][] {
    return ctx.ticketSource === TicketSource.None ? [] : ['tickets'];
}

function needed(ctx: Context, source: string): boolean {
    const condition = conditions[source];
    return (
        condition === undefined ||
        conditionHolds(condition, [...ctx.roles, ...settingTerms(ctx)])
    );
}

/** True for a file that isn't installed because the project has no ticket source. */
function needsTickets(ctx: Context, path: string): boolean {
    if (ctx.ticketSource !== TicketSource.None) return false;
    const source = path.replace(/^\.agents\/skills\//, '.claude/skills/');
    return words(conditions[source] ?? '').some((term) =>
        term.split('|').includes('tickets'),
    );
}

export function listManaged(ctx: Context): string[] {
    for (const id of ctx.roles) {
        const source = agentSource(ctx, id);
        if (!isFile(join(ctx.srcDir, source))) {
            throw new Die(
                `the source for the ${id} role wasn't found (${source} in ${ctx.srcDir})`,
            );
        }
    }
    const paths = [
        ...filesBelow(ctx.srcDir, '.agents'),
        ...filesBelow(ctx.srcDir, '.memory/templates'),
    ].filter(
        (p) =>
            (p.endsWith('.md') ||
                (p.startsWith('.agents/scripts/') && p.endsWith('.mjs'))) &&
            needed(ctx, p),
    );
    paths.push(
        '.skills/principles.md',
        '.skills/registry.md',
        '.memory/README.md',
    );
    for (const id of ctx.roles) {
        if (hasTool(ctx, 'claude'))
            paths.push(`.claude/agents/shield-${id}.md`);
        if (hasTool(ctx, 'codex'))
            paths.push(`.codex/agents/shield-${id}.toml`);
        if (hasTool(ctx, 'cursor'))
            paths.push(`.cursor/agents/shield-${id}.md`);
    }
    if (hasTool(ctx, 'claude'))
        paths.push('.claude/hooks/shield-save-report.mjs', ...skillFiles(ctx));
    if (ctx.local && hasTool(ctx, 'claude')) paths.push(LOCAL_RULES);
    if (hasTool(ctx, 'codex') || hasTool(ctx, 'cursor')) {
        paths.push(
            ...skillFiles(ctx).map((p) =>
                p.replace(/^\.claude\/skills\//, '.agents/skills/'),
            ),
        );
    }
    return sortUnique(paths);
}

// Every file is installed from the stage: shield's own copy filtered to the chosen
// roles, with its tables generated from the catalogue, except that agents and
// commands are generated (one file per role and tool, one file per command), and
// Claude Code agents get the project's extra tools from .skills/tools.md.

function readSource(ctx: Context, rel: string): string | undefined {
    return readText(join(ctx.srcDir, rel));
}

/** Its error messages are those earlier releases printed, which tests/parity.sh compares. */
function renderOrDie(
    ctx: Context,
    label: string,
    text: string | undefined,
    dieLabel: string,
): string {
    let result =
        text === undefined
            ? ({ ok: false, error: '' } as const)
            : renderDoc(
                  label,
                  text,
                  ctx.roles,
                  ctx.catalogue.ids,
                  settingTerms(ctx),
              );
    // tables are filled afterwards, so that marker errors give the source's line numbers
    if (result.ok)
        result = fillTables(
            label,
            result.text,
            tablesFor(ctx.catalogue, ctx.roles),
        );
    if (!result.ok) {
        if (result.error !== '') writeErr(`error: ${result.error}\n`);
        throw new Die(`couldn't prepare ${dieLabel} for these roles`);
    }
    return result.text;
}

function globMatch(path: string, prefix: string, suffix: string): boolean {
    return (
        path.length >= prefix.length + suffix.length &&
        path.startsWith(prefix) &&
        path.endsWith(suffix)
    );
}

function stageAgent(
    ctx: Context,
    tool: string,
    path: string,
    toolsTable: () => string | undefined,
): string {
    let id = path.slice(path.lastIndexOf('/shield-') + '/shield-'.length);
    if (id.includes('.')) id = id.slice(0, id.lastIndexOf('.'));
    const source = agentSource(ctx, id);
    const base = renderOrDie(ctx, source, readSource(ctx, source), source);
    checkAgentSource(id, base, source);
    if (tool === 'claude') {
        const extra = roleTools(toolsTable(), id, (m) =>
            writeErr(`warning: ${m}\n`),
        );
        return renderAgent(base, extra);
    }
    const role = ctx.catalogue.roles.find((r) => r.id === id)!; // only catalogue roles have managed agents
    if (tool === 'codex') return genCodex(id, base, role.models.codex);
    return genCursor(id, base, role.models.cursor.model, role.cursorReadonly);
}

function stageSkillFile(
    ctx: Context,
    source: string,
    mechanics: string,
    dropHint: boolean,
): string {
    const text = readSource(ctx, source);
    const filled =
        text === undefined ? null : stageSkill(text, mechanics, dropHint);
    if (filled === null)
        throw new Die(`${source} needs exactly one complete mechanics block`);
    return renderOrDie(ctx, source, filled, source);
}

export function stageFiles(ctx: Context): void {
    const parts: string[] = [];
    for (const tool of toolList(ctx.tools)) {
        const text = isFile(join(ctx.srcDir, `.${tool}/shield-mechanics.md`))
            ? readSource(ctx, `.${tool}/shield-mechanics.md`)
            : undefined;
        if (text === undefined)
            throw new Die(
                `shield's steps for ${tool} weren't found (.${tool}/shield-mechanics.md in ${ctx.srcDir})`,
            );
        parts.push(text);
    }
    const mechanics = buildMechanics(parts);

    let toolsTable: string | undefined | null = null;
    const tools = () =>
        toolsTable === null
            ? (toolsTable = readOptional(ctx, '.skills/tools.md'))
            : toolsTable;

    ctx.stage = new Map();
    for (const f of [...ctx.managed, ...SEED_FILES]) {
        let content: string;
        if (f === LOCAL_RULES) {
            const template = readSource(ctx, 'templates/AGENTS.block.md');
            if (template === undefined)
                throw new Die(
                    `shield's AGENTS.md section wasn't found (templates/AGENTS.block.md in ${ctx.srcDir})`,
                );
            content = withoutMarkerLines(template, MD_START, MD_END);
        } else if (globMatch(f, '.claude/agents/shield-', '.md'))
            content = stageAgent(ctx, 'claude', f, tools);
        else if (globMatch(f, '.codex/agents/shield-', '.toml'))
            content = stageAgent(ctx, 'codex', f, tools);
        else if (globMatch(f, '.cursor/agents/shield-', '.md'))
            content = stageAgent(ctx, 'cursor', f, tools);
        else if (globMatch(f, '.claude/skills/', '/SKILL.md'))
            content = stageSkillFile(ctx, f, mechanics, false);
        else if (globMatch(f, '.agents/skills/', '/SKILL.md')) {
            content = stageSkillFile(
                ctx,
                `.claude/skills/${f.slice('.agents/skills/'.length)}`,
                mechanics,
                true,
            );
        } else if (f.endsWith('.md'))
            content = renderOrDie(ctx, f, readSource(ctx, f), f);
        else content = readSource(ctx, f) ?? '';
        if (f === '.memory/workflow.md')
            content = withSource(content, ctx.ticketSource);
        ctx.stage.set(f, content);
    }
}

function stagedHash(ctx: Context, rel: string): string {
    return sha256(ctx.stage.get(rel) ?? '');
}

/** The hash of a project file, or "" when it can't be read: shield then treats it as edited and carries on. */
function currentHash(ctx: Context, rel: string): string {
    try {
        return hashFile(at(ctx, rel));
    } catch (e) {
        writeErr(
            `warning: couldn't read ${rel} (${readFailure(e)}), so it is treated as edited\n`,
        );
        return '';
    }
}

const UpdateAction = {
    None: 'none',
    Update: 'update',
    Replace: 'replace',
    Keep: 'keep',
    WriteBeside: 'write-beside',
} as const;
type UpdateActionType = (typeof UpdateAction)[keyof typeof UpdateAction];

function updateAction(
    current: string,
    next: string,
    recorded: string,
    force: boolean,
): UpdateActionType {
    if (current === next) return UpdateAction.None;
    if (recorded !== '' && current === recorded) return UpdateAction.Update;
    if (force) return UpdateAction.Replace;
    if (recorded !== '' && next === recorded) return UpdateAction.Keep; // edited locally, and shield has nothing new for it
    return UpdateAction.WriteBeside;
}

export function newVersionPaths(ctx: Context): string[] {
    return ctx.managed
        .filter((f) => {
            if (!exists(at(ctx, f))) return false;
            let current = '';
            try {
                current = hashFile(at(ctx, f));
            } catch {
                // updateManaged warns about it
            }
            return (
                updateAction(
                    current,
                    stagedHash(ctx, f),
                    recordedHash(ctx.oldManifest, f),
                    ctx.force,
                ) === UpdateAction.WriteBeside
            );
        })
        .map((f) => `${f}.shield-new`);
}

/**
 * Refuses, before anything is written, two things in the way of a write. A symlink
 * that points to nothing, at a managed or seed path or another the run is going to
 * write: writing through it would create a file wherever it points, even outside the
 * project. And a folder (or anything else that isn't a file) where the run would
 * write a file: at one of the others, or with --force at a managed path.
 * The marked sections skip every symlink, and backups check their own path.
 */
export function checkWritePaths(ctx: Context, others: readonly string[]): void {
    const dangling = [...ctx.managed, ...SEED_FILES, ...others].filter((p) =>
        isDangling(at(ctx, p)),
    );
    const folders = [...others, ...(ctx.force ? ctx.managed : [])].filter(
        (p) => exists(at(ctx, p)) && !isFile(at(ctx, p)),
    );
    const list = (paths: readonly string[]) =>
        paths.map((p) => `  ${p}\n`).join('');
    if (dangling.length > 0)
        writeErr(
            `shield won't write through symlinks that point to nothing:\n${list(dangling)}`,
        );
    if (folders.length > 0)
        writeErr(
            `shield can't write a file where there is a folder:\n${list(folders)}`,
        );
    const remedies: string[] = [];
    if (dangling.length > 0) remedies.push('remove or repair these links');
    if (folders.length > 0) remedies.push('move or remove these folders');
    if (remedies.length === 0) return;
    const remedy = remedies.join(', and ');
    throw new Die(
        `nothing was changed. ${remedy.charAt(0).toUpperCase()}${remedy.slice(1)}, then rerun.`,
    );
}

export function installManaged(ctx: Context): void {
    let conflicts = '';
    for (const f of ctx.managed) {
        if (exists(at(ctx, f)) && !sameAsStaged(ctx, f, at(ctx, f)))
            conflicts += `  ${f}\n`;
    }
    if (conflicts !== '' && !ctx.force) {
        writeErr(
            `These files already exist and were not installed by shield:\n${conflicts}`,
        );
        throw new Die(
            'nothing was changed. Move them aside, or rerun with --force to back them up and replace them.',
        );
    }
    for (const f of ctx.managed) {
        if (!exists(at(ctx, f))) {
            copyIn(ctx, f);
            report(ctx, 'added', f);
        } else if (!sameAsStaged(ctx, f, at(ctx, f))) {
            backup(ctx, f);
            copyIn(ctx, f);
            report(
                ctx,
                'replaced',
                `${f} (original saved in .shield/backups/${ctx.stamp}/)`,
            );
        }
        ctx.newManifest.push(`${stagedHash(ctx, f)}  ${f}`);
    }
}

function agentFileFor(ctx: Context, id: string): string {
    const first = toolList(ctx.tools)[0];
    if (first === 'claude') return `.claude/agents/shield-${id}.md`;
    if (first === 'codex') return `.codex/agents/shield-${id}.toml`;
    if (first === 'cursor') return `.cursor/agents/shield-${id}.md`;
    return '';
}

/** An edited file kept in this update that still mentions the path: it would stop working without it. */
function readBy(
    ctx: Context,
    keptEdited: readonly string[],
    path: string,
): string {
    for (const k of keptEdited) {
        if (k === path) continue;
        try {
            if (readFileSync(at(ctx, k)).includes(Buffer.from(path))) return k;
        } catch {
            // unreadable: it can't mention the file
        }
    }
    return '';
}

function retiredNote(ctx: Context, path: string): string {
    if (needsTickets(ctx, path))
        return 'you edited it; not used without a ticket source, so delete it when ready';
    if (path.startsWith('.agents/') && path.endsWith('.md')) {
        const id = path.slice('.agents/'.length, -'.md'.length);
        if (` ${ctx.catalogue.ids.join(' ')} `.includes(` ${id} `)) {
            if (hasRole(ctx, id)) {
                return `you edited it. Shield no longer reads it: the role's text is now in ${agentFileFor(ctx, id)}. Move your changes there, then delete it`;
            }
            return "you edited it. Shield no longer reads it: a role's text is now in its agent file. Delete it when ready";
        }
    }
    if (
        path === '.claude/skills/shield/mechanics.md' ||
        path === '.codex/shield-mechanics.md' ||
        path === '.cursor/rules/shield-mechanics.mdc'
    ) {
        return 'you edited it. Shield no longer reads it: each shield command now holds the steps for your tools. Delete it when ready';
    }
    return 'you edited it; no longer part of shield for these tools and roles, so delete it when ready';
}

export function updateManaged(ctx: Context): void {
    const keptEdited: string[] = [];
    for (const f of ctx.managed) {
        const srcHash = stagedHash(ctx, f);
        const oldHash = recordedHash(ctx.oldManifest, f);
        if (!exists(at(ctx, f))) {
            copyIn(ctx, f);
            report(ctx, oldHash !== '' ? 'restored' : 'added', f);
        } else {
            const action = updateAction(
                currentHash(ctx, f),
                srcHash,
                oldHash,
                ctx.force,
            );
            if (action === UpdateAction.Update) {
                copyIn(ctx, f);
                report(ctx, 'updated', f);
            } else if (action === UpdateAction.Replace) {
                backup(ctx, f);
                copyIn(ctx, f);
                report(
                    ctx,
                    'replaced',
                    `${f} (your version saved in .shield/backups/${ctx.stamp}/)`,
                );
            } else if (action === UpdateAction.Keep) {
                keptEdited.push(f);
            } else if (action === UpdateAction.WriteBeside) {
                copyIn(ctx, f, `${f}.shield-new`);
                report(
                    ctx,
                    'kept',
                    `${f} (you edited it; new version in ${f}.shield-new)`,
                );
                keptEdited.push(f);
                ctx.keptEdits = true;
            }
        }
        ctx.newManifest.push(`${srcHash}  ${f}`);
    }

    // Files shield no longer ships. One that an edited file you kept still mentions
    // stays (and stays in the manifest) until you've merged that file.
    const managed = new Set(ctx.managed);
    for (const f of manifestPaths(ctx.oldManifest)) {
        if (managed.has(f)) continue;
        if (!exists(at(ctx, f))) continue;
        const by = readBy(ctx, keptEdited, f);
        if (by !== '') {
            ctx.newManifest.push(`${recordedHash(ctx.oldManifest, f)}  ${f}`);
            notice(
                'kept',
                `${f} (shield no longer ships it, but your edited ${by} still reads it. Merge shield's new version of that file, and the next update removes this one)`,
            );
        } else if (currentHash(ctx, f) === recordedHash(ctx.oldManifest, f)) {
            removeFile(ctx, f);
            report(
                ctx,
                'removed',
                needsTickets(ctx, f)
                    ? `${f} (not used without a ticket source)`
                    : `${f} (no longer part of shield for these tools and roles)`,
            );
        } else {
            notice('kept', `${f} (${retiredNote(ctx, f)})`);
        }
    }
}

export function uninstallManaged(ctx: Context): void {
    for (const f of manifestPaths(ctx.oldManifest)) {
        if (exists(at(ctx, `${f}.shield-new`))) {
            removeFile(ctx, `${f}.shield-new`);
            report(ctx, 'removed', `${f}.shield-new`);
        }
        if (!exists(at(ctx, f))) continue;
        if (currentHash(ctx, f) === recordedHash(ctx.oldManifest, f)) {
            removeFile(ctx, f);
            report(ctx, 'removed', f);
        } else if (ctx.force) {
            backup(ctx, f);
            removeFile(ctx, f);
            report(
                ctx,
                'removed',
                `${f} (your version saved in .shield/backups/${ctx.stamp}/)`,
            );
        } else {
            notice(
                'kept',
                `${f} (you edited it; delete it yourself, or rerun with --force)`,
            );
        }
    }
    removeFile(ctx, MANIFEST);
    report(ctx, 'removed', MANIFEST);
}

/** Write-once: only missing files are created. */
export function seedFiles(ctx: Context): void {
    for (const f of SEED_FILES) {
        if (!exists(at(ctx, f))) {
            copyIn(ctx, f);
            report(ctx, 'created', f);
        }
    }
}

export function writeManifest(ctx: Context): void {
    const out = serialiseManifest(
        ctx.version,
        ctx.tools,
        ctx.roles.join(' '),
        ctx.newManifest,
        ctx.local,
    );
    const path = at(ctx, MANIFEST);
    if (isFile(path) && Buffer.from(out).equals(readFileSync(path))) return;
    if (!ctx.dryRun) {
        mkdirSync(dirnameOf(path), { recursive: true });
        writeFileSync(path, out);
    }
    report(ctx, 'written', MANIFEST);
}

export function roleChanges(ctx: Context, oldRoles: string): void {
    const was = ` ${oldRoles} `;
    const added: string[] = [];
    const removed: string[] = [];
    for (const id of ctx.catalogue.ids) {
        const before = was.includes(` ${id} `);
        if (hasRole(ctx, id)) {
            if (!before) added.push(id);
        } else if (before) removed.push(id);
    }
    if (added.length > 0)
        notice(
            'note',
            `.skills/tools.md is never changed by shield: add rows for ${joinNames(ctx.catalogue, added)}`,
        );
    if (removed.length > 0)
        notice(
            'note',
            `.skills/tools.md is never changed by shield: remove the rows for ${joinNames(ctx.catalogue, removed)}`,
        );
    let workflow: string | undefined | null = null; // read only when a role is missing
    for (const id of ctx.catalogue.ids) {
        if (hasRole(ctx, id)) continue;
        if (workflow === null)
            workflow = readOptional(ctx, '.memory/workflow.md');
        if (workflow === undefined) continue;
        const name = roleName(ctx.catalogue, id);
        const prefix = `- ${name}:`;
        const line = lines(workflow).find((l) => l.startsWith(prefix));
        if (line === undefined) continue;
        const value = line.slice(prefix.length).replace(/[ \t]/g, '');
        if (value === 'agent' || value === 'human') {
            writeErr(
                `warning: .memory/workflow.md sets ${name}: ${value}, but that role isn't installed, so shield treats it as none. Set it to none.\n`,
            );
        }
    }
}
