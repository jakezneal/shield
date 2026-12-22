import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { isatty } from 'node:tty';
import { loadCatalogue } from './catalogue.ts';
import {
    ALL_TOOLS,
    DEFAULT_TOOLS,
    type Context,
    GI_END,
    GI_START,
    hasRole,
    hasTool,
    MANIFEST,
    MD_END,
    MD_START,
} from './context.ts';
import { Die } from './die.ts';
import { at, isDirectory, isFile, notice } from './files.ts';
import { createLineReader, readStdinChunk, writeErr, writeOut } from './io.ts';
import {
    checkManifestPaths,
    installedLocal,
    installedRoles,
    installedTools,
    installedVersion,
    manifestPaths,
} from './manifest.ts';
import {
    checkWritePaths,
    installManaged,
    listManaged,
    newVersionPaths,
    roleChanges,
    seedFiles,
    stageFiles,
    uninstallManaged,
    updateManaged,
    writeManifest,
} from './managed.ts';
import { addRoles, promptRoles, resolveRoles, roleHint } from './roles.ts';
import { ensureBlocks, removeBlockFrom } from './sections.ts';
import {
    isTicketSource,
    settleTicketSource,
    SOURCE_CHOICE,
    SOURCE_LIST,
    TicketSource,
    type TicketSourceType,
} from './tickets.ts';

// Safety rules this program keeps:
//   - It only touches files listed in its manifest, plus clearly marked sections
//     of AGENTS.md, CLAUDE.md and .gitignore.
//   - It never overwrites a file it didn't install, or one you've edited, unless
//     you pass --force; originals are then backed up under .shield/backups/.
//   - It never writes through a symlink that points to nothing.
//   - It never overwrites .memory/, .skills/local.md, .skills/tools.md or .tickets/.
//   - Only the roles you choose are installed, and every installed document is
//     filtered to describe just those roles (see "Role markers" in AGENTS.md).
//   - Each role is one agent file per tool, generated from a single source
//     (.claude/agents/<group>/shield-<role>.md here) that holds the role's full text. Each
//     command is one SKILL.md with the steps for the installed tools written in.
//   - Claude Code agents get the extra tools listed in .skills/tools.md; the
//     manifest records the merged file, so a table change isn't a local edit.
//   - Running it twice in a row changes nothing the second time.

/** Thrown to end the run early with an exit code and nothing more to print. */
class Exit extends Error {
    code: number;
    constructor(code: number) {
        super(`exit ${code}`);
        this.code = code;
    }
}

export interface Entry {
    program: string;
    catalogue: string;
}

function usage(version: string, program: string): string {
    return `shield installer ${version}

Usage:
  ${program} --project <path> [options]
  ${program} --here [options]

Modes (default: install):
  --update      Update an existing installation. Files you've edited are kept,
                and the new version is written beside them as <file>.shield-new.
                Also applies .skills/tools.md to the Claude Code agents.
  --uninstall   Remove shield's files and marked sections. Keeps .memory/,
                .skills/local.md, .skills/tools.md and .shield/ (run history).

Options:
  --roles <list> Which roles to install, comma-separated: role names, a group
                (engineering, product) or all. Asked for when it isn't given on a
                fresh install. Any set is accepted if each role's requirements
                are met. Updates keep the roles chosen last time, and --update
                --roles replaces them.
  --add-roles <list>
                Add roles to an existing installation, keeping the roles it
                has. Takes the same list as --roles and runs an update, so
                every file also moves to this version.
  --tools <list> Which tools to install adapters for, comma-separated, from
                claude, codex and cursor. Default: claude on install, and
                the tools chosen last time on update.
  --tickets <${Object.values(TicketSource).join('|')}>
                Where work comes from: plain requests, tickets in .tickets/,
                Jira or GitHub issues. Sets Source in a new
                .memory/workflow.md; an existing one is never
                changed, and must say the same. The ticket files
                install only for local, jira or github.
  --local       Use shield privately: write nothing to AGENTS.md, CLAUDE.md
                or .gitignore, and remove shield's sections from them. Claude
                Code reads shield's guidance from .claude/rules/shield.md.
                Updates remember it.
  --no-local    With --update, turn a local install back into a normal one.
  --dry-run     Show what would change, without changing anything.
  --force       Replace files that clash with shield's, or that you've edited.
                Originals are backed up under .shield/backups/<timestamp>/.
  -h, --help    Show this help.
  --version     Show the shield version.
`;
}

