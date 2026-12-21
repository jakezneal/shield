import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
    body,
    nodes,
    part,
    project,
    type Ran,
    script,
    unzip,
    xml,
} from './docs-script-helper.ts';

const TO = 'legal/acme/drafts/001.docx';

function create(draft: string): Ran & { data: Buffer | undefined } {
    const dir = project();
    writeFileSync(join(dir, 'draft.md'), draft);
    const ran = script(dir, ['create', 'draft.md', TO]);
    const path = join(dir, TO);
    return { ...ran, data: existsSync(path) ? readFileSync(path) : undefined };
}

function made(blocks: string): Buffer {
    const { data, err } = create(`# Agreement\n\n${blocks}\n`);
    return data ?? assert.fail(err);
}

const lines = (blocks: string): string[] =>
    body(made(blocks))
        .slice(1)
        .map((l) => l.replace(/^\[P\d+\] /, ''));

function refused(draft: string, pattern: RegExp): void {
    const { code, err, out, data } = create(draft);
    assert.equal(code, 1, err);
    assert.match(err, pattern);
    assert.equal(out, '');
    assert.equal(data, undefined);
}

describe('shield-docs create: the document', () => {
    it('reads back as it was written', () =>
        assert.deepEqual(
            lines(
                [
                    '## Parties',
                    'Acme Ltd & "Beta" <£5>',
                    '## 1. Definitions',
                    '1.1 In this agreement:',
                    '(a) **Fees** means the *fees*;',
                    '(b) **Term** means:',
                    '(i) a year; or',
                    '(ii) less.',
                    '1.2 Second',
                    '## 2. Payment',
                    '- one',
                    '### Late payment',
                    '3. Not a heading',
                ].join('\n\n'),
            ),
            [
                '(heading 1) Parties',
                'Acme Ltd & "Beta" <£5>',
                '(heading 1) 1. Definitions',
                '1.1 In this agreement:',
                '(a) Fees means the fees;',
                '(b) Term means:',
                '(i) a year; or',
                '(ii) less.',
                '1.2 Second',
                '(heading 1) 2. Payment',
                '- one',
                '(heading 2) Late payment',
                '3. Not a heading',
            ],
        ));
    it('takes items on neighbouring lines, and joins wrapped lines', () =>
        assert.deepEqual(lines('1. A clause\nthat wraps\n(a) one\n(b) two'), [
            '1. A clause that wraps',
            '(a) one',
            '(b) two',
        ]));
    it('prints counts and highlights placeholders', () => {
        const { out, data } = create(
            '# T\n\n## Parties\n\nBetween [NAME] and [TO CONFIRM: who].\n\n| A | B |\n|---|---|\n| [x] | y |\n',
        );
        assert.equal(
            out,
            `wrote ${TO}: headings 2, paragraphs 1, tables 1, placeholders 3\n`,
        );
        const document = part(data!, 'word/document.xml');
        assert.ok(
            document.includes(
                '<w:highlight w:val="yellow"/></w:rPr><w:t xml:space="preserve">[TO CONFIRM: who]</w:t>',
            ),
        );
        assert.equal(document.match(/w:highlight/g)?.length, 3);
    });
    it('formats bold and italic, and takes escapes as text', () => {
        const document = part(
            made('**a** *b* ***c*** \\*d\\* \\[e\\] 1 \\# ____'),
            'word/document.xml',
        );
        for (const run of [
            '<w:rPr><w:b/><w:bCs/></w:rPr><w:t xml:space="preserve">a<',
            '<w:rPr><w:i/><w:iCs/></w:rPr><w:t xml:space="preserve">b<',
            '<w:rPr><w:b/><w:bCs/><w:i/><w:iCs/></w:rPr><w:t xml:space="preserve">c<',
            '> *d* [e] 1 # ____<',
        ])
            assert.ok(document.includes(run), run);
        assert.ok(!document.includes('w:highlight'));
    });
    it('builds tables, with escaped pipes', () =>
        assert.deepEqual(
            lines('| Fee | When |\n| --- | :-: |\n| £1 | a\\|b |\n\nAfter'),
            ['Table 1:', '| Fee | When |', '| £1 | a\\|b |', 'After'],
        ));
    it('is A4 at 11pt, with real heading styles and page numbers', () => {
        const data = made('## 1. One');
        assert.match(
            part(data, 'word/document.xml'),
            /<w:pgSz w:w="11906" w:h="16838"\/>/,
        );
        assert.match(
            part(data, 'word/document.xml'),
            /<w:pPr><w:pStyle w:val="Heading1"\/><w:numPr>/,
        );
        assert.match(part(data, 'word/styles.xml'), /<w:sz w:val="22"\/>/);
        const footer = part(data, 'word/footer.xml');
        assert.match(footer, / PAGE .* of .* NUMPAGES /);
    });
    it('is well-formed, with every part typed and every relationship met', () => {
        const parts = unzip(made('1. a\n\n| a |\n|---|\n| b |'));
        for (const [name, data] of parts) {
            xml(data.toString());
            assert.ok(
                name.endsWith('.rels') ||
                    name === '[Content_Types].xml' ||
                    parts
                        .get('[Content_Types].xml')!
                        .includes(`PartName="/${name}"`),
                name,
            );
        }
        const rels = parts.get('word/_rels/document.xml.rels')!.toString();
        for (const [, path] of rels.matchAll(/Target="([^"]*)"/g))
            assert.ok(parts.has(`word/${path}`), path);
        const footer = /Id="(\w+)"[^>]*Target="footer.xml"/.exec(rels)?.[1];
        assert.ok(
            parts
                .get('word/document.xml')!
                .includes(
                    `<w:footerReference w:type="default" r:id="${footer}"/>`,
                ),
        );
    });
});

