import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
    appendBlock,
    hasMarker,
    ignoresShield,
    importsAgents,
    removeBlock,
    replaceBlock,
    withoutMarkerLines,
} from '../../src/blocks.ts';

const START = '<!-- shield:start';
const END = '<!-- shield:end';
const block = `${START}: managed -->\nNew text.\n${END} -->\n`;

describe('finding a marker', () => {
    it('matches a line that starts with the prefix', () => {
        assert.equal(hasMarker(`a\n${START}: x -->\n`, START), true);
        assert.equal(hasMarker(`a\n ${START}\n`, START), false);
        assert.equal(hasMarker('', START), false);
        assert.equal(hasMarker(`x ${START}`, START), false);
    });
});

describe('appending a block', () => {
    it('writes the block alone to an empty file', () => {
        assert.equal(appendBlock('', block), block);
    });

    it('leaves a blank line before the block', () => {
        assert.equal(appendBlock('# Rules\n', block), `# Rules\n\n${block}`);
    });

    it('adds the missing final newline first', () => {
        assert.equal(appendBlock('# Rules', block), `# Rules\n\n${block}`);
    });

    it('does not collapse existing blank lines', () => {
        assert.equal(appendBlock('a\n\n', block), `a\n\n\n${block}`);
    });
});

describe('replacing a block', () => {
    it('replaces everything from the start marker to the end marker', () => {
        const text = `top\n\n${START}: old -->\nold 1\nold 2\n${END} -->\nbottom\n`;
        assert.equal(
            replaceBlock(text, block, START, END),
            `top\n\n${block}bottom\n`,
        );
    });

    it('replaces each block when there are two', () => {
        const text = `${START}\nx\n${END}\nmid\n${START}\ny\n${END}\n`;
        assert.equal(
            replaceBlock(text, block, START, END),
            `${block}mid\n${block}`,
        );
    });

    it('gives the file a final newline', () => {
        assert.equal(
            replaceBlock(`a\n${START}\nx\n${END} -->`, block, START, END),
            `a\n${block}`,
        );
        assert.equal(replaceBlock('a\nb', block, START, END), 'a\nb\n');
    });

    it('drops what follows the start marker when the end marker comes first', () => {
        assert.equal(
            replaceBlock(`${END}\na\n${START}\nb\n`, block, START, END),
            `${END}\na\n${block}`,
        );
    });
});

describe('removing a block', () => {
    it('removes the block and the blank line before it', () => {
        assert.equal(
            removeBlock(`# Rules\n\n${block}`, START, END),
            '# Rules\n',
        );
    });

    it('keeps the text after the block', () => {
        assert.equal(removeBlock(`a\n\n${block}\nb\n`, START, END), 'a\n\nb\n');
    });

    it('removes only one blank line when there are several', () => {
        assert.equal(removeBlock(`a\n\n\n${block}`, START, END), 'a\n\n');
    });

    it('keeps trailing blank lines at the end of the file', () => {
        assert.equal(removeBlock(`${block}\n\n`, START, END), '\n\n');
        assert.equal(removeBlock('a\n  \n', START, END), 'a\n  \n');
    });

    it('leaves nothing but the blank lines of a file that held only the block', () => {
        assert.equal(removeBlock(block, START, END), '');
        assert.equal(removeBlock(`\n${block}`, START, END), '');
    });

    it('removes a block with no end marker through to the end of the file', () => {
        assert.equal(removeBlock(`a\n\n${START}\nx\n`, START, END), 'a\n');
    });
});

describe('CLAUDE.md importing AGENTS.md', () => {
    it('recognises the import line, with or without ./ and trailing blanks', () => {
        assert.equal(importsAgents('@AGENTS.md\n'), true);
        assert.equal(importsAgents('# Mine\n@./AGENTS.md  \nmore\n'), true);
        assert.equal(importsAgents('@AGENTS.md\r\n'), true);
    });

    it('does not match other text', () => {
        assert.equal(importsAgents('see @AGENTS.md\n'), false);
        assert.equal(importsAgents('@AGENTS.md.bak\n'), false);
        assert.equal(importsAgents(' @AGENTS.md\n'), false);
        assert.equal(importsAgents(''), false);
    });
});

describe(".gitignore ignoring .shield outside shield's section", () => {
    const GSTART = '# shield:start';
    const GEND = '# shield:end';

    it('accepts the four exact forms, with trailing spaces, tabs or a carriage return', () => {
        for (const line of [
            '.shield',
            '.shield/',
            '/.shield',
            '/.shield/',
            '.shield/  ',
            '.shield\t',
            '/.shield\r',
        ]) {
            assert.equal(
                ignoresShield(`node_modules\n${line}\n`, GSTART, GEND),
                true,
                JSON.stringify(line),
            );
        }
        assert.equal(ignoresShield('.shield', GSTART, GEND), true);
    });

    it('rejects other lines', () => {
        for (const line of [
            '.shield-old',
            '# .shield/',
            ' .shield',
            '.shield/x',
            '!.shield/',
            '.shields',
            '',
        ]) {
            assert.equal(
                ignoresShield(`a\n${line}\n`, GSTART, GEND),
                false,
                JSON.stringify(line),
            );
        }
    });

    it("doesn't count the line inside shield's own section", () => {
        const section = `${GSTART} (managed)\n.shield/\n${GEND}\n`;
        assert.equal(ignoresShield(`a\n\n${section}`, GSTART, GEND), false);
        assert.equal(
            ignoresShield(`.shield\n\n${section}`, GSTART, GEND),
            true,
        );
        assert.equal(
            ignoresShield(`${section}/.shield/\n`, GSTART, GEND),
            true,
        );
    });
});

describe('a block without its marker lines', () => {
    it('drops the start and end marker lines and keeps the rest', () => {
        assert.equal(withoutMarkerLines(block, START, END), 'New text.\n');
        assert.equal(
            withoutMarkerLines(
                `${START} x\n## Title\n\n- a\n${END}\n`,
                START,
                END,
            ),
            '## Title\n\n- a\n',
        );
    });

    it('turns the AGENTS.md template into its body', () => {
        const template = readFileSync(
            join(import.meta.dirname, '../../templates/AGENTS.block.md'),
            'utf8',
        );
        const body = withoutMarkerLines(template, START, END);
        assert.ok(body.startsWith('## shield agent team\n'));
        assert.ok(!body.includes('shield:start'));
        assert.ok(!body.includes('shield:end'));
        assert.equal(
            body,
            template
                .split('\n')
                .filter((l) => !l.startsWith(START) && !l.startsWith(END))
                .join('\n'),
        );
    });
});
