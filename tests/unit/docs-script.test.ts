import assert from 'node:assert/strict';
import { existsSync, readFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
    body,
    BY as by,
    docx,
    lvl,
    num,
    NUM1,
    numbering,
    p,
    r,
    type Result,
    run,
    script,
    W,
    work,
    zip,
} from './docs-script-helper.ts';

describe('shield-docs: text', () => {
    it('writes the text and prints only counts', () => {
        const { code, out, text } = run(
            docx(p(r('Fees of &#163;5,000 &amp; VAT')) + p(r('Second'))),
        );
        assert.equal(code, 0);
        assert.match(
            out,
            /^wrote legal\/acme\/text\/001-contract\.md: paragraphs 2, /,
        );
        assert.ok(!out.includes('Fees'));
        assert.ok(text.includes('[P1] Fees of £5,000 & VAT\n'));
    });
    it('reads an archive stored without compression', () =>
        assert.deepEqual(body(docx(p(r('Plain')), {}, true)), ['[P1] Plain']));
    it('joins text split across runs, and turns tabs and breaks into spaces', () =>
        assert.deepEqual(
            body(
                docx(
                    p(
                        `${r('liab')}${r('ility')}<w:r><w:tab/><w:t>cap</w:t><w:br/><w:t>here</w:t><w:noBreakHyphen/></w:r>`,
                    ),
                ),
            ),
            ['[P1] liability cap here-'],
        ));
    it('reads content controls, links and field results, not field codes', () =>
        assert.deepEqual(
            body(
                docx(
                    `<w:sdt><w:sdtPr><w:alias w:val="x"/></w:sdtPr><w:sdtContent>${p(r('Control'))}</w:sdtContent></w:sdt>` +
                        p(
                            `<w:hyperlink>${r('link')}</w:hyperlink><w:r><w:instrText> REF _1 </w:instrText></w:r>${r(' clause 4')}`,
                        ),
                ),
            ),
            ['[P1] Control', '[P2] link clause 4'],
        ));
    it('reads tables by row, with nested paragraphs and pipes escaped', () => {
        const cell = (inner: string) => `<w:tc><w:tcPr/>${inner}</w:tc>`;
        assert.deepEqual(
            body(
                docx(
                    `<w:tbl><w:tr>${cell(p(r('Fee')))}${cell(p(r('a|b')) + p(r('c')))}</w:tr></w:tbl>`,
                ),
            ),
            ['Table 1:', '[P1] | Fee | a\\|b / c |'],
        );
    });
    it('reads a text box once, though Word stores it twice', () => {
        const box = `<w:txbxContent>${p(r('Boxed'))}</w:txbxContent>`;
        assert.deepEqual(
            body(
                docx(
                    p(
                        `${r('Before')}<w:r><mc:AlternateContent><mc:Choice><w:drawing>${box}</w:drawing></mc:Choice><mc:Fallback>${box}</mc:Fallback></mc:AlternateContent></w:r>`,
                    ),
                ),
            ),
            ['[P1] Before', '[P2] Boxed'],
        );
    });
    it('reports images and embedded documents it cannot read', () => {
        const { out, text } = run(
            docx(
                p('<w:r><w:drawing><pic:pic/></w:drawing></w:r>') +
                    '<w:altChunk/>',
            ),
        );
        assert.match(out, /images 1, unread 1/);
        assert.ok(text.includes('[image]'));
        assert.ok(text.includes('[embedded document, not read]'));
    });
    it('reads headings, notes, headers and footers', () => {
        const { text } = run(
            docx(
                p(r('Terms'), '<w:pStyle w:val="H"/>') +
                    p(
                        `${r('Price')}<w:r><w:footnoteReference w:id="2"/></w:r>`,
                    ),
                {
                    styles: `<w:styles ${W}><w:style w:type="paragraph" w:styleId="H"><w:name w:val="heading 2"/></w:style></w:styles>`,
                    footnotes: `<w:footnotes ${W}><w:footnote w:type="separator" w:id="0">${p(r('---'))}</w:footnote><w:footnote w:id="2">${p(r('Excluding VAT'))}</w:footnote></w:footnotes>`,
                    footer: `<w:ftr ${W}>${p(r('Draft 3'))}</w:ftr>`,
                },
            ),
        );
        assert.ok(text.includes('[P1] (heading 2) Terms'));
        assert.ok(text.includes('[P2] Price[F2]'));
        assert.ok(text.includes('[F2] Excluding VAT'));
        assert.ok(text.includes('footer: Draft 3'));
        assert.ok(!text.includes('---'));
    });
});

