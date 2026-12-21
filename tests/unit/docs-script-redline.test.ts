import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
    body,
    BY,
    docx,
    nodes,
    num,
    NUM1,
    numbering,
    p,
    part,
    project,
    r,
    type Ran,
    script,
    settle,
    unzip,
    W,
    xml,
    zip,
} from './docs-script-helper.ts';

const TO = 'legal/acme/drafts/002.docx';

function redline(
    data: Buffer,
    edits: unknown,
    ...more: string[]
): Ran & { data: Buffer | undefined } {
    const dir = project();
    writeFileSync(join(dir, 'a.docx'), data);
    writeFileSync(join(dir, 'edits.json'), JSON.stringify(edits));
    const ran = script(dir, ['redline', 'a.docx', 'edits.json', TO, ...more]);
    assert.ok(readFileSync(join(dir, 'a.docx')).equals(data));
    const path = join(dir, TO);
    return { ...ran, data: existsSync(path) ? readFileSync(path) : undefined };
}

const documentOf = (data: Buffer) => part(data, 'word/document.xml');

/** Redlines a document, checking that rejecting every change gives the original back. */
function changed(data: Buffer, edits: unknown): string {
    const result = redline(data, edits);
    assert.equal(result.code, 0, result.err);
    const document = documentOf(result.data!);
    assert.deepEqual(
        settle(document, 'reject'),
        settle(documentOf(data), 'reject'),
    );
    const ids = nodes(xml(document))
        .filter((n) => /^w:(ins|del|moveTo|moveFrom)$/.test(n.name))
        .map((n) => /w:id="(\d+)"/.exec(n.attrs)?.[1]);
    assert.equal(new Set(ids).size, ids.length, 'ids repeat');
    return document;
}
const accepted = (data: Buffer, edits: unknown) =>
    settle(changed(data, edits), 'accept');

function refused(data: Buffer, edits: unknown, ...patterns: RegExp[]): void {
    const result = redline(data, edits);
    assert.equal(result.code, 1, result.err || result.out);
    for (const pattern of patterns) assert.match(result.err, pattern);
    assert.equal(result.out, '');
    assert.equal(result.data, undefined);
}

const b = '<w:b/>';
const B = '[<w:rPr><w:b>]';

