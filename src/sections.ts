import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import {
    appendBlock,
    hasMarker,
    ignoresShield,
    importsAgents,
    removeBlock,
    replaceBlock,
} from './blocks.ts';
import {
    type Context,
    GI_END,
    GI_START,
    hasTool,
    MD_END,
    MD_START,
} from './context.ts';
import {
    at,
    createFrom,
    exists,
    isFile,
    isSymlink,
    notice,
    readFailure,
    report,
    writeOver,
} from './files.ts';
import { writeErr } from './io.ts';

function read(path: string): string {
    return readFileSync(path, 'latin1');
}

function ensureBlock(
    ctx: Context,
    rel: string,
    template: string,
    start: string,
    end: string,
    alreadyCovered: (text: string) => boolean = () => false,
): void {
    const dest = at(ctx, rel);
    const source = join(ctx.srcDir, 'templates', template);
    if (isSymlink(dest)) {
        notice(
            'skipped',
            `${rel} (it's a symlink; check it reaches a file with shield's section)`,
        );
        return;
    }
    if (!exists(dest)) {
        createFrom(ctx, source, rel);
        report(ctx, 'created', rel);
        return;
    }
    const current = read(dest);
    const block = read(source);
    let result: string;
    if (hasMarker(current, start)) {
        if (!hasMarker(current, end)) {
            writeErr(
                `warning: ${rel} has a shield start marker but no end marker, so it was left alone. Fix the markers and rerun.\n`,
            );
            return;
        }
        result = replaceBlock(current, block, start, end);
    } else if (alreadyCovered(current)) {
        return;
    } else {
        result = appendBlock(current, block);
    }
    if (result !== current) {
        writeOver(ctx, result, rel);
        report(ctx, 'updated', rel);
    }
}

function ensureClaudeImport(ctx: Context): void {
    const dest = at(ctx, 'CLAUDE.md');
    if (
        isFile(dest) &&
        !isSymlink(dest) &&
        !hasMarker(read(dest), MD_START) &&
        importsAgents(read(dest))
    ) {
        return; // already imports AGENTS.md
    }
    ensureBlock(ctx, 'CLAUDE.md', 'CLAUDE.block.md', MD_START, MD_END);
}

/** `keptBecause` returns the kept notice when the section must stay, or undefined to remove it. */
export function removeBlockFrom(
    ctx: Context,
    rel: string,
    start: string,
    end: string,
    keptBecause: (text: string) => string | undefined = () => undefined,
): void {
    const dest = at(ctx, rel);
    if (!isFile(dest) || isSymlink(dest)) return;
    let current: string;
    try {
        current = read(dest);
    } catch (e) {
        writeErr(
            `warning: couldn't read ${rel} (${readFailure(e)}), so it was left alone\n`,
        );
        return;
    }
    if (!hasMarker(current, start)) return;
    const kept = keptBecause(current);
    if (kept !== undefined) {
        notice('kept', kept);
        return;
    }
    if (!hasMarker(current, end)) return;
    const result = removeBlock(current, start, end);
    if (/[^ \t\n\r\f\v]/.test(result)) {
        writeOver(ctx, result, rel);
        report(ctx, 'updated', `${rel} (shield section removed)`);
    } else {
        if (!ctx.dryRun) rmSync(dest, { force: true });
        report(ctx, 'removed', rel);
    }
}

const ignoresShieldOutside = (text: string): boolean =>
    ignoresShield(text, GI_START, GI_END);

/** A local install keeps .gitignore's section unless another line ignores .shield, so run reports can't be committed by mistake. */
const localGitignoreKept = (text: string): string | undefined =>
    ignoresShieldOutside(text)
        ? undefined
        : ".gitignore section for .shield/ (nothing else in it ignores .shield/, so shield's run reports would show in git; add your own .shield/ line, or delete the section if .shield/ is ignored elsewhere)";

export function ensureBlocks(ctx: Context): void {
    if (ctx.local) {
        removeBlockFrom(ctx, 'AGENTS.md', MD_START, MD_END);
        removeBlockFrom(ctx, 'CLAUDE.md', MD_START, MD_END);
        removeBlockFrom(
            ctx,
            '.gitignore',
            GI_START,
            GI_END,
            localGitignoreKept,
        );
        return;
    }
    ensureBlock(ctx, 'AGENTS.md', 'AGENTS.block.md', MD_START, MD_END);
    if (hasTool(ctx, 'claude')) ensureClaudeImport(ctx);
    else removeBlockFrom(ctx, 'CLAUDE.md', MD_START, MD_END);
    ensureBlock(
        ctx,
        '.gitignore',
        'gitignore.block',
        GI_START,
        GI_END,
        ignoresShieldOutside,
    );
}