describe('shield-docs: clause numbers', () => {
    const levels = (...at: number[]) =>
        at.map((l, i) => p(r(`t${i}`), num(1, l))).join('');
    const numbers = (lines: string[]) =>
        lines.map((l) => l.replace(/^\[P\d+\] /, '').replace(/ t\d+$/, ''));

    it('works out multi-level numbers and restarts lower levels', () =>
        assert.deepEqual(
            numbers(
                body(
                    docx(levels(0, 1, 1, 2, 2, 3, 0, 1, 2), {
                        numbering: numbering(NUM1),
                    }),
                ),
            ),
            ['1.', '1.1', '1.2', '(a)', '(b)', '(i)', '2.', '2.1', '(a)'],
        ));
    it('shares a count between lists on one definition, unless one restarts', () => {
        const two = (more: string) =>
            `${NUM1}<w:num w:numId="2"><w:abstractNumId w:val="0"/>${more}</w:num>`;
        const text = levels(0, 0) + p(r('t9'), num(2, 0));
        assert.deepEqual(
            numbers(body(docx(text, { numbering: numbering(two('')) }))),
            ['1.', '2.', '3.'],
        );
        const restart =
            '<w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride>';
        assert.deepEqual(
            numbers(body(docx(text, { numbering: numbering(two(restart)) }))),
            ['1.', '2.', '1.'],
        );
    });
    it('takes numbers from styles, by the level each style is tied to', () => {
        const style = (id: string, more: string) =>
            `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${id}"/>${more}</w:style>`;
        const numPr = '<w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr>';
        const tied =
            lvl(0, 'decimal', '%1', '<w:pStyle w:val="A"/>') +
            lvl(1, 'decimal', '%1.%2', '<w:pStyle w:val="B"/>');
        assert.deepEqual(
            numbers(
                body(
                    docx(
                        ['A', 'B', 'C']
                            .map((s, i) =>
                                p(r(`t${i}`), `<w:pStyle w:val="${s}"/>`),
                            )
                            .join(''),
                        {
                            styles: `<w:styles ${W}>${style('A', numPr)}${style('B', numPr)}${style('C', '<w:basedOn w:val="B"/>')}</w:styles>`,
                            numbering: numbering(NUM1, tied),
                        },
                    ),
                ),
            ),
            ['1', '1.1', '1.2'],
        );
    });
    it('uses plain numbers in legal numbering, dashes for bullets, and none when removed', () => {
        const mixed =
            lvl(0, 'upperRoman', 'Article %1') +
            lvl(1, 'decimal', '%1.%2', '<w:isLgl/>') +
            lvl(2, 'bullet', '*');
        assert.deepEqual(
            numbers(
                body(
                    docx(levels(0, 1, 2) + p(r('t8'), num(0, 0)), {
                        numbering: numbering(NUM1, mixed),
                    }),
                ),
            ),
            ['Article I', '1.1', '-', 't8'],
        );
    });
});

describe('shield-docs: changes, comments and hidden text', () => {
    it('marks insertions, deletions, moves and paragraph breaks', () => {
        const { out, text } = run(
            docx(
                p(
                    `${r('Cap of ')}<w:del ${by}><w:r><w:delText>£1m</w:delText></w:r></w:del><w:ins ${by}>${r('£10k')}</w:ins>`,
                ) +
                    p(
                        `<w:moveFrom ${by}>${r('old')}</w:moveFrom><w:moveTo ${by}>${r('new')}</w:moveTo>`,
                        `<w:rPr><w:del ${by}/></w:rPr>`,
                    ),
            ),
        );
        assert.ok(text.includes('[P1] Cap of {-£1m-}{+£10k+}'));
        assert.ok(text.includes('[P2] {-old-}{+new+}{-¶-}'));
        assert.ok(text.includes('Tracked changes by: Sam Lee\n'));
        assert.match(out, /insertions 2, deletions 3/);
        assert.ok(!out.includes('Sam'));
    });
    it('marks inserted and deleted table rows', () => {
        const row = (name: string) =>
            `<w:tr><w:trPr><w:${name} ${by}/></w:trPr><w:tc>${p(r(name))}</w:tc></w:tr>`;
        assert.deepEqual(
            body(docx(`<w:tbl>${row('ins')}${row('del')}</w:tbl>`)),
            ['Table 1:', '[P1] | ins | {+row+}', '[P2] | del | {-row-}'],
        );
    });
    it('lists comments, tied to where they were made', () => {
        const { text } = run(
            docx(p(`${r('Term')}<w:r><w:commentReference w:id="7"/></w:r>`), {
                comments: `<w:comments ${W}><w:comment w:id="7" w:author="Sam Lee" w:date="2026-12-01T09:00:00Z">${p(r('Too long'))}</w:comment></w:comments>`,
            }),
        );
        assert.ok(text.includes('[P1] Term[C1]'));
        assert.ok(text.includes('[C1] Sam Lee, 2026-12-01: Too long'));
    });
    it('marks hidden text, set directly or by a style', () => {
        const { out, text } = run(
            docx(
                p(
                    r('Shown') +
                        r('secret', '<w:vanish/>') +
                        r('styled', '<w:rStyle w:val="S"/>') +
                        r('shown', '<w:vanish w:val="0"/>'),
                ),
                {
                    styles: `<w:styles ${W}><w:style w:type="character" w:styleId="S"><w:rPr><w:vanish/></w:rPr></w:style></w:styles>`,
                },
            ),
        );
        assert.ok(
            text.includes('[P1] Shown{hidden: secret}{hidden: styled}shown'),
        );
        assert.match(out, /hidden 2/);
    });
    it('drops zero-width and direction characters', () =>
        assert.deepEqual(body(docx(p(r('a​b‮c')))), ['[P1] abc']));
});

