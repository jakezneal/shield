import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderDoc } from '../../src/markers.ts';

const ALL = [
    'architect',
    'designer',
    'developer',
    'reviewer',
    'tester',
    'product-owner',
];

function render(text: string, have: string[], label = 'doc.md') {
    return renderDoc(label, text, have, ALL);
}

function ok(text: string, have: string[]): string {
    const r = render(text, have);
    assert.ok(r.ok, r.ok ? '' : r.error);
    return r.text;
}

function fails(text: string, have: string[], message: string) {
    const r = render(text, have);
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.error, message);
}

describe('role blocks', () => {
    it('keeps a block when the role is installed and drops it when not', () => {
        const text = 'a\n<!-- role: tester -->\nt\n<!-- /role -->\nb\n';
        assert.equal(ok(text, ['tester']), 'a\nt\nb\n');
        assert.equal(ok(text, ['developer']), 'a\nb\n');
    });

    it('takes any of several roles with a pipe', () => {
        const text = '<!-- role: developer|tester -->\nx\n<!-- /role -->\n';
        assert.equal(ok(text, ['tester']), 'x\n');
        assert.equal(ok(text, ['developer']), 'x\n');
        assert.equal(ok(text, ['reviewer']), '');
    });

    it('negates one role with a bang', () => {
        const text = '<!-- role: !tester -->\nx\n<!-- /role -->\n';
        assert.equal(ok(text, ['tester']), '');
        assert.equal(ok(text, ['developer']), 'x\n');
    });

    it('needs every space-separated condition to hold', () => {
        const text = '<!-- role: developer reviewer -->\nx\n<!-- /role -->\n';
        assert.equal(ok(text, ['developer', 'reviewer']), 'x\n');
        assert.equal(ok(text, ['developer']), '');
        const mixed = '<!-- role: developer !tester -->\nx\n<!-- /role -->\n';
        assert.equal(ok(mixed, ['developer']), 'x\n');
        assert.equal(ok(mixed, ['developer', 'tester']), '');
    });

    it('nests, keeping a line only when every enclosing condition holds', () => {
        const text =
            'before\n<!-- role: architect -->\nouter\n<!-- role: !tester -->\ninner\n<!-- /role -->\nafter inner\n<!-- /role -->\nafter all\n';
        assert.equal(
            ok(text, ['architect']),
            'before\nouter\ninner\nafter inner\nafter all\n',
        );
        assert.equal(
            ok(text, ['architect', 'tester']),
            'before\nouter\nafter inner\nafter all\n',
        );
        assert.equal(ok(text, ['tester']), 'before\nafter all\n');
    });

    it('stops evaluating a condition at the first token that fails', () => {
        // the awk code returned early, so a later bad token is never looked at
        assert.equal(
            ok('<!-- role: tester cto -->\nx\n<!-- /role -->\n', ['developer']),
            '',
        );
    });
});

describe('setting terms', () => {
    const withTickets = (text: string, have: string[], settings: string[]) => {
        const r = renderDoc('doc.md', text, have, ALL, settings);
        assert.ok(r.ok, r.ok ? '' : r.error);
        return r.text;
    };

    it('keeps a tickets block only when the setting holds', () => {
        const text =
            '<!-- role: tickets -->\non\n<!-- /role -->\n<!-- role: !tickets -->\noff\n<!-- /role -->\n';
        assert.equal(withTickets(text, ['tester'], ['tickets']), 'on\n');
        assert.equal(withTickets(text, ['tester'], []), 'off\n');
        assert.equal(ok(text, ['tester']), 'off\n');
    });

    it('combines with role ids', () => {
        const text = '<!-- role: tickets architect -->\nx\n<!-- /role -->\n';
        assert.equal(withTickets(text, ['architect'], ['tickets']), 'x\n');
        assert.equal(withTickets(text, ['architect'], []), '');
        assert.equal(withTickets(text, ['tester'], ['tickets']), '');
        const any = '<!-- role: tickets|architect -->\nx\n<!-- /role -->\n';
        assert.equal(withTickets(any, ['tester'], ['tickets']), 'x\n');
        assert.equal(withTickets(any, ['tester'], []), '');
    });

    it('never drops a table row or column', () => {
        const text =
            '| Item | Tickets |\n|---|---|\n| Tickets | a |\n| Other | b |\n';
        assert.equal(withTickets(text, ['tester'], []), text);
        assert.equal(withTickets(text, ['tester'], ['tickets']), text);
    });

    it('still rejects an unknown term, in the same words', () => {
        const r = renderDoc(
            'doc.md',
            '<!-- role: tickets cto -->\nx\n<!-- /role -->\n',
            ['tester'],
            ALL,
            ['tickets'],
        );
        assert.deepEqual(r, {
            ok: false,
            error: 'doc.md line 1: unknown role in marker: cto',
        });
    });
});