describe('shield-docs create: numbers', () => {
    const numbers = (...written: string[]) =>
        assert.deepEqual(
            lines(written.map((n) => `${n} x`).join('\n\n')).map((l) =>
                l.replace(/^\(heading 1\) /, '## ').replace(/ x$/, ''),
            ),
            written,
        );
    const letters = 'abcdefghijklmnopqrstuvwxyz'.split('').map((l) => `(${l})`);

    it('takes (i) after (h) as a letter, and as a numeral elsewhere', () => {
        const data = made(
            ['1. x', ...letters.map((l) => `${l} x`)].join('\n\n'),
        );
        const levels = nodes(xml(part(data, 'word/document.xml')))
            .filter((n) => n.name === 'w:ilvl')
            .map((n) => n.attrs.trim());
        assert.deepEqual(levels, [
            'w:val="0"',
            ...letters.map(() => 'w:val="2"'),
        ]);
        numbers('1.', '(a)', '(i)', '(ii)', '(b)', '(i)');
        numbers('1.', ...letters, '(aa)', '(bb)');
    });
    it('keeps to numerals inside a list of them', () =>
        numbers(
            '1.',
            ...letters.slice(0, 21),
            '(i)',
            '(ii)',
            '(iii)',
            '(iv)',
            '(v)',
            '(vi)',
        ));
    it('restarts at 1. after an unnumbered heading, or carries on', () => {
        numbers('## 1.', '1.1', '## 2.', '## Schedule', '1.', '1.1', '2.');
        numbers('## 1.', '## 2.', '## Boilerplate', '## 3.', '3.1');
    });
    it('numbers lists outside clauses on their own', () => {
        numbers('## Background', '(a)', '(b)', '## 1.', '1.1', '(a)');
        assert.deepEqual(lines('(a) x\n\nText\n\n(a) y\n\n(b) z'), [
            '(a) x',
            'Text',
            '(a) y',
            '(b) z',
        ]);
        numbers('## 1.', '## Notes', '(a)', '(b)', '## 2.');
    });
    for (const [title, draft, pattern] of [
        [
            'a skipped clause',
            '## 1. a\n\n## 3. b',
            /line 5 is numbered 3\., but Word will number it 2\./,
        ],
        [
            'a first clause that is not 1',
            '2. a',
            /line 3 is numbered 2\., .* 1\./,
        ],
        [
            'a wrong sub-clause',
            '1. a\n\n1.1 b\n\n2.2 c',
            /line 7 is numbered 2\.2, .* 1\.2/,
        ],
        [
            'a restart with no heading',
            '1. a\n\n2. b\n\n1. c',
            /line 7 is numbered 1\., .* 3\./,
        ],
        [
            'a skipped letter',
            '1. a\n\n(a) b\n\n(c) c',
            /line 7 is numbered \(c\), .* \(b\)/,
        ],
        [
            'a wrong numeral',
            '1. a\n\n(a) b\n\n(i) c\n\n(iii) d',
            /line 9 is numbered \(iii\), .* \(ii\) or \(b\)/,
        ],
        [
            'letters that start again in a clause',
            '1. a\n\n(a) b\n\ntext\n\n(a) c',
            /line 9 is numbered \(a\), .* \(b\)/,
        ],
        [
            'a sub-clause with no clause',
            '1.1 a',
            /line 3 .* no numbered clause is above it/,
        ],
        [
            'a sub-clause under a schedule heading',
            '1. a\n\n## Schedule\n\n1.1 a',
            /line 7 .* no numbered clause/,
        ],
        [
            'a sub-clause after letters',
            '1. a\n\n(a) b\n\n1.1 c',
            /line 7 .* put it before them/,
        ],
        [
            'letters after numerals',
            '1. a\n\n(i) b\n\n(a) c',
            /line 7 .* put it before them/,
        ],
    ] satisfies [string, string, RegExp][])
        it(`refuses ${title}`, () => refused(`# T\n\n${draft}\n`, pattern));
});

