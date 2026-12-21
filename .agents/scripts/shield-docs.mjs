import {
    closeSync,
    existsSync,
    fstatSync,
    mkdirSync,
    openSync,
    readFileSync,
    realpathSync,
    statSync,
    writeFileSync,
} from 'node:fs';
import {
    dirname,
    extname,
    isAbsolute,
    posix,
    relative,
    resolve,
    sep,
} from 'node:path';
import process from 'node:process';
import { inflateRawSync } from 'node:zlib';

const MAX_FILE = 50 * 1024 * 1024;
const DEFAULT_MAX_PART = 64 * 1024 * 1024;
// Tests lower the size limit.
const override = Number(process.env.SHIELD_DOCS_MAX_PART);
const MAX_PART =
    Number.isFinite(override) && override > 0 ? override : DEFAULT_MAX_PART;
const MAX_DEPTH = 500;
const FOLDER = 'legal';

const USAGE = `Usage: node .agents/scripts/shield-docs.mjs <file.docx> ${FOLDER}/<path>.md
  Writes a Word document's text to a new file in ${FOLDER}/, with clause numbers, tracked changes, comments, notes and hidden text marked. The document is never changed.
`;

class Failure extends Error {}
class Usage extends Error {}

const clean = (text) =>
    text.replace(/[^\P{Cc}\s]|\p{Cf}/gu, '').replace(/\s+/g, ' ');
const oneLine = (text) => clean(String(text)).trim();

const DAMAGED = "refused: the file is damaged or isn't a Word document";

/** The archive's parts by name, each read only when asked for. */
function openZip(data) {
    let end = -1;
    const lowest = Math.max(0, data.length - 22 - 0xffff);
    for (let i = data.length - 22; i >= lowest; i -= 1) {
        if (data.readUInt32LE(i) === 0x06054b50) {
            end = i;
            break;
        }
    }
    if (end === -1) throw new Failure(DAMAGED);
    const entries = new Map();
    let at = data.readUInt32LE(end + 16);
    for (let n = data.readUInt16LE(end + 10); n > 0; n -= 1) {
        if (data.readUInt32LE(at) !== 0x02014b50) throw new Failure(DAMAGED);
        const nameLength = data.readUInt16LE(at + 28);
        entries.set(data.toString('utf8', at + 46, at + 46 + nameLength), {
            encrypted: (data.readUInt16LE(at + 8) & 1) === 1,
            method: data.readUInt16LE(at + 10),
            packed: data.readUInt32LE(at + 20),
            start: data.readUInt32LE(at + 42),
        });
        at +=
            46 +
            nameLength +
            data.readUInt16LE(at + 30) +
            data.readUInt16LE(at + 32);
    }
    return (name) => {
        const entry = entries.get(name);
        if (entry === undefined) return undefined;
        if (entry.encrypted || (entry.method !== 0 && entry.method !== 8))
            throw new Failure(DAMAGED);
        const { start, packed } = entry;
        const from =
            start +
            30 +
            data.readUInt16LE(start + 26) +
            data.readUInt16LE(start + 28);
        const raw = data.subarray(from, from + packed);
        if (raw.length !== packed) throw new Failure(DAMAGED);
        if (entry.method === 0) return decode(raw);
        try {
            return decode(inflateRawSync(raw, { maxOutputLength: MAX_PART }));
        } catch (e) {
            if (e.code === 'ERR_BUFFER_TOO_LARGE')
                throw new Failure(
                    'refused: the document is too large once unpacked',
                );
            throw new Failure(DAMAGED);
        }
    };
}

function decode(bytes) {
    const encoding =
        bytes[0] === 0xff && bytes[1] === 0xfe
            ? 'utf-16le'
            : bytes[0] === 0xfe && bytes[1] === 0xff
              ? 'utf-16be'
              : 'utf-8';
    return new TextDecoder(encoding).decode(bytes);
}

const ENTITIES = {
    __proto__: null,
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
};
const unescape = (text) =>
    text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, name) => {
        if (name[0] !== '#') return ENTITIES[name] ?? whole;
        const code = /^#x/i.test(name)
            ? Number.parseInt(name.slice(2), 16)
            : Number(name.slice(1));
        return code <= 0x10ffff ? String.fromCodePoint(code) : '';
    });

