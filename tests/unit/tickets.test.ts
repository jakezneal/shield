import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { isTicketSource, sourceIn, withSource } from '../../src/tickets.ts';

const ROOT = resolve(import.meta.dirname, '../..');

describe('sourceIn', () => {
    for (const [title, text, wanted] of [
        ['no file', undefined, ''],
        ['no Source line', '# Workflow\n', ''],
        ['an empty value', '- Source:\n', ''],
        ['none', '- Source: none\n', 'none'],
        ['local', '# Workflow\n\n- Source: local\n- Other: x\n', 'local'],
        ['spaces and capitals', '- Source:  Jira \n', 'jira'],
        ['GitHub in its own capitals', '- Source: GitHub \n', 'github'],
        ['a carriage return', '- Source: local\r\n- Other: x\r\n', 'local'],
        ['an unknown value', '- Source: Linear\n', 'linear'],
        ['two Source lines', '- Source: jira\n- Source: local\n', 'jira'],
        ['an indented line', '  - Source: local\n', ''],
        [
            'an indented line first',
            '  - Source: jira\n- Source: local',
            'local',
        ],
    ] satisfies [string, string | undefined, string][]) {
        it(`${title} gives '${wanted}'`, () =>
            assert.equal(sourceIn(text), wanted));
    }
});

describe('isTicketSource', () => {
    it('takes the four sources and nothing else', () => {
        for (const value of ['none', 'local', 'jira', 'github'])
            assert.ok(isTicketSource(value), value);
        for (const value of ['', 'Local', 'linear', 'toString'])
            assert.ok(!isTicketSource(value), value);
    });
});

describe('withSource', () => {
    it('changes only the first Source line', () =>
        assert.equal(
            withSource(
                '# W\n- Source: none\n  <!-- x -->\n- Source: none\n',
                'local',
            ),
            '# W\n- Source: local\n  <!-- x -->\n- Source: none\n',
        ));
});

describe("shield's own workflow.md", () => {
    it('has exactly one Source line, set to none', () => {
        const text = readFileSync(join(ROOT, '.memory/workflow.md'), 'utf8');
        assert.deepEqual(
            text.split('\n').filter((l) => /^\s*- Source:/.test(l)),
            ['- Source: none'],
        );
    });
});