describe('shield-docs create: refusals', () => {
    for (const [title, draft, pattern] of [
        ['no title', 'Text', /start the draft with its title/],
        ['an empty draft', '\n', /start the draft with its title/],
        ['a second title', '# A\n\n# B', /line 3 is a second title/],
        ['a code fence', '# A\n\n```\nx\n```', /line 3 has a code fence/],
        ['code marks', '# A\n\na `b`', /line 3 has code marks/],
        ['an HTML tag', '# A\n\na <b>b</b>', /line 3 has an HTML tag/],
        ['an HTML comment', '# A\n\n<!-- b -->', /line 3 has an HTML tag/],
        ['a link', '# A\n\n[a](https://b.example)', /line 3 has a link/],
        ['an image', '# A\n\n![a](b.png)', /line 3 has an image/],
        ['a quotation', '# A\n\n> a', /line 3 has a quotation/],
        ['a rule', '# A\n\n---', /line 3 has a rule/],
        ['a deep heading', '# A\n\n#### B', /line 3 has a heading below/],
        [
            'a heading with no text',
            '# A\n\n##',
            /line 3 has a # with no heading/,
        ],
        [
            'a number an unnumbered heading holds',
            '# A\n\n### 1.1 B',
            /line 3 has a number this heading can't take/,
        ],
        ['a star bullet', '# A\n\n* a', /line 3 has this kind of bullet/],
        [
            'an indented bullet',
            '# A\n\n- a\n  - b',
            /line 4 has an indented bullet/,
        ],
        [
            'a third-level number',
            '# A\n\n1.1.1 a',
            /line 3 has a third-level number/,
        ],
        [
            'a number with no text',
            '# A\n\n(a)',
            /line 3 has \(a\) with no text/,
        ],
        [
            'bold that never closes',
            '# A\n\na **b',
            /line 3 has a \* or \*\* that is never closed/,
        ],
        ['a stray star', '# A\n\n2 * 3', /line 3 has a stray \*/],
        [
            'a bracket that never closes',
            '# A\n\na [b',
            /line 3 has a \[ without/,
        ],
        ['nested brackets', '# A\n\na [b [c]]', /line 3 has a \[ without/],
        ['underscore emphasis', '# A\n\na _b_ c', /line 3 has underscores/],
        [
            'a table with no rule',
            '# A\n\n| a | b |\n| c | d |',
            /line 3 starts a table/,
        ],
        [
            'an uneven table',
            '# A\n\n| a | b |\n|---|---|\n| c |',
            /line 5 has 1 cells, but the table has 2/,
        ],
    ] satisfies [string, string, RegExp][])
        it(`refuses ${title}`, () => refused(`${draft}\n`, pattern));

    it('refuses the wrong kind of file, and text that is not UTF-8', () => {
        const dir = project();
        writeFileSync(join(dir, 'a.txt'), '# A');
        writeFileSync(join(dir, 'a.md'), Buffer.from([0x23, 0x20, 0xff]));
        for (const [args, pattern] of [
            [['a.txt', TO], /give a \.md file/],
            [['a.md', TO], /isn't UTF-8 text/],
            [['b.md', TO], /wasn't found/],
            [['a.md', 'legal/a.md'], /write to a \.docx file inside legal/],
            [['a.md', 'a.docx'], /write to a \.docx file inside legal/],
        ] satisfies [string[], RegExp][]) {
            const { code, err } = script(dir, ['create', ...args]);
            assert.equal(code, 1);
            assert.match(err, pattern);
        }
    });
    it("won't overwrite a document", () => {
        const dir = project();
        writeFileSync(join(dir, 'a.md'), '# A');
        assert.equal(script(dir, ['create', 'a.md', TO]).code, 0);
        const before = readFileSync(join(dir, TO));
        const again = script(dir, ['create', 'a.md', TO]);
        assert.match(again.err, /already exists/);
        assert.ok(readFileSync(join(dir, TO)).equals(before));
    });
});