const Mode = {
    Install: 'install',
    Update: 'update',
    Uninstall: 'uninstall',
} as const;
type ModeType = (typeof Mode)[keyof typeof Mode];

interface Options {
    mode: ModeType;
    target: string;
    dryRun: boolean;
    force: boolean;
    tools: string;
    rolesArg: string;
    rolesGiven: boolean;
    addRolesArg: string;
    addRolesGiven: boolean;
    /** undefined when neither --local nor --no-local is given. */
    local: boolean | undefined;
    /** undefined when --tickets isn't given. */
    tickets: TicketSourceType | undefined;
}

/** The working folder as the shell's pwd shows it: PWD when that is this folder, otherwise the real path. */
function logicalCwd(): string {
    const cwd = process.cwd();
    const pwd = process.env.PWD;
    if (pwd !== undefined && isAbsolute(pwd)) {
        try {
            if (realpathSync(pwd) === realpathSync(cwd)) return pwd;
        } catch {
            // not a valid PWD
        }
    }
    return cwd;
}

function parseArguments(
    args: readonly string[],
    version: string,
    program: string,
): Options {
    const options: Options = {
        mode: Mode.Install,
        target: '',
        dryRun: false,
        force: false,
        tools: '',
        rolesArg: '',
        rolesGiven: false,
        addRolesArg: '',
        addRolesGiven: false,
        local: undefined,
        tickets: undefined,
    };
    let localGiven = false;
    let noLocalGiven = false;
    const addToRoles = (list: string) => {
        options.addRolesArg = options.addRolesGiven
            ? `${options.addRolesArg},${list}`
            : list;
        options.addRolesGiven = true;
    };
    const setTickets = (source: string) => {
        if (source === '')
            throw new Die(`--tickets needs a source: ${SOURCE_CHOICE}`);
        if (!isTicketSource(source))
            throw new Die(
                `unknown ticket source in --tickets: ${source} (choose from ${SOURCE_LIST})`,
            );
        options.tickets = source;
    };
    const setMode = (mode: Exclude<ModeType, typeof Mode.Install>) => {
        if (options.mode !== Mode.Install)
            throw new Die('choose only one of --update and --uninstall');
        options.mode = mode;
    };
    for (let i = 0; i < args.length; i++) {
        const arg = args[i]!;
        const rest = args.length - i;
        if (arg === '--project') {
            if (rest < 2) throw new Die('--project needs a path');
            options.target = args[i + 1]!;
            i++;
        } else if (arg.startsWith('--project=')) {
            options.target = arg.slice('--project='.length);
        } else if (arg === '--here') {
            options.target = logicalCwd();
        } else if (arg === '--tools') {
            if (rest < 2)
                throw new Die('--tools needs a list, such as claude,cursor');
            options.tools = args[i + 1]!;
            i++;
        } else if (arg.startsWith('--tools=')) {
            options.tools = arg.slice('--tools='.length);
        } else if (arg === '--tickets') {
            setTickets(args[i + 1] ?? '');
            i++;
        } else if (arg.startsWith('--tickets=')) {
            setTickets(arg.slice('--tickets='.length));
        } else if (arg === '--roles') {
            if (rest < 2)
                throw new Die(
                    '--roles needs a list, such as engineering or architect,developer,reviewer,tester',
                );
            options.rolesArg = args[i + 1]!;
            options.rolesGiven = true;
            i++;
        } else if (arg.startsWith('--roles=')) {
            options.rolesArg = arg.slice('--roles='.length);
            options.rolesGiven = true;
        } else if (arg === '--add-roles') {
            if (rest < 2)
                throw new Die(
                    '--add-roles needs a list, such as product-owner or product',
                );
            addToRoles(args[i + 1]!);
            i++;
        } else if (arg.startsWith('--add-roles=')) {
            addToRoles(arg.slice('--add-roles='.length));
        } else if (arg === '--update') setMode(Mode.Update);
        else if (arg === '--uninstall') setMode(Mode.Uninstall);
        else if (arg === '--local') localGiven = true;
        else if (arg === '--no-local') noLocalGiven = true;
        else if (arg === '--dry-run') options.dryRun = true;
        else if (arg === '--force') options.force = true;
        else if (arg === '-h' || arg === '--help') {
            writeOut(usage(version, program));
            throw new Exit(0);
        } else if (arg === '--version') {
            writeOut(`${version}\n`);
            throw new Exit(0);
        } else {
            writeErr(usage(version, program));
            throw new Die(`unknown option: ${arg}`);
        }
    }
    if (localGiven && noLocalGiven)
        throw new Die('choose only one of --local and --no-local');
    if (options.mode === Mode.Uninstall) {
        if (localGiven)
            throw new Die('choose only one of --local and --uninstall');
        if (noLocalGiven)
            throw new Die('choose only one of --no-local and --uninstall');
        if (options.tickets !== undefined)
            throw new Die('choose only one of --tickets and --uninstall');
    }
    if (localGiven) options.local = true;
    else if (noLocalGiven) options.local = false;
    if (options.addRolesGiven) {
        if (options.rolesGiven)
            throw new Die('choose only one of --roles and --add-roles');
        if (options.mode === Mode.Uninstall)
            throw new Die('choose only one of --add-roles and --uninstall');
        options.mode = Mode.Update;
    }
    if (options.target === '') {
        writeErr(usage(version, program));
        throw new Die('choose a target with --project <path> or --here');
    }
    return options;
}