/** A tree of `{ name, attrs, children }`, with text as strings. */
function parseXml(text) {
    const root = { name: '', attrs: {}, children: [] };
    const stack = [root];
    let at = 0;
    const skipTo = (mark, from) => {
        const found = text.indexOf(mark, from);
        if (found === -1) throw new Failure(DAMAGED);
        return found;
    };
    while (at < text.length) {
        const open = text.indexOf('<', at);
        const top = stack.at(-1);
        const between = text.slice(at, open === -1 ? undefined : open);
        if (between !== '') top.children.push(unescape(between));
        if (open === -1) break;
        if (text.startsWith('<!--', open)) at = skipTo('-->', open + 4) + 3;
        else if (text.startsWith('<![CDATA[', open)) {
            const end = skipTo(']]>', open);
            top.children.push(text.slice(open + 9, end));
            at = end + 3;
        } else if (text.startsWith('<?', open)) at = skipTo('?>', open) + 2;
        else if (text.startsWith('<!', open)) throw new Failure(DAMAGED);
        else if (text[open + 1] === '/') {
            const end = skipTo('>', open);
            if (
                stack.length === 1 ||
                top.name !== text.slice(open + 2, end).trim()
            )
                throw new Failure(DAMAGED);
            stack.pop();
            at = end + 1;
        } else {
            let end = open + 1;
            let quote = '';
            for (; end < text.length; end += 1) {
                const char = text[end];
                if (quote !== '') {
                    if (char === quote) quote = '';
                } else if (char === '"' || char === "'") quote = char;
                else if (char === '>') break;
            }
            if (end === text.length) throw new Failure(DAMAGED);
            const empty = text[end - 1] === '/';
            const tag = text.slice(open + 1, empty ? end - 1 : end);
            const name = /^[^\s]+/.exec(tag)?.[0];
            if (name === undefined) throw new Failure(DAMAGED);
            const attrs = {};
            for (const [, key, double, single] of tag
                .slice(name.length)
                .matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))
                attrs[key] = unescape(double ?? single);
            const node = { name, attrs, children: [] };
            top.children.push(node);
            if (!empty) stack.push(node);
            if (stack.length > MAX_DEPTH)
                throw new Failure('refused: the document is nested too deeply');
            at = end + 1;
        }
    }
    if (stack.length !== 1) throw new Failure(DAMAGED);
    return root;
}

const isNode = (child) => typeof child !== 'string';
const child = (node, name) =>
    node?.children.find((c) => isNode(c) && c.name === name);
const all = (node, name) =>
    (node?.children ?? []).filter((c) => isNode(c) && c.name === name);
const val = (node) => node?.attrs['w:val'];
const isOn = (node) =>
    node !== undefined && !['0', 'false', 'off'].includes(val(node) ?? '1');

function roman(n) {
    let rest = n;
    let out = '';
    for (const [value, sign] of [
        [1000, 'm'],
        [900, 'cm'],
        [500, 'd'],
        [400, 'cd'],
        [100, 'c'],
        [90, 'xc'],
        [50, 'l'],
        [40, 'xl'],
        [10, 'x'],
        [9, 'ix'],
        [5, 'v'],
        [4, 'iv'],
        [1, 'i'],
    ])
        while (rest >= value) {
            out += sign;
            rest -= value;
        }
    return out;
}
// Word repeats the letter after z: aa, bb.
const letters = (n) =>
    n < 1
        ? ''
        : String.fromCharCode(97 + ((n - 1) % 26)).repeat(
              Math.min(Math.ceil(n / 26), 50),
          );
const FORMATS = {
    __proto__: null,
    decimalZero: (n) => String(n).padStart(2, '0'),
    lowerLetter: letters,
    upperLetter: (n) => letters(n).toUpperCase(),
    lowerRoman: (n) => roman(n % 10_000),
    upperRoman: (n) => roman(n % 10_000).toUpperCase(),
    none: () => '',
};

