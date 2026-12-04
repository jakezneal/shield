import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildMechanics, stageSkill } from '../../src/skills.ts';

const skill = [
    '---',
    'name: shield',
    'argument-hint: <request>',
    '---',
    '',
    'Before.',
    '<!-- mechanics -->',
    'Read `.claude/shield-mechanics.md`.',
    '<!-- /mechanics -->',
    'argument-hint: not frontmatter',
    'After.',
    '',
].join('\n');

describe("a command's tool steps", () => {
    it("joins each tool's steps with a blank line between them", () => {
        assert.equal(
            buildMechanics(['## In A\nstep a\n', '## In B\nstep b\n']),
            '## In A\nstep a\n\n## In B\nstep b\n',
        );
        assert.equal(buildMechanics(['## In A\n']), '## In A\n');
        assert.equal(buildMechanics([]), '');
    });

    it('does not add a blank line after an empty file', () => {
        assert.equal(buildMechanics(['', 'x\n']), 'x\n');
    });

    it('writes the steps in place of the mechanics block', () => {
        const out = stageSkill(skill, '## In Claude Code\nstep\n', false);
        assert.equal(
            out,
            '---\nname: shield\nargument-hint: <request>\n---\n\nBefore.\n## In Claude Code\nstep\nargument-hint: not frontmatter\nAfter.\n',
        );
    });

    it('drops the argument hint from the frontmatter only, when asked', () => {
        const out = stageSkill(skill, 'S\n', true);
        assert.equal(
            out,
            '---\nname: shield\n---\n\nBefore.\nS\nargument-hint: not frontmatter\nAfter.\n',
        );
    });

    it("adds a newline to steps that lack one, and keeps a blank line between tools' steps", () => {
        assert.ok(
            stageSkill(skill, 'a\n\nb', false)!.includes(
                'Before.\na\n\nb\nargument-hint',
            ),
        );
    });

    it('needs exactly one complete block', () => {
        assert.equal(stageSkill('a\nb\n', 'S\n', false), null);
        assert.equal(stageSkill('<!-- mechanics -->\nx\n', 'S\n', false), null);
        assert.equal(
            stageSkill(
                '<!-- mechanics -->\n<!-- /mechanics -->\n<!-- mechanics -->\n<!-- /mechanics -->\n',
                'S\n',
                false,
            ),
            null,
        );
        assert.equal(
            stageSkill(
                '<!-- mechanics -->\n<!-- mechanics -->\n<!-- /mechanics -->\n',
                'S\n',
                false,
            ),
            null,
        );
    });

    it('works without frontmatter', () => {
        assert.equal(
            stageSkill(
                'x\n<!-- mechanics -->\n<!-- /mechanics -->\ny',
                'S\n',
                true,
            ),
            'x\nS\ny\n',
        );
    });
});
