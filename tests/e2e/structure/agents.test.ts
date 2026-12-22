import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { describe, it } from 'node:test';
import { agentSource, models, roleName, ROLES } from '../helpers/catalogue.ts';
import { count, grep, has, lines, read } from '../helpers/fs.ts';
import { ROOT } from '../helpers/run.ts';
import { frontmatter } from '../helpers/text.ts';

const at = (file: string) => join(ROOT, file);
const agent = (role: string) => at(agentSource(role));
const sources = readdirSync(at('.claude/agents'), {
    encoding: 'utf8',
    recursive: true,
})
    .filter((f) => basename(f).startsWith('shield-') && f.endsWith('.md'))
    .sort();

describe('Structure', () => {
    it('no role file lives in .agents/', () =>
        assert.ok(ROLES.every((r) => !existsSync(at(`.agents/${r}.md`)))));
    it('no Codex or Cursor agent copies are kept', () =>
        assert.ok(
            !existsSync(at('.codex/agents')) &&
                !existsSync(at('.cursor/agents')),
        ));
    it('no shared skill copies are kept', () =>
        assert.ok(!existsSync(at('.agents/skills'))));
    it('the mechanics are not inside a skill', () =>
        assert.ok(!existsSync(at('.claude/skills/shield/mechanics.md'))));

    for (const role of ROLES) {
        const text = () => read(agent(role));
        const check = (title: string, ok: () => boolean) =>
            it(`shield-${role} ${title}`, () => assert.ok(ok()));
        check('starts with frontmatter', () => lines(text())[0] === '---');
        check(
            'name matches its file',
            () => frontmatter(text(), 'name') === `shield-${role}`,
        );
        check(
            'has a description',
            () => frontmatter(text(), 'description') !== '',
        );
        check('sets a Claude Code model alias', () =>
            has(
                frontmatter(text(), 'model'),
                /^(opus|sonnet|haiku|fable|inherit)$/,
            ),
        );
        check(
            "can't dispatch other agents",
            () => !grep(agent(role), /^tools:.*(:|,) *Agent *(,|$)/),
        );
        check('points at .agents/handoffs.md', () =>
            grep(agent(role), /\.agents\/handoffs\.md/),
        );
        check('holds its own role text', () =>
            grep(agent(role), new RegExp(`^# ${roleName(role)}$`)),
        );
        check('has no triple single quote', () => !grep(agent(role), "'''"));
        check(
            'has an entry in the catalogue',
            () => models(role).claudeModel !== '',
        );
        check(
            'Claude Code model matches the catalogue',
            () => frontmatter(text(), 'model') === models(role).claudeModel,
        );
        check(
            'Claude Code effort matches the catalogue',
            () => frontmatter(text(), 'effort') === models(role).claudeEffort,
        );
        check('says whether Cursor may edit', () =>
            has(models(role).cursorReadonly, /^(true|false)$/),
        );
    }
    for (const role of [
        'architect',
        'designer',
        'information-architect',
        'ux-designer',
        'reviewer',
        'product-owner',
        'product-manager',
        'marketing-strategist',
        'lead-researcher',
        'outreach-writer',
        'solutions-consultant',
        'proposal-writer',
        'editor',
        'social-strategist',
        'social-writer',
        'social-editor',
        'legal-analyst',
    ]) {
        it(`shield-${role} is read-only in Cursor`, () =>
            assert.equal(models(role).cursorReadonly, 'true'));
    }
    for (const role of ['developer', 'tester', 'writer', 'legal-drafter']) {
        it(`shield-${role} may edit in Cursor`, () =>
            assert.equal(models(role).cursorReadonly, 'false'));
    }
    it('no agent source has cursor-readonly', () =>
        assert.ok(
            !grep(
                sources.map((f) => at(`.claude/agents/${f}`)),
                'cursor-readonly',
            ),
        ));

    it('every Claude Code agent uses an allowlist', () => {
        assert.ok(
            ROLES.every(
                (r) =>
                    grep(agent(r), /^tools: /) &&
                    count(read(agent(r)), /^disallowedTools:/) === 0,
            ),
        );
    });
    it('read-only roles have no edit tools', () => {
        const readOnly = [
            'architect',
            'designer',
            'information-architect',
            'ux-designer',
            'reviewer',
            'tester',
            'product-owner',
            'product-manager',
            'marketing-strategist',
            'lead-researcher',
            'outreach-writer',
            'solutions-consultant',
            'proposal-writer',
            'technical-auditor',
            'editor',
            'social-strategist',
            'social-writer',
            'social-editor',
            'legal-analyst',
        ];
        assert.ok(
            readOnly.every(
                (r) =>
                    !grep(
                        agent(r),
                        /^tools:.*(:|,) *(Edit|Write|NotebookEdit) *(,|$)/,
                    ),
            ),
        );
    });
    for (const role of ROLES) {
        it(`${role} has a row in .skills/tools.md`, () =>
            assert.ok(
                lines(read(at('.skills/tools.md'))).some((l) =>
                    l.startsWith(`| ${roleName(role)} |`),
                ),
            ));
    }
    for (const role of ROLES.filter((r) =>
        grep(agent(r), /^tools:.*\bWeb(Fetch|Search)\b/),
    )) {
        it(`${role} treats web pages as data`, () =>
            assert.ok(grep(agent(role), /^- .*\bweb pages\b[^.]* data\b/i)));
    }
    const commands = readdirSync(at('.claude/skills'))
        .filter((s) => s.startsWith('shield'))
        .sort();
    for (const file of sources) {
        it(`${file} names every shield command it must never invoke`, () => {
            const list =
                /^- Never invoke shield's own commands or skills \(([^)]*)\)\.$/m.exec(
                    read(at(`.claude/agents/${file}`)),
                )?.[1];
            assert.deepEqual(list?.split(', ').sort(), commands);
        });
    }
    for (const file of sources) {
        it(`${file} has a catalogue row`, () =>
            assert.ok(
                ROLES.some(
                    (r) =>
                        file === agentSource(r).slice('.claude/agents/'.length),
                ),
            ));
    }
});