/** Paragraph and character styles, with what each inherits. */
function readStyles(tree) {
    const styles = new Map();
    let normal;
    for (const node of all(child(tree, 'w:styles'), 'w:style')) {
        const id = node.attrs['w:styleId'];
        styles.set(id, node);
        if (
            node.attrs['w:type'] === 'paragraph' &&
            ['1', 'true', 'on'].includes(node.attrs['w:default'])
        )
            normal = id;
    }
    const chain = (id) => {
        const seen = new Set();
        const out = [];
        for (
            let at = id;
            styles.has(at) && !seen.has(at);
            at = val(child(styles.get(at), 'w:basedOn'))
        ) {
            seen.add(at);
            out.push({ id: at, node: styles.get(at) });
        }
        return out;
    };
    return {
        normal,
        /** Whether the style hides its text; undefined when it doesn't say. */
        hidden(id) {
            for (const { node } of chain(id)) {
                const vanish = child(child(node, 'w:rPr'), 'w:vanish');
                if (vanish !== undefined) return isOn(vanish);
            }
            return undefined;
        },
        heading(id) {
            for (const { node } of chain(id)) {
                const name = val(child(node, 'w:name')) ?? '';
                const level = /^heading ([1-9])$/i.exec(name)?.[1];
                if (level !== undefined) return Number(level);
            }
            return 0;
        },
        numbering(id) {
            let level;
            for (const { id: at, node } of chain(id)) {
                const numPr = child(child(node, 'w:pPr'), 'w:numPr');
                level ??= val(child(numPr, 'w:ilvl'));
                const num = val(child(numPr, 'w:numId'));
                if (num !== undefined) return { num, level, style: at };
            }
            return undefined;
        },
    };
}

/** Works out the numbers Word shows, which the file holds only as list settings. */
function readNumbering(tree, styles) {
    const root = child(tree, 'w:numbering');
    const abstracts = new Map(
        all(root, 'w:abstractNum').map((n) => [n.attrs['w:abstractNumId'], n]),
    );
    const nums = new Map(
        all(root, 'w:num').map((n) => [n.attrs['w:numId'], n]),
    );
    const counters = new Map();
    const restarted = new Set();

    function abstractOf(num, seen = new Set()) {
        const id = val(child(nums.get(num), 'w:abstractNumId'));
        const node = abstracts.get(id);
        const link = val(child(node, 'w:numStyleLink'));
        if (link === undefined || seen.has(num)) return { id, node };
        const linked = styles.numbering(link)?.num;
        return linked === undefined
            ? { id, node }
            : abstractOf(linked, seen.add(num));
    }

    return (pPr, style) => {
        const own = child(pPr, 'w:numPr');
        const inherited = styles.numbering(style);
        const num = val(child(own, 'w:numId')) ?? inherited?.num;
        if (num === undefined || num === '0' || !nums.has(num)) return '';
        const { id, node } = abstractOf(num);
        if (node === undefined) return '';
        const overrides = new Map(
            all(nums.get(num), 'w:lvlOverride').map((n) => [
                Number(n.attrs['w:ilvl']),
                n,
            ]),
        );
        const levels = new Map(
            all(node, 'w:lvl').map((n) => [Number(n.attrs['w:ilvl']), n]),
        );
        for (const [i, n] of overrides) {
            const level = child(n, 'w:lvl');
            if (level !== undefined) levels.set(i, level);
        }
        const byStyle = [...levels].find(
            ([, n]) =>
                inherited !== undefined &&
                val(child(n, 'w:pStyle')) === inherited.style,
        )?.[0];
        const at = Number(
            val(child(own, 'w:ilvl')) ?? inherited?.level ?? byStyle ?? 0,
        );
        const level = levels.get(at);
        if (level === undefined) return '';

        let counts = counters.get(id);
        if (counts === undefined) counters.set(id, (counts = new Map()));
        const start = (i) => Number(val(child(levels.get(i), 'w:start')) ?? 1);
        if (!restarted.has(num)) {
            restarted.add(num);
            for (const [i, n] of overrides) {
                const from = val(child(n, 'w:startOverride'));
                if (from !== undefined) counts.set(i, Number(from) - 1);
            }
        }
        for (let i = 0; i < at; i += 1)
            if (!counts.has(i)) counts.set(i, start(i));
        counts.set(at, (counts.get(at) ?? start(at) - 1) + 1);
        for (const i of counts.keys())
            if (i > at && val(child(levels.get(i), 'w:lvlRestart')) !== '0')
                counts.delete(i);

        const format = (i) => val(child(levels.get(i), 'w:numFmt'));
        if (format(at) === 'bullet') return '-';
        const plain = isOn(child(level, 'w:isLgl'));
        return oneLine(
            (val(child(level, 'w:lvlText')) ?? '').replace(
                /%([1-9])/g,
                (_, digit) => {
                    const i = Number(digit) - 1;
                    const count = counts.get(i) ?? start(i);
                    return plain
                        ? String(count)
                        : (FORMATS[format(i)] ?? String)(count);
                },
            ),
        );
    };
}

