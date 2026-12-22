// The role sets whose installed documents are checked, and the checks run on each. The sets are
// shared between the matrix files so that they run in parallel.
import assert from 'node:assert/strict';
import { it } from 'node:test';
import {
    agentsAgree,
    checksOk,
    docsMatch,
    fallbacksOk,
    fixture,
    noDoubleBlanks,
    noEmptySections,
    noOldPaths,
    rowsMatch,
    ticketsOk,
} from './docs.ts';
import { manifestMatches } from './fs.ts';
import { namesInstallerOnce, namesOnlyInstalled } from './references.ts';

export const ROLE_SETS = [
    'all',
    'engineering',
    'architect,developer,reviewer,tester',
    'architect,developer,reviewer,tester,product-owner',
    'architect,developer,reviewer,tester,product-manager',
    'engineering,product-owner',
    'developer,reviewer,tester',
    'architect,reviewer,tester',
    'architect,designer,reviewer,tester,product-owner',
    'architect,designer,developer,tester',
    'architect,designer,developer,reviewer',
    'architect,developer',
    'architect',
    'developer',
    'reviewer',
    'tester',
    'product',
    'product-owner',
    'architect,product-manager',
    'reviewer,tester,product-owner',
    'architect,developer,product-owner',
    'reviewer,tester',
    'venture',
    'market-researcher',
    'market-researcher,evidence-reviewer',
    'engineering,venture',
    'career',
    'job-scout',
    'venture,career',
    'engineering,career',
    'architect,design',
    'engineering,design',
    'architect,ux-designer,developer,reviewer,tester',
    'architect,information-architect,designer,developer',
    'marketing',
    'information-architect,ux-designer,marketing',
    'ux-designer',
    'engineering,design,marketing',
    'venture,career,marketing',
    'sales',
    'lead-researcher',
    'lead-researcher,outreach-writer',
    'lead-researcher,solutions-consultant',
    'marketing,sales',
    'engineering,sales',
    'venture,career,marketing,sales',
    'information-architect,ux-designer,sales',
    'architect,ux-designer,lead-researcher',
    'lead-researcher,technical-auditor',
    'engineering,design,marketing,sales',
    'lead-researcher,product-manager',
    'sales,product',
    'lead-researcher,technical-auditor,product-manager',
    'content',
    'writer',
    'editor',
    'architect,content',
    'architect,writer,editor,tester',
    'architect,developer,editor',
    'architect,writer,reviewer',
    'engineering,content',
    'architect,content,product-owner',
    'architect,designer,market-researcher,evidence-reviewer,marketing,sales,content',
    'social',
    'social-strategist',
    'social-strategist,social-writer',
    'content,social',
    'marketing,social',
    'engineering,social',
    'social,sales',
    'designer',
    'design',
    'social,designer',
    'social-strategist,designer',
    'social-strategist,social-writer,designer',
    'engineering,design,social',
    'legal',
    'legal-analyst',
    'engineering,legal-analyst',
    'engineering,legal',
    'sales,legal',
    'content,social,legal',
];

/** The sets whose roles ticket text is combined with. */
const TICKET_ROLE_SETS = [
    'all',
    'engineering',
    'architect',
    'developer',
    'reviewer',
    'tester',
    'editor',
    'writer',
    'product',
    'product-owner',
    'architect,product-manager',
    'lead-researcher,product-manager',
    'architect,developer,product-owner',
    'reviewer,tester',
    'architect,content,product-owner',
    'content',
    'venture',
    'social,designer',
];

const CHECKS = [
    ['no installed file names a missing role', (d) => docsMatch(d)],
    ['no section is left empty', noEmptySections],
    ['tables list exactly the installed roles', rowsMatch],
    ['manifest checksums match', manifestMatches],
    ["the dispatcher's fallbacks match the missing roles", fallbacksOk],
    ['ticket drafting matches the installed roles', ticketsOk],
    ['wrap-up and the independence rule match the installed roles', checksOk],
    ['no role file or mechanics file is installed or mentioned', noOldPaths],
    ['no installed file has two blank lines in a row', noDoubleBlanks],
    ["every role's instructions agree across tools", agentsAgree],
    [
        "no installed file names a shield file or command that isn't installed",
        namesOnlyInstalled,
    ],
    ["only the guide names the installer's entry points", namesInstallerOnce],
] satisfies [string, (dir: string) => boolean][];

export function matrix(slice: 0 | 1 | 2): void {
    for (const set of ROLE_SETS.filter((_, i) => i % 3 === slice)) {
        for (const [title, ok] of CHECKS)
            it(`${set}: ${title}`, () => assert.ok(ok(fixture(set))));
    }
}

export function matrixWithTickets(): void {
    for (const set of TICKET_ROLE_SETS) {
        for (const [title, ok] of CHECKS)
            it(`${set}, with local tickets: ${title}`, () =>
                assert.ok(ok(fixture(set, undefined, 'local'))));
    }
}