describe('shield-docs redline: replacing text', () => {
    it('changes only the words that differ', () => {
        const document = changed(
            docx(p(r('The cap is £1,000,000 in any year.'))),
            [
                {
                    paragraph: 'P1',
                    find: 'cap is £1,000,000 in any year',
                    replace: 'cap is £10,000 in each year',
                },
            ],
        );
        assert.deepEqual(
            [...document.matchAll(/<w:delText[^>]*>([^<]*)/g)].map((m) => m[1]),
            ['£1,000,000', 'any'],
        );
        assert.deepEqual(settle(document, 'accept'), [
            '|The cap is £10,000 in each year.',
        ]);
    });
    it('keeps formatting across runs, split words included', () =>
        assert.deepEqual(
            accepted(
                docx(p(r('The ') + r('Sup', b) + r('plier', b) + r(' pays'))),
                [
                    {
                        paragraph: 'P1',
                        find: 'Supplier pays',
                        replace: 'Customer pays',
                    },
                ],
            ),
            [`|The ${B}Customer[] pays`],
        ));
    it('inserts and deletes without touching the rest', () => {
        const data = docx(p(r('pay within 30 days')));
        assert.deepEqual(
            accepted(data, [
                { paragraph: 'P1', find: 'pay', replace: 'must pay' },
                { paragraph: 'P1', find: 'days', replace: 'days of invoice' },
            ]),
            ['|must pay within 30 days of invoice'],
        );
        assert.deepEqual(
            accepted(data, [
                { paragraph: 'P1', find: ' within 30 days', replace: '' },
            ]),
            ['|pay'],
        );
    });
    it('finds text across tabs, special characters and entities', () =>
        assert.deepEqual(
            accepted(
                docx(
                    p(
                        '<w:r><w:t>A &amp; B</w:t><w:tab/><w:t xml:space="preserve">x  y&#163;</w:t><w:noBreakHyphen/></w:r>',
                    ),
                ),
                [{ paragraph: 'P1', find: 'B x y£-', replace: 'B <z>' }],
            ),
            ['|A &amp; B<w:tab>&lt;z&gt;'],
        ));
    it('edits one cell of a table row, with its pipe as read shows it', () => {
        const cell = (text: string) => `<w:tc>${p(r(text))}</w:tc>`;
        const data = docx(
            `<w:tbl><w:tr>${cell('Fee')}${cell('a|b')}</w:tr></w:tbl>${p(r('z'))}`,
        );
        assert.deepEqual(
            accepted(data, [{ paragraph: 'P1', find: 'a\\|b', replace: 'c' }]),
            ['|Fee', '|c', '|z'],
        );
        refused(
            data,
            [{ paragraph: 'P1', find: 'Fee | a', replace: 'x' }],
            /edit 1 \(P1\): finds its text across two/,
        );
    });
    it('makes several edits in one paragraph', () =>
        assert.deepEqual(
            accepted(docx(p(r('one two three four'))), [
                { paragraph: 'P1', find: 'four', replace: '4' },
                { paragraph: 'P1', find: 'one', replace: '1' },
                { paragraph: 'P1', find: 'two three', replace: '' },
            ]),
            ['|1  4'],
        ));
    it('gets any mix of runs and words right', () => {
        let seed = 7;
        const pick = (n: number) => {
            seed = (seed * 48271) % 2147483647;
            return seed % n;
        };
        const words = [
            'the',
            'fee',
            'of',
            '£5',
            'is,',
            'due',
            'not',
            'B&amp;C',
        ];
        const some = (n: number) =>
            Array.from({ length: n }, () => words[pick(words.length)]!);
        const paragraphs: string[] = [];
        const edits: unknown[] = [];
        const wanted: string[] = [];
        for (let i = 0; i < 60; i += 1) {
            const old = some(3 + pick(9)).join(' ');
            const next = [
                ...old.split(' ').filter(() => pick(4) > 0),
                ...some(pick(3)),
            ].join(' ');
            const plain = (text: string) => text.replaceAll('&amp;', '&');
            let runs = '';
            for (let at = 0; at < old.length;) {
                let to = Math.min(old.length, at + 1 + pick(8));
                if (/&[a-z]*$/.test(old.slice(at, to)))
                    to = old.indexOf(';', to) + 1;
                runs += r(old.slice(at, to), pick(3) === 0 ? b : '');
                at = to;
            }
            paragraphs.push(p(runs));
            wanted.push(next);
            if (old !== next)
                edits.push({
                    paragraph: `P${i + 1}`,
                    find: plain(old),
                    replace: plain(next),
                });
        }
        const lines = accepted(docx(paragraphs.join('')), edits).map((l) =>
            l.replace(/^\|/, '').replaceAll(B, '').replaceAll('[]', ''),
        );
        assert.deepEqual(lines, wanted);
    });
});

describe('shield-docs redline: whole paragraphs', () => {
    const pStyle = '<w:pStyle w:val="H"/>';
    const three = docx(
        p(r('one')) + p(r('two', b), pStyle) + p(r('three')) + '<w:sectPr/>',
    );
    it('adds paragraphs after one, in order, with its properties and main formatting', () =>
        assert.deepEqual(
            accepted(three, [
                { paragraph: 'P2', insertAfter: 'new A' },
                { paragraph: 'P2', insertAfter: 'new B' },
            ]),
            [
                '|one',
                `<w:pStyle w:val="H">|${B}two`,
                `<w:pStyle w:val="H">|${B}new A`,
                `<w:pStyle w:val="H">|${B}new B`,
                '|three',
            ],
        ));
    it('adds paragraphs after the last one, and before a table', () => {
        assert.deepEqual(
            accepted(three, [
                { paragraph: 'P3', insertAfter: 'four' },
                { paragraph: 'P3', insertAfter: 'five' },
            ]).slice(2),
            ['|three', '|four', '|five'],
        );
        assert.deepEqual(
            accepted(
                docx(
                    `${p(r('a'))}<w:tbl><w:tr><w:tc>${p(r('b'))}</w:tc></w:tr></w:tbl>${p('')}`,
                ),
                [{ paragraph: 'P1', insertAfter: 'c' }],
            ),
            ['|a', '|c', '|b', '|'],
        );
    });
    it('numbers a new clause, which read then shows', () => {
        const clause = (text: string, level: number) =>
            p(r(text), num(1, level));
        const { data } = redline(
            docx(clause('One', 0) + clause('Sub', 1) + clause('Two', 0), {
                numbering: numbering(NUM1),
            }),
            [{ paragraph: 'P2', insertAfter: 'New' }],
        );
        assert.deepEqual(body(data!), [
            '[P1] 1. One',
            '[P2] 1.1 Sub',
            '[P3] 1.2 {+New+}{+¶+}',
            '[P4] 2. Two',
        ]);
    });
    it('deletes a paragraph with its break, fields and notes included', () => {
        const field = (type: string) =>
            `<w:r><w:fldChar w:fldCharType="${type}"/></w:r>`;
        const data = docx(
            p(
                `${r('See ')}${field('begin')}<w:r><w:instrText> REF x </w:instrText></w:r>${field('separate')}${r('4')}${field('end')}<w:r><w:footnoteReference w:id="1"/></w:r>`,
                '<w:rPr><w:b/></w:rPr>',
            ) + p(r('next')),
        );
        const document = changed(data, [{ paragraph: 'P1', delete: true }]);
        assert.deepEqual(settle(document, 'accept'), ['|next']);
        assert.match(document, /<w:delInstrText> REF x <\/w:delInstrText>/);
        assert.match(document, /<w:rPr><w:del [^>]*\/><w:b\/><\/w:rPr>/);
    });
    it('swaps a paragraph for a new one', () =>
        assert.deepEqual(
            accepted(three, [
                { paragraph: 'P1', delete: true },
                { paragraph: 'P1', insertAfter: 'uno' },
            ]),
            ['|uno', `<w:pStyle w:val="H">|${B}two`, '|three'],
        ));
    it('leaves an empty paragraph where the last one was, as Word does', () =>
        assert.deepEqual(
            accepted(three, [{ paragraph: 'P3', delete: true }]).slice(2),
            ['|'],
        ));
    it('puts a break before a section or an old change to the properties', () => {
        const data = docx(
            p(
                r('a'),
                `<w:jc w:val="left"/><w:pPrChange ${BY}><w:pPr/></w:pPrChange>`,
            ) + p(r('b')),
        );
        assert.match(
            changed(data, [{ paragraph: 'P1', delete: true }]),
            /<w:jc w:val="left"\/><w:rPr><w:del [^>]*\/><\/w:rPr><w:pPrChange/,
        );
    });
});