const SKIPPED = new Set([
    'mc:Fallback',
    'w:instrText',
    'w:delInstrText',
    'w:pPr',
    'w:rPr',
    'w:sdtPr',
    'w:tblPr',
    'w:trPr',
    'w:tcPr',
]);
const MARKS = {
    __proto__: null,
    'w:ins': ['{+', '+}', 'insertions'],
    'w:moveTo': ['{+', '+}', 'insertions'],
    'w:del': ['{-', '-}', 'deletions'],
    'w:moveFrom': ['{-', '-}', 'deletions'],
};

function convert(part) {
    const rels = (name) => {
        const folder = posix.dirname(name);
        const text = part(
            posix.join(folder, '_rels', `${posix.basename(name)}.rels`),
        );
        if (text === undefined) return [];
        return all(child(parseXml(text), 'Relationships'), 'Relationship')
            .filter((r) => r.attrs.TargetMode !== 'External')
            .map(({ attrs }) => ({
                type: posix.basename(attrs.Type ?? ''),
                path: attrs.Target?.startsWith('/')
                    ? attrs.Target.slice(1)
                    : posix.join(folder, attrs.Target ?? ''),
            }));
    };
    const main = rels('').find((r) => r.type === 'officeDocument')?.path;
    const source = main === undefined ? undefined : part(main);
    if (source === undefined) throw new Failure(DAMAGED);
    const body = child(child(parseXml(source), 'w:document'), 'w:body');
    if (body === undefined) throw new Failure(DAMAGED);

    const linked = rels(main);
    const trees = (type) =>
        linked
            .filter((r) => r.type === type)
            .map((r) => part(r.path))
            .filter((text) => text !== undefined)
            .map(parseXml);
    const styles = readStyles(trees('styles')[0]);
    const numberOf = readNumbering(trees('numbering')[0], styles);

    const count = {
        paragraphs: 0,
        tables: 0,
        insertions: 0,
        deletions: 0,
        comments: 0,
        notes: 0,
        hidden: 0,
        images: 0,
        unread: 0,
    };
    const authors = new Set();
    const comments = new Map();
    for (const tree of trees('comments'))
        for (const node of all(child(tree, 'w:comments'), 'w:comment'))
            comments.set(node.attrs['w:id'], {
                label: `C${comments.size + 1}`,
                node,
            });

    const mark = (name, node) => {
        count[MARKS[name][2]] += 1;
        const author = oneLine(node.attrs['w:author'] ?? '');
        if (author !== '') authors.add(author);
    };

    /** The text of runs in a paragraph; text boxes in it are added to `boxes`. */
    function inline(node, style, boxes) {
        let out = '';
        for (const c of node.children) {
            if (!isNode(c) || SKIPPED.has(c.name)) continue;
            if (c.name in MARKS) {
                const text = inline(c, style, boxes);
                if (text === '') continue;
                mark(c.name, c);
                out += `${MARKS[c.name][0]}${text}${MARKS[c.name][1]}`;
            } else if (c.name === 'w:r') {
                const text = inline(c, style, boxes);
                const rPr = child(c, 'w:rPr');
                const vanish = child(rPr, 'w:vanish');
                const hidden =
                    vanish === undefined
                        ? (styles.hidden(val(child(rPr, 'w:rStyle'))) ??
                          styles.hidden(style))
                        : isOn(vanish);
                if (hidden && text.trim() !== '') {
                    count.hidden += 1;
                    out += `{hidden: ${text}}`;
                } else out += text;
            } else if (
                c.name === 'w:t' ||
                c.name === 'w:delText' ||
                c.name === 'm:t'
            )
                out += c.children.filter((t) => !isNode(t)).join('');
            else if (['w:tab', 'w:br', 'w:cr', 'w:ptab'].includes(c.name))
                out += ' ';
            else if (c.name === 'w:noBreakHyphen') out += '-';
            else if (c.name === 'w:sym') out += '[symbol]';
            else if (
                c.name === 'w:footnoteReference' ||
                c.name === 'w:endnoteReference'
            )
                out += `[${c.name === 'w:footnoteReference' ? 'F' : 'E'}${c.attrs['w:id']}]`;
            else if (c.name === 'w:commentReference') {
                const label = comments.get(c.attrs['w:id'])?.label;
                if (label !== undefined) out += `[${label}]`;
            } else if (c.name === 'w:txbxContent') boxes.push(c);
            else if (['pic:pic', 'v:imagedata', 'w:object'].includes(c.name)) {
                count.images += 1;
                out += '[image]';
            } else out += inline(c, style, boxes);
        }
        return out;
    }

    /** One paragraph's text with its number, and any text boxes in it. */
    function paragraph(node) {
        const pPr = child(node, 'w:pPr');
        const style = val(child(pPr, 'w:pStyle')) ?? styles.normal;
        const number = numberOf(pPr, style);
        const boxes = [];
        let text = oneLine(inline(node, style, boxes));
        const rPr = child(pPr, 'w:rPr');
        for (const name of ['w:ins', 'w:del']) {
            const change = child(rPr, name);
            if (change === undefined || (text === '' && number === ''))
                continue;
            mark(name, change);
            text += `${MARKS[name][0]}¶${MARKS[name][1]}`;
        }
        return {
            text: [number, text].filter((t) => t !== '').join(' '),
            heading: styles.heading(style),
            boxes,
        };
    }

    const label = () => {
        count.paragraphs += 1;
        return `[P${count.paragraphs}]`;
    };

    function cell(node) {
        const out = [];
        const walk = (at) => {
            for (const c of at.children) {
                if (!isNode(c) || SKIPPED.has(c.name)) continue;
                if (c.name === 'w:p') {
                    const p = paragraph(c);
                    if (p.text !== '') out.push(p.text);
                    p.boxes.forEach(walk);
                } else if (c.name === 'w:altChunk') out.push(unread());
                else walk(c);
            }
        };
        walk(node);
        return out.join(' / ').replaceAll('|', '\\|');
    }

    const unread = () => {
        count.unread += 1;
        return '[embedded document, not read]';
    };

    function blocks(node) {
        const out = [];
        for (const c of node.children) {
            if (!isNode(c) || SKIPPED.has(c.name)) continue;
            if (c.name === 'w:p') {
                const p = paragraph(c);
                if (p.text !== '')
                    out.push(
                        `${label()} ${p.heading > 0 ? `(heading ${p.heading}) ` : ''}${p.text}`,
                    );
                for (const box of p.boxes) out.push(...blocks(box));
            } else if (c.name === 'w:tbl') {
                count.tables += 1;
                out.push(`Table ${count.tables}:`, ...rows(c));
            } else if (c.name === 'w:altChunk') out.push(unread());
            else out.push(...blocks(c));
        }
        return out;
    }

    function rows(node) {
        const out = [];
        for (const c of node.children) {
            if (!isNode(c) || SKIPPED.has(c.name)) continue;
            if (c.name !== 'w:tr') {
                out.push(...rows(c));
                continue;
            }
            const cells = [];
            const walk = (at) => {
                for (const inner of at.children) {
                    if (!isNode(inner) || SKIPPED.has(inner.name)) continue;
                    if (inner.name === 'w:tc') cells.push(cell(inner));
                    else walk(inner);
                }
            };
            walk(c);
            let row = `${label()} | ${cells.join(' | ')} |`;
            for (const name of ['w:ins', 'w:del']) {
                const change = child(child(c, 'w:trPr'), name);
                if (change === undefined) continue;
                mark(name, change);
                row += ` ${MARKS[name][0]}row${MARKS[name][1]}`;
            }
            out.push(row);
        }
        return out;
    }

    const sections = [['Text', blocks(body)]];
    const notes = [];
    for (const [type, root, name, sign] of [
        ['footnotes', 'w:footnotes', 'w:footnote', 'F'],
        ['endnotes', 'w:endnotes', 'w:endnote', 'E'],
    ])
        for (const tree of trees(type))
            for (const node of all(child(tree, root), name)) {
                if (/separator|notice/i.test(node.attrs['w:type'] ?? ''))
                    continue;
                const text = cell(node);
                if (text === '') continue;
                count.notes += 1;
                notes.push(`[${sign}${node.attrs['w:id']}] ${text}`);
            }
    sections.push(['Notes', notes]);

    const edges = new Set();
    for (const type of ['header', 'footer'])
        for (const tree of trees(type)) {
            const text = cell(tree);
            if (text !== '') edges.add(`${type}: ${text}`);
        }
    sections.push(['Headers and footers', [...edges]]);

    const said = [];
    for (const { label: id, node } of comments.values()) {
        const author = oneLine(node.attrs['w:author'] ?? '') || 'unknown';
        const date = oneLine(node.attrs['w:date'] ?? '').slice(0, 10);
        count.comments += 1;
        said.push(
            `[${id}] ${author}${date === '' ? '' : `, ${date}`}: ${cell(node)}`,
        );
    }
    sections.push(['Comments', said]);
    return { count, authors: [...authors], sections };
}

