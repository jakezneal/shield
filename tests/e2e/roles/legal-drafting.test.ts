import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture, installedIn, refused } from '../helpers/docs.ts';
import { read } from '../helpers/fs.ts';
import { frontmatter, section } from '../helpers/text.ts';

const DRAFTER = '.claude/agents/shield-legal-drafter.md';
const ANALYST = '.claude/agents/shield-legal-analyst.md';
const SCRIPT = 'node .agents/scripts/shield-docs.mjs';

describe('Legal drafting', () => {
    const both = (file: string) => read(join(fixture('legal'), file));
    const alone = (file: string) => read(join(fixture('legal-analyst'), file));

    it('the legal group installs both roles', () =>
        assert.ok(
            installedIn(fixture('legal'), 'legal-analyst', 'legal-drafter'),
        ));
    refused(
        'the Legal Drafter without the Legal Analyst',
        'Missing roles: legal-drafter needs legal-analyst',
        'legal-drafter',
    );
    it('the drafter can write but has no web, shell or edit tools', () => {
        assert.equal(
            frontmatter(both(DRAFTER), 'tools'),
            'Read, Grep, Glob, Write, Skill',
        );
        assert.equal(frontmatter(both(DRAFTER), 'model'), 'opus');
        assert.equal(frontmatter(both(DRAFTER), 'effort'), 'high');
    });
    it('the drafter invents nothing, touches one file and gives no position away', () => {
        for (const rule of [
            'Write only the one new file the dispatch names',
            "never change the user's document",
            'write `[TO CONFIRM: <what is needed>]`',
            'Never state what the law is from memory',
            "never the user's fallback position",
        ])
            assert.ok(both(DRAFTER).includes(rule), rule);
    });
    it('the update shows every change and builds only after a yes', () => {
        const update = section(both('.agents/legal.md'), '## Update');
        const yes = update.indexOf('Build nothing until the user says yes');
        const build = update.indexOf(`${SCRIPT} redline`);
        assert.ok(yes !== -1 && yes < build);
        assert.match(update, /the original is unchanged/);
    });
    it('a fresh analyst checks every draft, for at most 2 fix rounds', () => {
        const check = section(both('.agents/legal.md'), '## Check');
        assert.match(
            check,
            /fresh \*\*Legal Analyst\*\* in check mode, never the one that reviewed/,
        );
        assert.match(check, /At most 2 fix rounds/);
        assert.match(both(ANALYST), /^## Check mode$/m);
    });
    it('the procedure uses the script by its three commands', () => {
        for (const command of ['read', 'create', 'redline'])
            assert.ok(
                both('.agents/legal.md').includes(`${SCRIPT} ${command} `),
                command,
            );
    });
    it('without the drafter, the procedure says so and names no drafting steps', () => {
        const procedure = alone('.agents/legal.md');
        assert.match(procedure, /No legal drafting role is installed/);
        for (const heading of ['## Draft', '## Update', '## Check'])
            assert.ok(!procedure.includes(`\n${heading}\n`), heading);
        assert.doesNotMatch(alone(ANALYST), /Check mode/);
        assert.ok(!alone('.agents/handoffs.md').includes('LEGAL_DRAFT_READY'));
        assert.match(both('.agents/handoffs.md'), /\| `LEGAL_DRAFT_READY` \|/);
    });
});