describe("shield-docs redline: other people's changes", () => {
    const data = docx(
        p(
            `${r('Fee ')}<w:ins ${BY}>${r('of £5 a month')}</w:ins><w:del w:id="2" w:author="Sam Lee"><w:r><w:delText> once</w:delText></w:r></w:del>${r(' due')}`,
        ) + p(r('next')),
    );
    it('nests a deletion in an insertion, and splits it round new text', () => {
        const document = changed(data, [
            {
                paragraph: 'P1',
                find: '£5 a month due',
                replace: '£9 a month due now',
            },
        ]);
        assert.match(
            document,
            /<w:ins w:id="1" w:author="Sam Lee"[^>]*><w:r><w:t[^>]*>of <\/w:t><\/w:r><w:del [^>]*"shield draft"[^>]*><w:r><w:delText[^>]*>£5<\/w:delText><\/w:r><\/w:del><\/w:ins><w:ins [^>]*"shield draft"/,
        );
        assert.deepEqual(settle(document, 'accept', 'Sam Lee').length, 2);
        const both = settle(document, 'accept')[0]!;
        assert.ok(both.includes('£9') && !both.includes('£5'), both);
        assert.ok(both.endsWith(' due now'), both);
        assert.ok(both.includes('w:del{ once'), both);
    });
    it('deletes a paragraph that holds them', () => {
        const lines = accepted(data, [{ paragraph: 'P1', delete: true }]);
        assert.equal(lines.length, 1);
        assert.ok(lines[0]!.endsWith('next'));
    });
    it("won't find deleted text", () =>
        refused(
            data,
            [{ paragraph: 'P1', find: 'once', replace: 'x' }],
            /edit 1 \(P1\): finds its text only where it is hidden, already deleted/,
        ));
});