function inside(folder, path) {
    const rel = relative(folder, path);
    return (
        rel !== '' &&
        rel !== '..' &&
        !rel.startsWith(`..${sep}`) &&
        !isAbsolute(rel)
    );
}

function readSource(given) {
    const type = extname(given).toLowerCase();
    if (type === '.doc' || type === '.rtf' || type === '.odt')
        throw new Failure(
            `refused: ${type} isn't supported; save the document as .docx and give that file`,
        );
    if (!['.docx', '.docm', '.dotx'].includes(type))
        throw new Failure('refused: give a .docx file');
    const name = oneLine(given);
    // Checked before opening, since opening a named pipe waits until the other end opens it.
    if (!existsSync(given)) throw new Failure(`refused: ${name} wasn't found`);
    if (!statSync(given).isFile())
        throw new Failure(`refused: ${name} isn't a file`);
    let fd;
    try {
        fd = openSync(given, 'r');
    } catch {
        throw new Failure(`refused: ${name} couldn't be read`);
    }
    try {
        if (fstatSync(fd).size > MAX_FILE)
            throw new Failure('refused: the file is over 50 MB');
        const data = readFileSync(fd);
        // Word wraps password-protected documents in its older file format.
        if (data.length >= 4 && data.readUInt32BE(0) === 0xd0cf11e0)
            throw new Failure(
                'refused: the document is password-protected or in the old .doc format; save an unprotected .docx copy and give that',
            );
        return data;
    } finally {
        closeSync(fd);
    }
}

