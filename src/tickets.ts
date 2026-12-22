import type { Context } from './context.ts';
import { Die } from './die.ts';
import { at, isDirectory, readOptional } from './files.ts';
import { writeErr } from './io.ts';
import { lines, lower } from './text.ts';

/** Where a project's work comes from. Any source but none installs the ticket files. */
export const TicketSource = {
    None: 'none',
    Local: 'local',
    Jira: 'jira',
    Github: 'github',
} as const;
export type TicketSourceType = (typeof TicketSource)[keyof typeof TicketSource];

const SOURCES: readonly string[] = Object.values(TicketSource);
export const SOURCE_LIST = SOURCES.join(', ');
export const SOURCE_CHOICE = `${SOURCES.slice(0, -1).join(', ')} or ${SOURCES.at(-1)}`;

const WORKFLOW = '.memory/workflow.md';
const SOURCE_KEY = '- Source:';

export function isTicketSource(value: string): value is TicketSourceType {
    return SOURCES.includes(value);
}

/** The value of the first Source line of a workflow.md, or "" when there is none. */
export function sourceIn(workflow: string | undefined): string {
    const line = lines(workflow ?? '').find((l) => l.startsWith(SOURCE_KEY));
    return lower((line ?? SOURCE_KEY).slice(SOURCE_KEY.length).trim());
}

/** The same workflow.md with its first Source line set. */
export function withSource(workflow: string, source: TicketSourceType): string {
    return workflow.replace(/^- Source:.*$/m, `${SOURCE_KEY} ${source}`);
}

/**
 * Sets the run's ticket source from the project's workflow.md, or from --tickets when
 * there isn't one, and refuses a --tickets that disagrees with it.
 */
export function settleTicketSource(
    ctx: Context,
    asked: TicketSourceType | undefined,
): void {
    const workflow = readOptional(ctx, WORKFLOW);
    const value =
        workflow === undefined
            ? (asked ?? TicketSource.None)
            : sourceIn(workflow) || TicketSource.None;
    if (asked !== undefined && asked !== value)
        throw new Die(
            `nothing was changed. ${WORKFLOW} sets a different ticket source from --tickets ${asked}. Shield never edits .memory/: change its Source line yourself, or with /shield-init, then rerun.`,
        );
    const known = isTicketSource(value);
    ctx.ticketSource = known ? value : TicketSource.None;
    if (!known)
        writeErr(
            `warning: ${WORKFLOW}'s Source isn't ${SOURCE_CHOICE}, so shield treats it as none and doesn't install the ticket files.\n`,
        );
    if (
        ctx.ticketSource !== TicketSource.Local &&
        isDirectory(at(ctx, '.tickets'))
    )
        writeErr(
            `warning: .tickets/ exists, but ${WORKFLOW} doesn't set Source: local, so shield won't use it. To use it, set Source: local and rerun with --update.\n`,
        );
}