describe('shield-docs redline: comments and parts', () => {
    it('adds a comments part, its type and its relationship', () => {
        const result = redline(
            docx(p(r('one two three')) + p(r('four'))),
            [
                {
                    paragraph: 'P1',
                    find: 'two',
                    comment: 'Why?\n\nSecond <line>',
                },
                { paragraph: 'P2', comment: 'All of it' },
                { paragraph: 'P2', insertAfter: 'five', comment: 'New' },
            ],
            '--author',
            'Jo "J" Bloggs',
        );
        assert.equal(result.err, '');
        assert.equal(
            result.out,
            `wrote ${TO}: replacements 0, insertions 1, deletions 0, comments 3\n`,
        );
        const data = result.data!;
        for (const bytes of unzip(data).values()) xml(bytes.toString());
        assert.match(
            documentOf(data),
            /<w:t xml:space="preserve">one <\/w:t><\/w:r><w:commentRangeStart w:id="(\d+)"\/><w:r><w:t xml:space="preserve">two<\/w:t><\/w:r><w:commentRangeEnd w:id="\1"\/><w:r><w:commentReference w:id="\1"\/>/,
        );
        assert.match(
            part(data, 'word/comments.xml'),
            /w:author="Jo &quot;J&quot; Bloggs" w:date="[\d-]+T[\d:]+Z" w:initials="J&quot;B"><w:p>.*Why\?.*<\/w:p><w:p>.*Second &lt;line&gt;/,
        );
        assert.match(
            part(data, 'word/_rels/document.xml.rels'),
            /relationships\/comments" Target="comments\.xml"/,
        );
        const dir = project();
        writeFileSync(join(dir, 'b.docx'), data);
        script(dir, ['read', 'b.docx', 'legal/b.md']);
        const text = readFileSync(join(dir, 'legal/b.md'), 'utf8');
        assert.ok(text.includes('one two[C1] three'));
        assert.ok(text.includes('Why? / Second <line>'));
        assert.ok(text.includes('{+five+}[C3]'));
    });
    it('keeps the comments already there', () => {
        const old = `<w:comment w:id="7" w:author="Sam Lee">${p(r('Old'))}</w:comment>`;
        const { data } = redline(
            docx(p(`${r('a')}<w:r><w:commentReference w:id="7"/></w:r>`), {
                comments: `<w:comments ${W}>${old}</w:comments>`,
            }),
            [{ paragraph: 'P1', find: 'a', replace: 'b', comment: 'Mine' }],
        );
        const comments = part(data!, 'word/comments.xml');
        assert.ok(comments.includes(old));
        const ids = [...comments.matchAll(/w:id="(\d+)"/g)].map((m) => m[1]);
        assert.equal(new Set(ids).size, 2);
        assert.ok(documentOf(data!).includes('<w:commentReference w:id="7"/>'));
    });
    it('leaves every other part, and the XML it had no edit for, as they were', () => {
        const odd = `<w:p  w:rsidR="00A1"><w:r><w:t >odd &#x41;</w:t></w:r></w:p>`;
        const before = docx(odd + p(r('x')), {
            styles: `<w:styles ${W}/>`,
        });
        const { data } = redline(before, [
            { paragraph: 'P2', find: 'x', replace: 'y' },
        ]);
        assert.ok(documentOf(data!).includes(odd));
        const [a, z] = [unzip(before), unzip(data!)];
        assert.deepEqual([...a.keys()], [...z.keys()]);
        for (const [name, bytes] of a)
            if (name !== 'word/document.xml')
                assert.ok(z.get(name)!.equals(bytes), name);
    });
});