function target(given) {
    const here = realpathSync(process.cwd());
    const path = resolve(here, given);
    const folder = resolve(here, FOLDER);
    let existing = dirname(path);
    while (!existsSync(existing)) existing = dirname(existing);
    const real = resolve(realpathSync(existing), relative(existing, path));
    if (
        extname(path) !== '.md' ||
        !inside(folder, path) ||
        !inside(folder, real)
    )
        throw new Failure(`refused: write to a .md file inside ${FOLDER}/`);
    if (existsSync(path))
        throw new Failure(`refused: ${oneLine(given)} already exists`);
    return path;
}

function main(args) {
    if (args.length !== 2 || args.includes('')) throw new Usage();
    const [from, to] = args;
    const path = target(to);
    let result;
    try {
        result = convert(openZip(readSource(from)));
    } catch (e) {
        // Offsets in a damaged archive can point outside the file.
        if (e instanceof RangeError) throw new Failure(DAMAGED);
        throw e;
    }
    const { count, authors, sections } = result;
    const summary = Object.entries(count)
        .map(([name, n]) => `${name} ${n}`)
        .join(', ');
    const text = [
        '# Text of a Word document',
        '',
        `Source: ${oneLine(resolve(from))}`,
        `Found: ${summary}`,
        `Tracked changes by: ${authors.join(', ') || 'none'}`,
        'Marks: {+inserted+}, {-deleted-}, {hidden: text Word does not show}, ¶ a paragraph break, [C1] a comment, [F1] a footnote, [E1] an endnote. [P1] labels are for reference and are not in the document. Clause numbers count deleted paragraphs too.',
        ...sections
            .filter(([, lines]) => lines.length > 0)
            .flatMap(([title, lines]) => [
                '',
                `## ${title}`,
                '',
                lines.join('\n\n'),
            ]),
        '',
    ].join('\n');
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text, { flag: 'wx' });
    return `wrote ${oneLine(to)}: ${summary}`;
}

try {
    process.stdout.write(`${main(process.argv.slice(2))}\n`);
} catch (e) {
    if (e instanceof Usage) {
        process.stderr.write(USAGE);
        process.exit(2);
    }
    if (!(e instanceof Failure)) throw e;
    process.stderr.write(`${e.message}\n`);
    process.exit(1);
}