/** Space-separated, in a fixed order. */
function normaliseTools(list: string): string {
    const given = list.replace(/,/g, ' ');
    if (given.replace(/ /g, '') === '')
        throw new Die('--tools needs at least one of: claude, codex, cursor');
    const words = given.split(/[ \t\n]+/).filter((t) => t !== '');
    for (const t of words) {
        if (t !== 'claude' && t !== 'codex' && t !== 'cursor') {
            throw new Die(
                `unknown tool in --tools: ${t} (choose from claude, codex, cursor)`,
            );
        }
    }
    return ALL_TOOLS.split(' ')
        .filter((t) => words.includes(t))
        .join(' ');
}

function timestamp(): string {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function say(text: string): void {
    writeOut(`${text}\n`);
}

function localNote(): void {
    notice(
        'note',
        'shield writes nothing to AGENTS.md, CLAUDE.md or .gitignore, so keep its files out of git yourself, for example in .git/info/exclude',
    );
}

function isGitRepository(target: string): boolean | undefined {
    const result = spawnSync('git', ['-C', target, 'rev-parse', '--git-dir'], {
        stdio: 'ignore',
    });
    if (result.error !== undefined) return undefined; // git isn't installed
    return result.status === 0;
}

async function run(
    args: readonly string[],
    srcDir: string,
    entry: Entry,
): Promise<void> {
    let version: string;
    try {
        version = readFileSync(join(srcDir, 'VERSION'), 'utf8').replace(
            /\n+$/,
            '',
        );
    } catch {
        version = 'unknown';
    }
    const options = parseArguments(args, version, entry.program);
    const tools = options.tools === '' ? '' : normaliseTools(options.tools);
    if (!isDirectory(options.target))
        throw new Die(`target is not a directory: ${options.target}`);
    const target = resolve(logicalCwd(), options.target);
    if (target === srcDir)
        throw new Die('refusing to install shield into its own source folder');
    if (!isFile(join(srcDir, '.agents/dispatcher.md')))
        throw new Die(
            `shield's files weren't found next to ${entry.program} (${srcDir})`,
        );

    const ctx: Context = {
        srcDir,
        target,
        version,
        dryRun: options.dryRun,
        force: options.force,
        local: false,
        stamp: timestamp(),
        tools,
        roles: [],
        ticketSource: TicketSource.None,
        catalogue: { roles: [], ids: [], groups: [], scenarios: [] },
        stage: new Map(),
        managed: [],
        oldManifest: '',
        newManifest: [],
        changes: 0,
        keptEdits: false,
    };

    ctx.catalogue = await loadCatalogue(srcDir, entry.catalogue);
    const { catalogue } = ctx;
    const groupList = catalogue.groups.map((g) => g.id).join(', ');
    const manifestPath = at(ctx, MANIFEST);

    if (ctx.dryRun) say('Dry run: nothing will be changed.');

    const chooseRoles = (
        list: string,
        otherwise: (error: string) => string,
    ) => {
        const result = resolveRoles(catalogue, list);
        if (!result.ok) throw new Die(otherwise(result.error));
        ctx.roles = result.roles;
    };

    switch (options.mode) {
        case Mode.Install: {
            if (isFile(manifestPath)) {
                throw new Die(
                    `shield ${installedVersion(readFileSync(manifestPath, 'utf8'))} is already installed in ${target}. Use --update to update it.`,
                );
            }
            settleTicketSource(ctx, options.tickets);
            ctx.tools = ctx.tools === '' ? DEFAULT_TOOLS : ctx.tools;
            ctx.local = options.local ?? false;
            if (options.rolesGiven) {
                chooseRoles(
                    options.rolesArg,
                    (error) => `${error}. ${roleHint(catalogue)}`,
                );
            } else if (isatty(0) || process.env.SHIELD_INTERACTIVE === '1') {
                const readLine = createLineReader(readStdinChunk);
                ctx.roles = promptRoles(catalogue, {
                    write: writeOut,
                    warn: writeErr,
                    readLine,
                });
            } else {
                throw new Die(
                    `choose roles with --roles, for example --roles engineering or --roles all (roles: ${catalogue.ids.join(' ')}; groups: ${groupList}, all).`,
                );
            }
            ctx.managed = listManaged(ctx);
            say(
                `Installing shield ${version} into ${target} for: ${ctx.tools} (roles: ${ctx.roles.join(' ')})`,
            );
            if (ctx.local) localNote();
            stageFiles(ctx);
            if (isGitRepository(target) === false) {
                notice(
                    'note',
                    "this isn't a git repository; shield's branch and review steps work best with git",
                );
            }
            checkWritePaths(ctx, [MANIFEST]);
            installManaged(ctx);
            seedFiles(ctx);
            ensureBlocks(ctx);
            writeManifest(ctx);
            break;
        }
        case Mode.Update: {
            if (!isFile(manifestPath))
                throw new Die(
                    options.addRolesGiven
                        ? `shield isn't installed in ${target}. Install it with --roles instead of --add-roles.`
                        : `shield isn't installed in ${target}. Run without --update to install it.`,
                );
            ctx.oldManifest = readFileSync(manifestPath, 'utf8');
            checkManifestPaths(manifestPaths(ctx.oldManifest), MANIFEST);
            settleTicketSource(ctx, options.tickets);
            ctx.tools =
                ctx.tools === ''
                    ? installedTools(ctx.oldManifest) || ALL_TOOLS
                    : ctx.tools;
            const wasLocal = installedLocal(ctx.oldManifest);
            ctx.local = options.local ?? wasLocal;
            const oldRoles =
                installedRoles(ctx.oldManifest) || catalogue.ids.join(' ');
            let nothingToAdd = false;
            const keepRecordedRoles = () =>
                chooseRoles(
                    oldRoles,
                    (error) =>
                        `the roles recorded in ${MANIFEST} are not valid (${error}). Pass --roles to choose them again. ${roleHint(catalogue)}`,
                );
            if (options.rolesGiven) {
                chooseRoles(
                    options.rolesArg,
                    (error) => `${error}. ${roleHint(catalogue)}`,
                );
            } else if (options.addRolesGiven) {
                keepRecordedRoles();
                const recorded = ctx.roles;
                const result = addRoles(
                    catalogue,
                    recorded,
                    options.addRolesArg,
                );
                if (!result.ok)
                    throw new Die(`${result.error}. ${roleHint(catalogue)}`);
                ctx.roles = result.roles;
                nothingToAdd = result.roles.length === recorded.length;
            } else {
                keepRecordedRoles();
            }
            ctx.managed = listManaged(ctx);
            say(
                `Updating shield ${installedVersion(ctx.oldManifest)} to ${version} in ${target} for: ${ctx.tools} (roles: ${ctx.roles.join(' ')})`,
            );
            if (ctx.local && !wasLocal) localNote();
            if (nothingToAdd)
                notice(
                    'note',
                    'every role given to --add-roles is already installed',
                );
            stageFiles(ctx);
            checkWritePaths(ctx, newVersionPaths(ctx));
            updateManaged(ctx);
            roleChanges(ctx, oldRoles);
            seedFiles(ctx);
            ensureBlocks(ctx);
            writeManifest(ctx);
            break;
        }
        case Mode.Uninstall: {
            if (!isFile(manifestPath))
                throw new Die(`shield isn't installed in ${target}.`);
            ctx.oldManifest = readFileSync(manifestPath, 'utf8');
            checkManifestPaths(manifestPaths(ctx.oldManifest), MANIFEST);
            say(
                `Removing shield ${installedVersion(ctx.oldManifest)} from ${target}`,
            );
            uninstallManaged(ctx);
            removeBlockFrom(ctx, 'AGENTS.md', MD_START, MD_END);
            removeBlockFrom(ctx, 'CLAUDE.md', MD_START, MD_END);
            removeBlockFrom(ctx, '.gitignore', GI_START, GI_END, () =>
                isDirectory(at(ctx, '.shield'))
                    ? '.gitignore entry for .shield/ (the folder still holds run history)'
                    : undefined,
            );
            break;
        }
    }

    summary(ctx, options.mode);
}

function summary(ctx: Context, mode: ModeType): void {
    say('');
    if (ctx.changes === 0) {
        say('Already up to date.');
        return;
    }
    if (ctx.dryRun) {
        say(`Dry run complete: ${ctx.changes} change(s) would be made.`);
        return;
    }
    switch (mode) {
        case Mode.Install:
            say(`Installed shield ${ctx.version}.`);
            say('');
            say('Next steps:');
            say(
                ctx.local
                    ? "  1. Check that git ignores shield's files: git status should list none of them."
                    : '  1. Review the new files (git status) and commit them.',
            );
            say(
                '  2. Start a new session in your tool so it loads the shield agents and skills.',
            );
            if (hasTool(ctx, 'codex'))
                say(
                    '     In Codex, trust the project so it loads .codex/agents/.',
                );
            say(
                '  3. Run /shield-init ($shield-init in Codex) to choose tickets and how',
            );
            say('     roles are used, and to fill in .memory/.');
            if (hasRole(ctx, 'architect'))
                say('  4. Try /shield <request> ($shield <request> in Codex).');
            else if (
                hasRole(ctx, 'reviewer') ||
                hasRole(ctx, 'tester') ||
                hasRole(ctx, 'editor')
            )
                say(
                    '  4. Try /shield-review on your own changes ($shield-review in Codex).',
                );
            break;
        case Mode.Update:
            say(`Updated shield to ${ctx.version}.`);
            if (ctx.keptEdits) {
                say('');
                say(
                    "Some files you've edited were kept. Merge each <file>.shield-new into",
                );
                say('its file, then delete the .shield-new copy.');
            }
            say('Start a new session in your tool to pick up the changes.');
            break;
        case Mode.Uninstall:
            say(
                'Removed shield. Kept .memory/, .skills/local.md, .skills/tools.md and any .shield/ run history.',
            );
            break;
    }
}

export async function main(
    args: readonly string[],
    srcDir: string,
    entry: Entry = { program: 'install.sh', catalogue: 'catalogue.ts' },
): Promise<number> {
    try {
        await run(args, srcDir, entry);
        return 0;
    } catch (e) {
        if (e instanceof Exit) return e.code;
        if (e instanceof Die) {
            writeErr(`error: ${e.message}\n`);
            return e.code;
        }
        writeErr(`error: ${e instanceof Error ? e.message : String(e)}\n`);
        return 1;
    }
}