describe('shield-docs: refusals', () => {
    const plain = docx(p(r('x')));
    const refused = (result: Result, pattern: RegExp) => {
        assert.equal(result.code, 1, result.err);
        assert.match(result.err, pattern);
        assert.equal(result.text, '');
        assert.equal(result.out, '');
    };

    it('explains its use with the wrong arguments', () => {
        for (const args of [
            [],
            ['read'],
            ['../contract.docx', 'legal/a.md'],
            ['constructor', 'a.docx', 'legal/a.md'],
            ['read', 'a.docx', 'legal/a.md', 'more'],
            ['redline', 'a.docx', 'b.json', 'legal/a.docx', '--by', 'x'],
        ]) {
            const result = script(work, args);
            assert.equal(result.code, 2);
            assert.match(result.err, /^Usage: /);
        }
    });
    for (const to of [
        'notes/a.md',
        'legal/../a.md',
        '../legal/a.md',
        'legal/a.txt',
    ])
        it(`won't write to ${to}`, () =>
            refused(run(plain, { to }), /write to a \.md file inside legal\//));
    it("won't write through a link out of the folder", () => {
        const { dir } = run(plain);
        symlinkSync(work, join(dir, 'legal/out'));
        const result = script(dir, [
            'read',
            '../contract.docx',
            'legal/out/new/a.md',
        ]);
        assert.equal(result.code, 1);
        assert.ok(!existsSync(join(work, 'new')));
    });
    it("won't overwrite a file", () => {
        const { dir, text } = run(plain);
        const to = 'legal/acme/text/001-contract.md';
        const again = script(dir, ['read', '../contract.docx', to]);
        assert.equal(again.code, 1);
        assert.match(again.err, /already exists/);
        assert.equal(readFileSync(join(dir, to), 'utf8'), text);
    });
    it('asks for a .docx when given another kind', () => {
        refused(run(plain, { name: 'a.doc' }), /save the document as \.docx/);
        refused(run(plain, { name: 'a.pdf' }), /give a \.docx file/);
    });
    it('names a password-protected file', () =>
        refused(
            run(Buffer.from('d0cf11e0a1b11ae100000000', 'hex')),
            /password-protected/,
        ));
    it('refuses damaged files, wherever they are cut', () => {
        refused(run(Buffer.from('not a zip')), /damaged/);
        refused(run(zip({ 'a.txt': 'x' })), /damaged/);
        const lost = Buffer.from(plain);
        lost.writeUInt32LE(0xfffffff0, lost.length - 6);
        refused(run(lost), /damaged/);
        refused(run(docx('<w:p><w:r></w:p>')), /damaged/);
        refused(run(docx('<w:p')), /damaged/);
    });
    it("reads names that match JavaScript's own as ordinary text", () =>
        assert.deepEqual(
            body(
                docx(`<constructor>${p(r('&constructor; ok'))}</constructor>`),
            ),
            ['[P1] &constructor; ok'],
        ));
    it('refuses a document type declaration', () =>
        refused(run(docx('<!DOCTYPE x [<!ENTITY a "b">]>')), /damaged/));
    it('refuses a part that unpacks too large, and deep nesting', () => {
        refused(
            run(
                docx(p(r('x'.repeat(50_000)))),
                {},
                { SHIELD_DOCS_MAX_PART: '10000' },
            ),
            /too large once unpacked/,
        );
        refused(
            run(docx('<a>'.repeat(5000) + '</a>'.repeat(5000))),
            /nested too deeply/,
        );
    });
    it('leaves the document unchanged', () => {
        const { dir } = run(plain);
        assert.ok(readFileSync(join(dir, '../contract.docx')).equals(plain));
    });
});