describe('marker errors', () => {
    it('rejects an empty condition', () => {
        fails(
            'a\n<!-- role:  -->\nx\n<!-- /role -->\n',
            ['tester'],
            'doc.md line 2: role marker without a condition',
        );
    });

    it('rejects a bare bang', () => {
        fails(
            '<!-- role: ! -->\nx\n<!-- /role -->\n',
            ['tester'],
            'doc.md line 1: empty role in marker',
        );
    });

    it('rejects a negated any-of', () => {
        fails(
            '<!-- role: !tester|developer -->\nx\n<!-- /role -->\n',
            ['tester'],
            'doc.md line 1: a negated role condition takes one role',
        );
    });

    it('rejects an unknown role', () => {
        fails(
            '<!-- role: cto -->\nx\n<!-- /role -->\n',
            ['tester'],
            'doc.md line 1: unknown role in marker: cto',
        );
        fails(
            '<!-- role: tester|cto -->\nx\n<!-- /role -->\n',
            ['tester'],
            'doc.md line 1: unknown role in marker: cto',
        );
    });

    it('rejects an empty alternative', () => {
        fails(
            '<!-- role: tester| -->\nx\n<!-- /role -->\n',
            ['tester'],
            'doc.md line 1: unknown role in marker: ',
        );
    });

    it('rejects a malformed marker', () => {
        fails(
            'x\n<!-- role tester -->\n',
            ['tester'],
            'doc.md line 2: malformed role marker',
        );
        fails(
            'text <!-- /role --> more\n',
            ['tester'],
            'doc.md line 1: malformed role marker',
        );
        fails(
            '<!-- role: tester -->x\n',
            ['tester'],
            'doc.md line 1: malformed role marker',
        );
    });

    it('rejects a closing marker with no opening one', () => {
        fails(
            'a\n<!-- /role -->\n',
            ['tester'],
            'doc.md line 2: closing role marker without an opening one',
        );
    });

    it('rejects a block that is never closed', () => {
        fails(
            'a\n<!-- role: tester -->\nb\n',
            ['tester'],
            'doc.md: a role block is never closed',
        );
    });

    it('checks markers inside a dropped block too', () => {
        fails(
            '<!-- role: designer -->\n<!-- role bad -->\n<!-- /role -->\n',
            ['tester'],
            'doc.md line 2: malformed role marker',
        );
        fails(
            '<!-- role: designer -->\n<!-- role: cto -->\n<!-- /role -->\n<!-- /role -->\n',
            ['tester'],
            'doc.md line 2: unknown role in marker: cto',
        );
    });

    it('uses the label it was given', () => {
        const r = renderDoc(
            '.claude/skills/shield/SKILL.md',
            '<!-- /role -->\n',
            ['tester'],
            ALL,
        );
        assert.deepEqual(r, {
            ok: false,
            error: '.claude/skills/shield/SKILL.md line 1: closing role marker without an opening one',
        });
    });
});

describe('tables', () => {
    it('drops a column whose header names a missing role', () => {
        const text =
            '| Item | Architect | Developer |\n|---|---|---|\n| one | a | d |\n';
        assert.equal(
            ok(text, ['developer']),
            '| Item | Developer |\n|---|---|\n| one | d |\n',
        );
        assert.equal(ok(text, ['architect', 'developer']), text);
    });

    it('drops a row whose first cell names a missing role', () => {
        const text =
            '| Role | Job |\n|---|---|\n| Architect | plans |\n| Product Owner | accepts |\n| Other | x |\n';
        assert.equal(
            ok(text, ['architect']),
            '| Role | Job |\n|---|---|\n| Architect | plans |\n| Other | x |\n',
        );
    });

    it('never drops the header row itself, and ignores names that are not roles', () => {
        const text = '| Developer | x |\n|---|---|\n| Developer | y |\n';
        assert.equal(ok(text, ['tester']), '| x |\n|---|\n');
    });

    it('starts again with the next table', () => {
        const text =
            '| A | Tester |\n|---|---|\n| 1 | 2 |\n\n| B | Developer |\n|---|---|\n| 3 | 4 |\n';
        assert.equal(
            ok(text, ['tester']),
            '| A | Tester |\n|---|---|\n| 1 | 2 |\n\n| B |\n|---|\n| 3 |\n',
        );
    });

    it('treats an indented pipe line as a table row', () => {
        assert.equal(
            ok('  | A | Developer |\n  | - | - |\n', ['tester']),
            '  | A |\n  | - |\n',
        );
    });
});

describe('blank lines and endings', () => {
    it('squeezes repeated blank lines, counting whitespace-only lines as blank', () => {
        assert.equal(ok('a\n\n\n \t\nb\n', ['tester']), 'a\n\nb\n');
    });

    it('does not let a dropped block reset the blank state', () => {
        const text = 'a\n\n<!-- role: designer -->\nx\n<!-- /role -->\n\nb\n';
        assert.equal(ok(text, ['tester']), 'a\n\nb\n');
    });

    it("lets a kept block's text reset it", () => {
        const text = 'a\n\n<!-- role: tester -->\nx\n<!-- /role -->\n\nb\n';
        assert.equal(ok(text, ['tester']), 'a\n\nx\n\nb\n');
    });

    it('adds a final newline, and keeps carriage returns', () => {
        assert.equal(ok('a\nb', ['tester']), 'a\nb\n');
        assert.equal(ok('a\r\nb\r\n', ['tester']), 'a\r\nb\r\n');
    });

    it('renders an empty file as an empty file, and a lone newline as one blank line', () => {
        assert.equal(ok('', ['tester']), '');
        assert.equal(ok('\n', ['tester']), '\n');
    });
});