describe('shield-docs redline: refusals', () => {
    const plain = docx(p(r('one two one')) + p(r('three')));
    const edit = (more: object) => [{ paragraph: 'P1', ...more }];

    it('names every bad edit and writes nothing', () =>
        refused(
            plain,
            [
                { paragraph: 'P1', find: 'two', replace: '2' },
                { paragraph: 'P1', find: 'one', replace: '1' },
                { paragraph: 'P9', delete: true },
                { paragraph: 'P2', find: 'four', replace: '4' },
            ],
            /nothing was written, because of 3 bad edits/,
            /edit 2 \(P1\): finds its text 2 times/,
            /edit 3 \(P9\): names a paragraph the document lacks/,
            /edit 4 \(P2\): doesn't find its text/,
        ));
    for (const [title, edits, pattern] of [
        [
            'an unknown key',
            edit({ find: 'two', replace: 'x', note: 'y' }),
            /unknown key, note/,
        ],
        ['no paragraph', [{ delete: true }], /edit 1 \(-\): needs a paragraph/],
        ['an edit that is not an object', ['P1'], /is not an object/],
        ['nothing to do', edit({}), /changes nothing/],
        ['a find alone', edit({ find: 'two' }), /no replace or comment/],
        ['a replace alone', edit({ replace: 'x' }), /replace with no find/],
        ['an empty find', edit({ find: ' ', replace: 'x' }), /empty find/],
        [
            'a replace that changes nothing',
            edit({ find: 'two', replace: 'two' }),
            /same as its find/,
        ],
        [
            'two actions',
            edit({ delete: true, insertAfter: 'x' }),
            /more than one thing/,
        ],
        ['a delete that is not true', edit({ delete: 'yes' }), /not true/],
        [
            'text that is not text',
            edit({ find: 'two', replace: 2 }),
            /replace that is not text/,
        ],
        [
            'a line break',
            edit({ insertAfter: 'a\nb' }),
            /line break in insertAfter/,
        ],
        [
            'overlapping edits',
            [
                ...edit({ find: 'one two', replace: 'x' }),
                ...edit({ find: 'two one', replace: 'y' }),
            ],
            /edit 2 \(P1\): overlaps edit 1/,
        ],
        [
            'an edit in a deleted paragraph',
            [...edit({ delete: true }), ...edit({ find: 'two', replace: 'y' })],
            /edit 2 \(P1\): overlaps edit 1/,
        ],
    ] satisfies [string, unknown, RegExp][])
        it(`refuses ${title}`, () => refused(plain, edits, pattern));

    it('refuses a list that is empty or not a list', () => {
        refused(plain, [], /isn't a list of edits/);
        refused(plain, { paragraph: 'P1' }, /isn't a list of edits/);
    });
    it('refuses to change hidden text, fields and what it holds', () => {
        const field = (inner: string) =>
            `<w:fldSimple w:instr=" REF x ">${inner}</w:fldSimple>`;
        const data = docx(
            p(r('a ') + r('secret', '<w:vanish/>') + r(' b')) +
                p(`${r('clause ')}${field(r('4.2'))}${r(' applies')}`) +
                p(r('x')),
        );
        refused(
            data,
            [
                { paragraph: 'P1', find: 'secret', replace: 'x' },
                { paragraph: 'P1', delete: true },
                { paragraph: 'P2', find: 'clause 4.2', replace: 'clause 5' },
            ],
            /edit 1 .* only where it is hidden/,
            /edit 2 .* holds hidden text/,
            /edit 3 .* text Word works out itself/,
        );
        assert.deepEqual(
            accepted(data, [
                {
                    paragraph: 'P2',
                    find: 'clause 4.2 applies',
                    replace: 'Clause 4.2 governs',
                },
            ])[1],
            '|Clause 4.2 governs',
        );
    });
    it('refuses a table row, a text box, a section break and a clause number', () => {
        const row = `<w:tbl><w:tr><w:tc>${p(r('cell'))}</w:tc></w:tr></w:tbl>`;
        const box = `<w:r><w:pict><w:txbxContent>${p(r('boxed'))}</w:txbxContent></w:pict></w:r>`;
        const data = docx(
            row +
                p(r('out') + box) +
                p(r('end'), '<w:sectPr/>') +
                p(r('clause'), num(1, 0)),
            { numbering: numbering(NUM1) },
        );
        refused(
            data,
            [
                { paragraph: 'P1', delete: true },
                { paragraph: 'P1', insertAfter: 'x' },
                { paragraph: 'P2', delete: true },
                { paragraph: 'P3', find: 'boxed', replace: 'x' },
                { paragraph: 'P4', delete: true },
                { paragraph: 'P5', insertAfter: '2. More' },
            ],
            /edit 1 .* deletes a table row/,
            /edit 2 .* after a table row/,
            /edit 3 .* holds a text box/,
            /edit 4 .* is in a text box/,
            /edit 5 .* section break/,
            /edit 6 .* leave it out/,
        );
    });
    it('refuses to delete the last paragraph and follow it with another', () =>
        refused(
            plain,
            [
                { paragraph: 'P2', delete: true },
                { paragraph: 'P2', insertAfter: 'x' },
            ],
            /use find and replace on "three"/,
        ));
    it('refuses signed documents, other kinds of file and bad JSON', () => {
        const parts = Object.fromEntries(
            [...unzip(plain)].map(([name, bytes]) => [name, bytes.toString()]),
        );
        refused(
            zip({ ...parts, '_xmlsignatures/sig1.xml': '<a/>' }),
            [{ paragraph: 'P1', delete: true }],
            /digitally signed/,
        );
        const dir = project();
        writeFileSync(join(dir, 'a.docx'), plain);
        writeFileSync(join(dir, 'a.docm'), plain);
        writeFileSync(join(dir, 'a.json'), '[{');
        for (const [args, pattern] of [
            [['a.docx', 'a.json', TO], /isn't valid JSON/],
            [['a.docm', 'a.json', TO], /give a \.docx file/],
            [['a.docx', 'a.docx', TO], /give a \.json file/],
            [['a.docx', 'a.json', 'a.docx'], /inside legal/],
            [['a.docx', 'a.json', TO, '--author', ' '], /author name/],
        ] satisfies [string[], RegExp][]) {
            const { code, err } = script(dir, ['redline', ...args]);
            assert.equal(code, 1);
            assert.match(err, pattern);
        }
        assert.ok(!existsSync(join(dir, TO)));
    });
});
