import { Buffer } from 'node:buffer';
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
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

const MAX_FILE = 50 * 1024 * 1024;
const MAX_TEXT = 5 * 1024 * 1024;
const DEFAULT_MAX_PART = 64 * 1024 * 1024;
// Tests lower the size limit.
const override = Number(process.env.SHIELD_DOCS_MAX_PART);
const MAX_PART =
    Number.isFinite(override) && override > 0 ? override : DEFAULT_MAX_PART;
const MAX_DEPTH = 500;
const FOLDER = 'legal';

const USAGE = `Usage: node .agents/scripts/shield-docs.mjs <command>
  read <file.docx> ${FOLDER}/<path>.md
    Writes a Word document's text, with clause numbers, tracked changes, comments, notes and hidden text marked.
  create ${FOLDER}/<path>.md ${FOLDER}/<path>.docx
    Builds a Word document from a draft, with real clause numbering.
  redline <file.docx> ${FOLDER}/<path>.json ${FOLDER}/<path>.docx [--author "<name>"]
    Writes a new copy of a Word document with the edits as tracked changes and comments.
Each writes one new file in ${FOLDER}/. The files given are never changed.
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
            flags: data.readUInt16LE(at + 8),
            time: data.readUInt32LE(at + 12),
            crc: data.readUInt32LE(at + 16),
            packed: data.readUInt32LE(at + 20),
            size: data.readUInt32LE(at + 24),
            start: data.readUInt32LE(at + 42),
        });
        at +=
            46 +
            nameLength +
            data.readUInt16LE(at + 30) +
            data.readUInt16LE(at + 32);
    }
    /** A part's bytes as the archive holds them. */
    const raw = (name) => {
        const entry = entries.get(name);
        if (entry.encrypted || (entry.method !== 0 && entry.method !== 8))
            throw new Failure(DAMAGED);
        const { start, packed } = entry;
        const from =
            start +
            30 +
            data.readUInt16LE(start + 26) +
            data.readUInt16LE(start + 28);
        const bytes = data.subarray(from, from + packed);
        if (bytes.length !== packed) throw new Failure(DAMAGED);
        return bytes;
    };
    const read = (name) => {
        if (!entries.has(name)) return undefined;
        const bytes = raw(name);
        if (entries.get(name).method === 0) return decode(bytes);
        try {
            return decode(inflateRawSync(bytes, { maxOutputLength: MAX_PART }));
        } catch (e) {
            if (e.code === 'ERR_BUFFER_TOO_LARGE')
                throw new Failure(
                    'refused: the document is too large once unpacked',
                );
            throw new Failure(DAMAGED);
        }
    };
    return { entries, raw, read };
}

/** An archive of the given parts: new ones as `text`, others as they were packed. */
function writeZip(parts) {
    const locals = [];
    const central = [];
    let offset = 0;
    for (const part of parts) {
        const name = Buffer.from(part.name);
        let { bytes, method, crc, size, time, flags } = part;
        if (part.text !== undefined) {
            const data = Buffer.from(part.text);
            bytes = deflateRawSync(data);
            method = 8;
            crc = crc32(data);
            size = data.length;
            // 1 January 1980, the earliest date an archive can hold.
            time = 0x00210000;
            flags = 0x800;
        }
        const shared = Buffer.alloc(26);
        shared.writeUInt16LE(20, 0);
        shared.writeUInt16LE(flags & 0x800, 2);
        shared.writeUInt16LE(method, 4);
        shared.writeUInt32LE(time, 6);
        shared.writeUInt32LE(crc, 10);
        shared.writeUInt32LE(bytes.length, 14);
        shared.writeUInt32LE(size, 18);
        shared.writeUInt16LE(name.length, 22);
        locals.push(Buffer.from('PK\x03\x04'), shared, name, bytes);
        const rest = Buffer.alloc(14);
        rest.writeUInt32LE(offset, 10);
        central.push(Buffer.from('PK\x01\x02\x14\0'), shared, rest, name);
        offset += 30 + name.length + bytes.length;
    }
    const directory = Buffer.concat(central);
    const end = Buffer.alloc(22);
    end.write('PK\x05\x06');
    end.writeUInt16LE(parts.length, 8);
    end.writeUInt16LE(parts.length, 10);
    end.writeUInt32LE(directory.length, 12);
    end.writeUInt32LE(offset, 16);
    return Buffer.concat([...locals, directory, end]);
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

const escape = (text) =>
    text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

/**
 * A tree of `{ name, attrs, children }`, with text as strings. Each node also says where it is in
 * the source: `start` and `end` around it, `inner` and `innerEnd` around its content.
 */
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
            top.innerEnd = open;
            top.end = end + 1;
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
            const node = {
                name,
                attrs,
                children: [],
                parent: top,
                empty,
                start: open,
                inner: end + 1,
                innerEnd: end + 1,
                end: end + 1,
            };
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

const relsPath = (name) =>
    posix.join(posix.dirname(name), '_rels', `${posix.basename(name)}.rels`);

function convert(part) {
    const rels = (name) => {
        const folder = posix.dirname(name);
        const text = part(relsPath(name));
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

    /** What each `[P1]` label stands for. */
    const targets = new Map();
    const styleOf = (node) =>
        val(child(child(node, 'w:pPr'), 'w:pStyle')) ?? styles.normal;
    const isHidden = (run, style) => {
        const rPr = child(run, 'w:rPr');
        const vanish = child(rPr, 'w:vanish');
        return vanish === undefined
            ? (styles.hidden(val(child(rPr, 'w:rStyle'))) ??
                  styles.hidden(style) ??
                  false)
            : isOn(vanish);
    };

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
                if (isHidden(c, style) && text.trim() !== '') {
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
        const style = styleOf(node);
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
            number,
            heading: styles.heading(style),
            boxes,
        };
    }

    const label = (target) => {
        count.paragraphs += 1;
        targets.set(`P${count.paragraphs}`, target);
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

    function blocks(node, boxed = false) {
        const out = [];
        for (const c of node.children) {
            if (!isNode(c) || SKIPPED.has(c.name)) continue;
            if (c.name === 'w:p') {
                const p = paragraph(c);
                if (p.text !== '')
                    out.push(
                        `${label({ node: c, number: p.number, boxed })} ${p.heading > 0 ? `(heading ${p.heading}) ` : ''}${p.text}`,
                    );
                for (const box of p.boxes) out.push(...blocks(box, true));
            } else if (c.name === 'w:tbl') {
                count.tables += 1;
                out.push(`Table ${count.tables}:`, ...rows(c, boxed));
            } else if (c.name === 'w:altChunk') out.push(unread());
            else out.push(...blocks(c, boxed));
        }
        return out;
    }

    function rows(node, boxed) {
        const out = [];
        for (const c of node.children) {
            if (!isNode(c) || SKIPPED.has(c.name)) continue;
            if (c.name !== 'w:tr') {
                out.push(...rows(c, boxed));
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
            let row = `${label({ node: c, row: true, boxed })} | ${cells.join(' | ')} |`;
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
    return {
        count,
        authors: [...authors],
        sections,
        main,
        source,
        body,
        targets,
        styleOf,
        isHidden,
        commentsPath: linked.find((r) => r.type === 'comments')?.path,
    };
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

// Stands in for whatever an edit can't reach, so no text to find can match across it.
const BARRIER = '￼';
const LIVE = new Set(['w:ins', 'w:moveTo']);
const DEAD = new Set(['w:del', 'w:moveFrom']);
const HOLDERS = new Set([
    'w:hyperlink',
    'w:smartTag',
    'w:customXml',
    'w:sdt',
    'w:sdtContent',
    'w:fldSimple',
    'w:dir',
    'w:bdo',
    ...LIVE,
    ...DEAD,
]);
const SPACES = new Set(['w:tab', 'w:br', 'w:cr', 'w:ptab']);
const NO_TEXT = new Set([
    'w:rPr',
    'w:fldChar',
    'w:instrText',
    'w:delText',
    'w:delInstrText',
    'w:commentReference',
    'w:annotationRef',
    'w:lastRenderedPageBreak',
    'w:softHyphen',
]);

function find(node, test) {
    for (const c of node.children) {
        if (!isNode(c)) continue;
        const found = test(c) ? c : find(c, test);
        if (found !== undefined) return found;
    }
    return undefined;
}

/** The runs inside fields, and the paragraphs a field crosses the edge of. */
function readFields(body) {
    const runs = new Set();
    const crossed = new Set();
    let depth = 0;
    const walk = (node, simple) => {
        for (const c of node.children) {
            if (!isNode(c) || c.name === 'mc:Fallback') continue;
            const before = depth;
            if (c.name === 'w:fldChar') {
                const type = c.attrs['w:fldCharType'];
                if (type === 'begin') depth += 1;
                else if (type === 'end') depth = Math.max(0, depth - 1);
            }
            walk(c, simple || c.name === 'w:fldSimple');
            if (
                c.name === 'w:r' &&
                (simple ||
                    before > 0 ||
                    depth > 0 ||
                    child(c, 'w:fldChar') !== undefined)
            )
                runs.add(c);
            if (c.name === 'w:p' && (before > 0 || depth > 0)) crossed.add(c);
        }
    };
    walk(body, false);
    return { runs, crossed };
}

/**
 * A paragraph's current text as `read` shows it, with the source character behind each of its
 * characters. `whole` also has the deleted and hidden text.
 */
function readUnits(p, style, isHidden) {
    const units = [];
    const runs = [];
    let whole = '';
    const walk = (node, dead) => {
        for (const c of node.children) {
            if (!isNode(c)) continue;
            if (c.name === 'w:r') {
                const hidden = isHidden(c, style);
                const run = { node: c, hidden, units: [], text: false };
                if (!dead) runs.push(run);
                const add = (ch, at, from = 0, to = 0) => {
                    whole += ch;
                    if (dead) return;
                    if (hidden) {
                        if (ch.trim() !== '') run.text = true;
                        if (units.at(-1)?.ch !== BARRIER)
                            units.push({ ch: BARRIER });
                        return;
                    }
                    run.units.push(units.length);
                    units.push({ ch, run, at, from, to });
                };
                for (const at of c.children) {
                    if (!isNode(at)) continue;
                    if (at.name === 'w:t') {
                        const text = at.children.filter((t) => !isNode(t));
                        let from = 0;
                        for (const ch of text.join('')) {
                            const to = from + ch.length;
                            add(/\s/.test(ch) ? ' ' : clean(ch), at, from, to);
                            from = to;
                        }
                    } else if (at.name === 'w:delText')
                        whole += at.children.filter((t) => !isNode(t)).join('');
                    else if (SPACES.has(at.name)) add(' ', at);
                    else if (at.name === 'w:noBreakHyphen') add('-', at);
                    else if (!NO_TEXT.has(at.name)) add(BARRIER, at);
                }
            } else if (HOLDERS.has(c.name)) walk(c, dead || DEAD.has(c.name));
            else if (c.name.startsWith('m:')) {
                whole += BARRIER;
                units.push({ ch: BARRIER });
            }
        }
    };
    walk(p, false);

    let text = '';
    const starts = [];
    const ends = [];
    units.forEach(({ ch }, i) => {
        if (ch === '') return;
        if (ch === ' ' && text.endsWith(' ')) {
            ends[ends.length - 1] = i;
            return;
        }
        text += ch;
        for (let n = 0; n < ch.length; n += 1) {
            starts.push(i);
            ends.push(i);
        }
    });
    return { units, runs, text, starts, ends, whole: clean(whole) };
}

const words = (text) =>
    text.match(
        /[£$€]?[\p{L}\p{N}\p{M}]+(?:[.,'’-][\p{L}\p{N}\p{M}]+)*|\s|[^]/gu,
    ) ?? [];

/** The word-level changes from one text to another: `{ from, to, text }`, by position in `a`. */
function changes(a, b) {
    const x = words(a);
    const y = words(b);
    let head = 0;
    while (head < x.length && head < y.length && x[head] === y[head]) head += 1;
    let tail = 0;
    while (
        tail < x.length - head &&
        tail < y.length - head &&
        x[x.length - 1 - tail] === y[y.length - 1 - tail]
    )
        tail += 1;
    const rows = x.length - head - tail;
    const columns = y.length - head - tail;
    const kept = [];
    if (rows * columns <= 4_000_000) {
        const width = columns + 1;
        const best = new Uint32Array((rows + 1) * width);
        for (let i = rows - 1; i >= 0; i -= 1)
            for (let j = columns - 1; j >= 0; j -= 1)
                best[i * width + j] =
                    x[head + i] === y[head + j]
                        ? best[(i + 1) * width + j + 1] + 1
                        : Math.max(
                              best[(i + 1) * width + j],
                              best[i * width + j + 1],
                          );
        for (let i = 0, j = 0; i < rows && j < columns;) {
            if (x[head + i] === y[head + j]) {
                kept.push([head + i, head + j]);
                i += 1;
                j += 1;
            } else if (best[(i + 1) * width + j] >= best[i * width + j + 1])
                i += 1;
            else j += 1;
        }
    }
    kept.push([x.length - tail, y.length - tail]);

    const out = [];
    let i = head;
    let j = head;
    for (const [nextI, nextJ] of kept) {
        if (nextI > i || nextJ > j) {
            const last = out.at(-1);
            const between =
                last === undefined ? '' : x.slice(last.to, i).join('');
            // Two changed words with only a space between read better as one change.
            if (last !== undefined && between.trim() === '') {
                last.text += between + y.slice(j, nextJ).join('');
                last.to = nextI;
            } else
                out.push({
                    from: i,
                    to: nextI,
                    text: y.slice(j, nextJ).join(''),
                });
        }
        i = nextI + 1;
        j = nextJ + 1;
    }
    const offsets = [0];
    for (const word of x) offsets.push(offsets.at(-1) + word.length);
    return out.map((c) => ({
        from: offsets[c.from],
        to: offsets[c.to],
        text: c.text,
    }));
}

class BadEdit extends Error {}

const EDIT_KEYS = new Set([
    'paragraph',
    'find',
    'replace',
    'insertAfter',
    'delete',
    'comment',
]);

function checkEdit(edit) {
    if (typeof edit !== 'object' || edit === null || Array.isArray(edit))
        throw new BadEdit('is not an object');
    for (const key of Object.keys(edit))
        if (!EDIT_KEYS.has(key))
            throw new BadEdit(`has an unknown key, ${oneLine(key)}`);
    if (typeof edit.paragraph !== 'string' || !/^P\d+$/.test(edit.paragraph))
        throw new BadEdit('needs a paragraph such as P12');
    for (const key of ['find', 'replace', 'insertAfter', 'comment']) {
        const value = edit[key];
        if (value === undefined) continue;
        if (typeof value !== 'string')
            throw new BadEdit(`has a ${key} that is not text`);
        if (key !== 'replace' && value.trim() === '')
            throw new BadEdit(`has an empty ${key}`);
        if (key !== 'comment' && /[\n\r]/.test(value))
            throw new BadEdit(
                `has a line break in ${key}; use one insertAfter for each paragraph`,
            );
        if (value.includes(BARRIER) || !value.isWellFormed())
            throw new BadEdit(`has a character in ${key} Word can't hold`);
    }
    if (edit.delete !== undefined && edit.delete !== true)
        throw new BadEdit('has a delete that is not true');
    if (edit.replace !== undefined && edit.find === undefined)
        throw new BadEdit('has a replace with no find');
    const actions = [edit.find, edit.insertAfter, edit.delete].filter(
        (v) => v !== undefined,
    ).length;
    if (actions > 1)
        throw new BadEdit(
            'does more than one thing; give find, insertAfter or delete alone',
        );
    if (actions === 0 && edit.comment === undefined)
        throw new BadEdit('changes nothing');
    if (
        edit.find !== undefined &&
        edit.replace === undefined &&
        edit.comment === undefined
    )
        throw new BadEdit('has a find with no replace or comment');
}

const attrIds = (text) =>
    [...text.matchAll(/\bw:id\s*=\s*["'](\d+)["']/g)].map((m) => Number(m[1]));

function idsAfter(text) {
    const used = new Set(attrIds(text));
    let next = 0;
    return () => {
        do next += 1;
        while (used.has(next));
        return next;
    };
}

/** Adds XML at the end of a part's root element. */
function addToRoot(text, xml) {
    const root = parseXml(text).children.find(isNode);
    if (root === undefined) throw new Failure(DAMAGED);
    return root.empty
        ? `${text.slice(0, root.start)}${text.slice(root.start, root.end).replace(/\s*\/>$/, '>')}${xml}</${root.name}>${text.slice(root.end)}`
        : `${text.slice(0, root.innerEnd)}${xml}${text.slice(root.innerEnd)}`;
}

const TEXT = (text) => `<w:t xml:space="preserve">${escape(text)}</w:t>`;

function redline(zip, edits, author) {
    if ([...zip.entries.keys()].some((n) => n.startsWith('_xmlsignatures/')))
        throw new Failure(
            'refused: the document is digitally signed; ask for an unsigned copy to change',
        );
    const doc = convert(zip.read);
    const { source, targets, main } = doc;
    for (const name of [main, doc.commentsPath, relsPath(main)]) {
        if (name === undefined || !zip.entries.has(name)) continue;
        if (/^\s*<\?xml[^>]*encoding=["'](?!utf-8["'])/i.test(zip.read(name)))
            throw new Failure(
                'refused: the document uses an unusual text encoding; save it again in Word and give that copy',
            );
    }

    const fields = readFields(doc.body);
    const newId = idsAfter(source);
    const oldComments =
        doc.commentsPath === undefined ? undefined : zip.read(doc.commentsPath);
    const newCommentId = idsAfter(source + (oldComments ?? ''));
    const date = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const by = `w:author="${escape(author)}" w:date="${date}"`;
    const change = (name, xml) =>
        `<w:${name} w:id="${newId()}" ${by}>${xml}</w:${name}>`;
    const mark = (name) => `<w:${name} w:id="${newId()}" ${by}/>`;
    const count = { replacements: 0, insertions: 0, deletions: 0, comments: 0 };

    const comments = [];
    function comment(text) {
        const id = newCommentId();
        const paragraphs = text
            .split(/\r\n?|\n/)
            .map(oneLine)
            .filter((line) => line !== '')
            .map((line) => `<w:p><w:r>${TEXT(line)}</w:r></w:p>`);
        const initials = author
            .split(/\s+/)
            .map((word) => [...word][0] ?? '')
            .join('')
            .toUpperCase();
        comments.push(
            `<w:comment w:id="${id}" ${by} w:initials="${escape(initials)}">${paragraphs.join('')}</w:comment>`,
        );
        count.comments += 1;
        return {
            open: `<w:commentRangeStart w:id="${id}"/>`,
            close: `<w:commentRangeEnd w:id="${id}"/><w:r><w:commentReference w:id="${id}"/></w:r>`,
        };
    }

    const plans = new Map();
    function planOf(p) {
        let plan = plans.get(p);
        if (plan === undefined) {
            plan = {
                p,
                ...readUnits(p, doc.styleOf(p), doc.isHidden),
                taken: [],
                deleted: new Set(),

                opens: new Map(),
                before: new Map(),
                after: new Map(),
                closes: new Map(),
                added: [],
            };
            plans.set(p, plan);
        }
        return plan;
    }
    const put = (map, at, xml) => map.set(at, [...(map.get(at) ?? []), xml]);

    function paragraphsOf(target) {
        if (!target.row) return [target.node];
        const out = [];
        const walk = (node) => {
            for (const c of node.children) {
                if (!isNode(c) || SKIPPED.has(c.name)) continue;
                if (c.name === 'w:p') out.push(c);
                else walk(c);
            }
        };
        walk(target.node);
        return out;
    }

    function locate(target, find) {
        const wanted = clean(target.row ? find.replaceAll('\\|', '|') : find);
        const all = paragraphsOf(target).map(planOf);
        const found = [];
        for (const plan of all)
            for (
                let at = plan.text.indexOf(wanted);
                at !== -1;
                at = plan.text.indexOf(wanted, at + 1)
            )
                found.push({ plan, at, end: at + wanted.length });
        if (found.length === 1) return found[0];
        if (found.length > 1)
            throw new BadEdit(
                `finds its text ${found.length} times; give more of the words around it`,
            );
        if (all.some((plan) => plan.whole.includes(wanted)))
            throw new BadEdit(
                "finds its text only where it is hidden, already deleted or holds something that can't be changed",
            );
        if (
            all
                .map((plan) => plan.text.trim())
                .join(' ')
                .includes(wanted.replace(/ (\/|\|) /g, ' '))
        )
            throw new BadEdit('finds its text across two paragraphs or cells');
        throw new BadEdit(
            "doesn't find its text; leave out the clause number and the marks read adds",
        );
    }

    const isLocked = (unit) =>
        unit.run === undefined || fields.runs.has(unit.run.node);
    const FIELD =
        "changes text Word works out itself, such as a cross-reference; change what's around it";

    function claim(plan, from, to, number) {
        const other = plan.taken.find((t) => t.from <= to && from <= t.to);
        if (other !== undefined)
            throw new BadEdit(`overlaps edit ${other.number}`);
        plan.taken.push({ from, to, number });
    }

    const rPrOf = (run) => {
        const rPr = child(run.node, 'w:rPr');
        return rPr === undefined ? '' : without(rPr, ['w:rPrChange']);
    };
    /** A node's source, less some of its children. */
    function without(node, names) {
        let out = '';
        let at = node.start;
        for (const c of node.children) {
            if (!isNode(c) || !names.includes(c.name)) continue;
            out += source.slice(at, c.start);
            at = c.end;
        }
        return out + source.slice(at, node.end);
    }
    const inserted = (run, text) =>
        change('ins', `<w:r>${rPrOf(run)}${TEXT(text)}</w:r>`);

    function editText(target, edit, number) {
        const { plan, at, end } = locate(target, edit.find);
        const { units, starts, ends } = plan;
        const first = starts[at];
        const last = ends[end - 1];
        if (edit.replace !== undefined) {
            const hunks = changes(
                plan.text.slice(at, end),
                clean(edit.replace),
            );
            if (hunks.length === 0)
                throw new BadEdit('has a replace that is the same as its find');
            claim(plan, first, last, number);
            for (const { from, to, text } of hunks) {
                if (from === to) {
                    const i = at + from;
                    const sides = [
                        ...(from > 0 ? [['after', ends[i - 1]]] : []),
                        ...(i < end ? [['before', starts[i]]] : []),
                    ];
                    const side = sides.find(([, u]) => !isLocked(units[u]));
                    if (side === undefined) throw new BadEdit(FIELD);
                    put(
                        plan[side[0]],
                        side[1],
                        inserted(units[side[1]].run, text),
                    );
                } else {
                    const [a, b] = [starts[at + from], ends[at + to - 1]];
                    for (let u = a; u <= b; u += 1) {
                        if (isLocked(units[u])) throw new BadEdit(FIELD);
                        plan.deleted.add(u);
                    }
                    if (text !== '')
                        put(plan.after, b, inserted(units[a].run, text));
                }
            }
            count.replacements += 1;
        }
        if (edit.comment !== undefined) {
            const { open, close } = comment(edit.comment);
            put(plan.opens, first, open);
            put(plan.closes, last, close);
        }
    }

    /** The next paragraph or table beside this one, if any. */
    function nextBlock(p) {
        const siblings = p.parent.children;
        return siblings
            .slice(siblings.indexOf(p) + 1)
            .find(
                (c) => isNode(c) && ['w:p', 'w:tbl', 'w:sdt'].includes(c.name),
            )?.name;
    }
    const breakChange = (p, name) =>
        child(child(child(p, 'w:pPr'), 'w:rPr'), name);

    function deleteParagraph(target, number) {
        if (target.row)
            throw new BadEdit(
                "deletes a table row, which isn't supported; delete its text instead",
            );
        const plan = planOf(target.node);
        const { p } = plan;
        if (child(child(p, 'w:pPr'), 'w:sectPr') !== undefined)
            throw new BadEdit('deletes a paragraph that holds a section break');
        if (find(p, (c) => c.name === 'w:txbxContent') !== undefined)
            throw new BadEdit('deletes a paragraph that holds a text box');
        if (find(p, (c) => c.name.startsWith('m:')) !== undefined)
            throw new BadEdit('deletes a paragraph that holds an equation');
        if (fields.crossed.has(p))
            throw new BadEdit(
                'deletes part of a field that spans paragraphs, such as a table of contents',
            );
        if (plan.runs.some((run) => run.text))
            throw new BadEdit('deletes a paragraph that holds hidden text');
        const live = plan.runs.filter((run) =>
            run.node.children.some(
                (c) =>
                    isNode(c) &&
                    c.name !== 'w:rPr' &&
                    c.name !== 'w:commentReference',
            ),
        );
        if (live.length === 0 && plan.runs.length === 0 && !target.number)
            throw new BadEdit('deletes a paragraph that is already deleted');
        claim(plan, 0, Infinity, number);
        for (const run of live) run.deleted = true;
        if (
            ['w:p', 'w:tbl'].includes(nextBlock(p)) &&
            breakChange(p, 'w:del') === undefined
        )
            plan.breakMark = 'del';
        plan.gone = true;
        count.deletions += 1;
    }

    function insertAfter(target, edit) {
        if (target.row)
            throw new BadEdit(
                "adds a paragraph after a table row, which isn't supported; name a paragraph outside the table",
            );
        const plan = planOf(target.node);
        if (breakChange(plan.p, 'w:del') !== undefined)
            throw new BadEdit('follows a paragraph that is already deleted');
        if (fields.crossed.has(plan.p))
            throw new BadEdit(
                'adds a paragraph inside a field that spans paragraphs, such as a table of contents',
            );
        const text = oneLine(edit.insertAfter);
        if (
            target.number &&
            /^(\d+\.\s|\d+(\.\d+)+\.?\s|\([a-z]{1,5}\)\s|- )/.test(text)
        )
            throw new BadEdit(
                'has a clause number in insertAfter; leave it out, since Word numbers the paragraph',
            );
        // The first words of a clause are often a bold heading, so its main formatting is used.
        const longest = plan.runs
            .filter((run) => run.units.length > 0)
            .reduce(
                (a, b) =>
                    a !== undefined && a.units.length >= b.units.length ? a : b,
                undefined,
            );
        const run = `<w:r>${longest === undefined ? '' : rPrOf(longest)}${TEXT(text)}</w:r>`;
        const note =
            edit.comment === undefined ? undefined : comment(edit.comment);
        plan.added.push(
            `${note?.open ?? ''}${change('ins', run)}${note?.close ?? ''}`,
        );
        count.insertions += 1;
    }

    const bad = [];
    edits.forEach((edit, i) => {
        const at = typeof edit?.paragraph === 'string' ? edit.paragraph : '-';
        try {
            checkEdit(edit);
            const target = targets.get(edit.paragraph);
            if (target === undefined)
                throw new BadEdit('names a paragraph the document lacks');
            if (target.boxed)
                throw new BadEdit(
                    "is in a text box, which Word keeps twice, so it can't be changed here",
                );
            if (edit.find !== undefined) editText(target, edit, i + 1);
            else if (edit.insertAfter !== undefined) insertAfter(target, edit);
            else {
                if (edit.delete) deleteParagraph(target, i + 1);
                if (edit.comment !== undefined) {
                    const all = paragraphsOf(target)
                        .map(planOf)
                        .filter((plan) => plan.runs.length > 0);
                    if (all.length === 0)
                        throw new BadEdit('comments where there is no text');
                    const { open, close } = comment(edit.comment);
                    (all[0].start ??= []).push(open);
                    (all.at(-1).end ??= []).push(close);
                }
            }
        } catch (e) {
            if (!(e instanceof BadEdit)) throw e;
            bad.push(
                `  edit ${i + 1} (${oneLine(at).slice(0, 20)}): ${e.message}`,
            );
        }
    });
    for (const plan of plans.values())
        if (plan.gone && plan.added.length > 0 && nextBlock(plan.p) !== 'w:p')
            bad.push(
                `  the last paragraph before a table or the end can't be both deleted and followed by a new one: use find and replace on "${plan.text.trim().slice(0, 40)}"`,
            );
    if (bad.length > 0)
        throw new Failure(
            `refused: nothing was written, because of ${bad.length} bad edit${bad.length === 1 ? '' : 's'}\n${bad.join('\n')}`,
        );

    const splices = [];
    const splice = (start, end, xml, order = 1) =>
        splices.push({ start, end, xml, order });

    /** A run in pieces, `inside` when they may stay in the change that holds the run. */
    function pieces(plan, run) {
        const { node } = run;
        const open = source.slice(node.start, node.inner);
        const rPrNode = child(node, 'w:rPr');
        const rPr =
            rPrNode === undefined
                ? ''
                : source.slice(rPrNode.start, rPrNode.end);
        const out = [];
        let content = '';
        let gone = run.deleted === true;
        const flush = () => {
            if (content === '') return;
            const xml = `${open}${rPr}${content}</w:r>`;
            out.push({ inside: true, xml: gone ? change('del', xml) : xml });
            content = '';
        };
        const turn = (to) => {
            if (to !== gone) flush();
            gone = to;
        };
        const events = (map, u, inside) => {
            for (const xml of map.get(u) ?? []) {
                flush();
                out.push({ inside, xml });
            }
        };
        for (const at of node.children) {
            if (!isNode(at) || at === rPrNode) continue;
            const mine = run.units.filter((u) => plan.units[u].at === at);
            const raw = source.slice(at.start, at.end);
            if (at.name !== 'w:t') {
                const u = mine[0];
                if (u !== undefined) {
                    events(plan.opens, u, true);
                    events(plan.before, u, false);
                    turn(run.deleted === true || plan.deleted.has(u));
                }
                content +=
                    gone && at.name === 'w:instrText'
                        ? raw.replaceAll('w:instrText', 'w:delInstrText')
                        : raw;
                if (u !== undefined) {
                    events(plan.after, u, false);
                    events(plan.closes, u, false);
                }
                continue;
            }
            const text = at.children.filter((t) => !isNode(t)).join('');
            let held = '';
            const store = () => {
                if (held === '') return;
                content += gone
                    ? TEXT(held).replaceAll('w:t', 'w:delText')
                    : TEXT(held);
                held = '';
            };
            for (const u of mine) {
                const { from, to } = plan.units[u];
                const cut =
                    plan.opens.has(u) ||
                    plan.before.has(u) ||
                    (run.deleted === true || plan.deleted.has(u)) !== gone;
                if (cut) store();
                events(plan.opens, u, true);
                events(plan.before, u, false);
                turn(run.deleted === true || plan.deleted.has(u));
                held += text.slice(from, to);
                if (plan.after.has(u) || plan.closes.has(u)) {
                    store();
                    events(plan.after, u, false);
                    events(plan.closes, u, false);
                }
            }
            store();
        }
        flush();
        return out;
    }

    /** Someone else's insertion, split where something of ours goes that isn't part of it. */
    function rebuild(plan, node, touched) {
        const all = node.children
            .filter(isNode)
            .flatMap((c) =>
                touched.has(c)
                    ? pieces(plan, touched.get(c))
                    : [{ inside: true, xml: source.slice(c.start, c.end) }],
            );
        let open = source.slice(node.start, node.inner);
        let out = '';
        let held = '';
        const close = () => {
            if (held === '') return;
            out += `${open}${held}</${node.name}>`;
            held = '';
            open = open.replace(
                /\bw:id\s*=\s*("[^"]*"|'[^']*')/,
                () => `w:id="${newId()}"`,
            );
        };
        for (const { inside: stays, xml } of all) {
            if (stays) held += xml;
            else {
                close();
                out += xml;
            }
        }
        close();
        return out;
    }

    function markBreak(p, xml) {
        const pPr = child(p, 'w:pPr');
        const rPr = child(pPr, 'w:rPr');
        const wrapped = `<w:rPr>${xml}</w:rPr>`;
        if (pPr === undefined)
            splice(p.inner, p.inner, `<w:pPr>${wrapped}</w:pPr>`, 0);
        else if (pPr.empty)
            splice(pPr.start, pPr.end, `<w:pPr>${wrapped}</w:pPr>`);
        else if (rPr === undefined) {
            const later = pPr.children.find(
                (c) =>
                    isNode(c) && ['w:sectPr', 'w:pPrChange'].includes(c.name),
            );
            const at = later?.start ?? pPr.innerEnd;
            splice(at, at, wrapped);
        } else if (rPr.empty) splice(rPr.start, rPr.end, wrapped);
        else {
            const at = child(rPr, 'w:ins')?.end ?? rPr.inner;
            splice(at, at, xml);
        }
    }

    /** A new paragraph's properties, copied from the one before it. */
    function copyProperties(p, xml) {
        const pPr = child(p, 'w:pPr');
        const slice = (c) => source.slice(c.start, c.end);
        const keep = (node, names) =>
            (node?.children ?? [])
                .filter((c) => isNode(c) && !names.includes(c.name))
                .map(slice)
                .join('');
        const rPr =
            xml +
            keep(child(pPr, 'w:rPr'), [
                'w:ins',
                'w:del',
                'w:moveFrom',
                'w:moveTo',
                'w:rPrChange',
            ]);
        const rest = keep(pPr, ['w:rPr', 'w:sectPr', 'w:pPrChange']);
        const all = rest + (rPr === '' ? '' : `<w:rPr>${rPr}</w:rPr>`);
        return all === '' ? '' : `<w:pPr>${all}</w:pPr>`;
    }

    for (const plan of plans.values()) {
        const { p } = plan;
        const touched = new Map();
        for (const run of plan.runs)
            if (
                run.deleted ||
                run.units.some(
                    (u) =>
                        plan.deleted.has(u) ||
                        plan.opens.has(u) ||
                        plan.before.has(u) ||
                        plan.after.has(u) ||
                        plan.closes.has(u),
                )
            )
                touched.set(run.node, run);
        const done = new Set();
        for (const [node, run] of touched) {
            const { parent } = node;
            if (!LIVE.has(parent.name))
                splice(
                    node.start,
                    node.end,
                    pieces(plan, run)
                        .map((piece) => piece.xml)
                        .join(''),
                );
            else if (!done.has(parent)) {
                done.add(parent);
                splice(
                    parent.start,
                    parent.end,
                    rebuild(plan, parent, touched),
                );
            }
        }
        if (plan.start !== undefined) {
            const at = child(p, 'w:pPr')?.end ?? p.inner;
            splice(at, at, plan.start.join(''));
        }
        if (plan.end !== undefined)
            splice(p.innerEnd, p.innerEnd, plan.end.join(''));

        // An inserted break joins its paragraph to the next one when it is rejected. The last
        // paragraph has none to join, so there the break before the new paragraph is the new one.
        const last = nextBlock(p) !== 'w:p';
        if (plan.added.length > 0 && last && !breakChange(p, 'w:ins'))
            markBreak(p, mark('ins'));
        else if (plan.breakMark !== undefined)
            markBreak(p, mark(plan.breakMark));
        plan.added.forEach((content, i) => {
            const own = last && i === plan.added.length - 1 ? '' : mark('ins');
            splice(
                p.end,
                p.end,
                `<w:p>${copyProperties(p, own)}${content}</w:p>`,
            );
        });
    }

    splices.sort(
        (a, b) => a.start - b.start || a.order - b.order || a.end - b.end,
    );
    let out = '';
    let at = 0;
    for (const { start, end, xml } of splices) {
        out += source.slice(at, start) + xml;
        at = end;
    }
    const changed = new Map([[main, out + source.slice(at)]]);
    if (comments.length > 0) addComments(zip, doc, comments.join(''), changed);
    const names = [...zip.entries.keys()];
    return {
        data: writeZip([
            ...names.map((name) =>
                changed.has(name)
                    ? { name, text: changed.get(name) }
                    : { ...zip.entries.get(name), name, bytes: zip.raw(name) },
            ),
            ...[...changed]
                .filter(([name]) => !zip.entries.has(name))
                .map(([name, text]) => ({ name, text })),
        ]),
        count,
    };
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const WORD_TYPE =
    'application/vnd.openxmlformats-officedocument.wordprocessingml';
const RELATED =
    'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const RELATIONSHIPS =
    'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';
const WORD_SPACE =
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

function addComments(zip, { main, source, commentsPath }, xml, changed) {
    if (commentsPath !== undefined) {
        changed.set(commentsPath, addToRoot(zip.read(commentsPath), xml));
        return;
    }
    const folder = posix.dirname(main);
    let file = 'comments.xml';
    for (let n = 2; zip.entries.has(posix.join(folder, file)); n += 1)
        file = `comments${n}.xml`;
    const space = /\bxmlns:w\s*=\s*("[^"]*"|'[^']*')/.exec(source)?.[0];
    changed.set(
        posix.join(folder, file),
        `${XML}<w:comments ${space ?? WORD_SPACE}>${xml}</w:comments>`,
    );
    const rels =
        zip.read(relsPath(main)) ??
        `${XML}<Relationships ${RELATIONSHIPS}></Relationships>`;
    let id = 'rIdComments';
    while (rels.includes(`"${id}"`)) id += '1';
    // A strict document names its relationships differently.
    const type = /Type\s*=\s*["']([^"']*\/relationships)\//.exec(
        zip.read('_rels/.rels') ?? '',
    )?.[1];
    changed.set(
        relsPath(main),
        addToRoot(
            rels,
            `<Relationship Id="${id}" Type="${type?.includes('/officeDocument') ? type : RELATED}/comments" Target="${file}"/>`,
        ),
    );
    const types = zip.read('[Content_Types].xml');
    if (types === undefined) throw new Failure(DAMAGED);
    changed.set(
        '[Content_Types].xml',
        addToRoot(
            types,
            `<Override PartName="/${posix.join(folder, file)}" ContentType="${WORD_TYPE}.comments+xml"/>`,
        ),
    );
}

class BadLine extends Error {}

const UNSUPPORTED = [
    [/^(```|~~~)/, 'a code fence'],
    [/^>/, 'a quotation'],
    [/^#{4,}/, 'a heading below ###'],
    [/^([-*_] ?){3,}$/, 'a rule', /^_+$/],
    [/^={3,}$/, 'an underlined heading'],
    [/^[*+] /, 'this kind of bullet; use -'],
    [/^\d+\) /, 'this kind of number; use 1. or (a)'],
    [/^\d+(\.\d+){2,}\.? /, 'a third-level number; use (a)'],
    [/^\d+\.\d+\. /, 'a full stop after a number such as 1.1'],
    [/^\[[^\]]+\]: /, 'a link'],
];
const UNSUPPORTED_INLINE = [
    [/`/, 'code marks'],
    [/!\[/, 'an image'],
    [/\]\(|\]\[/, 'a link'],
    [/\[\^/, 'a footnote'],
    [/<\/?[a-z!]/i, 'an HTML tag'],
    [/~~/, 'struck-out text'],
    [
        /(?<![\p{L}\p{N}_])_{1,2}(?![_\s])[^_]+_{1,2}(?![\p{L}\p{N}_])/u,
        'underscores for emphasis; use * or **',
    ],
];

/** Text with `**bold**`, `*italic*`, `[placeholders]` and backslash escapes, as runs. */
function inlineRuns(text) {
    for (const [pattern, name] of UNSUPPORTED_INLINE)
        if (pattern.test(text.replace(/\\[^]/g, ' ')))
            throw new BadLine(`has ${name}, which isn't supported`);
    const runs = [];
    let placeholders = 0;
    let bold = false;
    let italic = false;
    let marked = false;
    let held = '';
    const flush = () => {
        if (held !== '') runs.push({ text: held, bold, italic, marked });
        held = '';
    };
    for (let i = 0; i < text.length; i += 1) {
        const c = text[i];
        if (c === '\\' && /[!-/:-@[-`{-~]/.test(text[i + 1] ?? '')) {
            held += text[i + 1];
            i += 1;
        } else if (c === '*') {
            const stars = /^\*+/.exec(text.slice(i))[0].length;
            const alone =
                /^\s?$/.test(text[i - 1] ?? '') &&
                /^\s?$/.test(text[i + stars] ?? '');
            if (stars > 3 || alone)
                throw new BadLine('has a stray *; write \\* for a real one');
            flush();
            if (stars !== 1) bold = !bold;
            if (stars !== 2) italic = !italic;
            i += stars - 1;
        } else if (c === '[' || c === ']') {
            if ((c === '[') === marked)
                throw new BadLine(
                    'has a [ without its ]; write \\[ for a real one',
                );
            if (c === '[') {
                flush();
                marked = true;
                held = c;
                placeholders += 1;
            } else {
                held += c;
                flush();
                marked = false;
            }
        } else held += c;
    }
    flush();
    if (marked)
        throw new BadLine('has a [ without its ]; write \\[ for a real one');
    if (bold || italic) throw new BadLine('has a * or ** that is never closed');
    return { runs, placeholders };
}

/** Splits a draft into blocks, each with the number of its first line. */
function readBlocks(text) {
    const blocks = [];
    let open = false;
    text.split(/\r\n?|\n/).forEach((raw, i) => {
        const line = i + 1;
        const content = clean(raw).trim();
        if (content === '') {
            open = false;
            return;
        }
        for (const [pattern, name, unless] of UNSUPPORTED)
            if (pattern.test(content) && !unless?.test(content))
                throw new Failure(
                    `refused: line ${line} has ${name}, which isn't supported`,
                );
        const last = blocks.at(-1);
        if (content.startsWith('|')) {
            if (open && last.kind === 'table') last.rows.push([line, content]);
            else blocks.push({ line, kind: 'table', rows: [[line, content]] });
            open = true;
            return;
        }
        if (/^\s+- /.test(raw))
            throw new Failure(
                `refused: line ${line} has an indented bullet, which isn't supported`,
            );
        const heading = /^(#{1,3})(?: (.*))?$/.exec(content);
        if (heading !== null || content.startsWith('#')) {
            if (heading?.[2] === undefined || heading[2].trim() === '')
                throw new Failure(
                    `refused: line ${line} has a # with no heading after it; write \\# for a real one`,
                );
            blocks.push({
                line,
                kind: 'heading',
                depth: heading[1].length,
                text: heading[2].trim(),
            });
            open = false;
            return;
        }
        const item = /^(-|\d+\.|\d+\.\d+|\([a-z]{1,5}\))(?: (.*))?$/.exec(
            content,
        );
        if (item !== null) {
            if (item[2] === undefined)
                throw new Failure(
                    `refused: line ${line} has ${item[1]} with no text after it`,
                );
            blocks.push({
                line,
                kind: item[1] === '-' ? 'bullet' : 'number',
                written: item[1],
                text: item[2].trim(),
            });
        } else if (open && last.text !== undefined) last.text += ` ${content}`;
        else blocks.push({ line, kind: 'plain', text: content });
        open = true;
    });
    return blocks;
}

/**
 * Works out the number Word will show for each numbered block, and refuses a draft that says
 * otherwise. Each list that starts again gets a definition of its own, since Word counts by
 * definition.
 */
function numberBlocks(blocks) {
    let lists = 0;
    const fresh = () => {
        lists += 1;
        return { id: lists, counts: [0, 0, 0, 0], level: -1 };
    };
    let clauses;
    let loose;
    let restart = false;
    let gap = false;

    const wrong = (block, expected) => {
        throw new Failure(
            `refused: line ${block.line} is numbered ${block.written}, but Word will number it ${expected}`,
        );
    };
    const step = (list, level) => {
        list.counts[level] += 1;
        list.counts.fill(0, level + 1);
        list.level = level;
        return { list: list.id, level };
    };

    for (const block of blocks) {
        if (block.kind === 'heading' && block.depth > 1) {
            const number = /^(\d+)\. /.exec(block.text);
            if (block.depth === 2 && number !== null) {
                block.kind = 'number';
                block.heading = true;
                block.written = `${number[1]}.`;
                block.text = block.text.slice(number[0].length).trim();
            } else if (/^\d+(\.\d+)*[.)]? /.test(block.text))
                throw new Failure(
                    `refused: line ${block.line} has a number this heading can't take; use ## 1. for a clause`,
                );
            else {
                restart = true;
                loose = undefined;
                continue;
            }
        }
        if (block.kind !== 'number') {
            gap = true;
            continue;
        }
        const { written } = block;
        if (written.endsWith('.')) {
            if (
                clauses === undefined ||
                (restart && written === '1.' && clauses.counts[0] > 0)
            )
                clauses = fresh();
            const expected = `${clauses.counts[0] + 1}.`;
            if (written !== expected) wrong(block, expected);
            block.number = step(clauses, 0);
            restart = false;
            loose = undefined;
        } else if (/^\d/.test(written)) {
            if (clauses === undefined || restart)
                throw new Failure(
                    `refused: line ${block.line} is numbered ${written}, but no numbered clause is above it`,
                );
            const [clause, sub, below] = clauses.counts;
            const expected = `${clause}.${sub + 1}`;
            if (written !== expected) wrong(block, expected);
            if (sub === 0 && (below > 0 || clauses.counts[3] > 0))
                throw new Failure(
                    `refused: line ${block.line} is numbered ${written} after items such as (a) in the same clause; put it before them`,
                );
            block.number = step(clauses, 1);
        } else {
            const inClause = clauses !== undefined && !restart;
            if (
                !inClause &&
                (loose === undefined || (gap && written === '(a)'))
            )
                loose = fresh();
            const list = inClause ? clauses : loose;
            const letter = `(${letters(list.counts[2] + 1)})`;
            const numeral = `(${roman(list.counts[3] + 1)})`;
            const inNumerals = list.level === 3;
            let level;
            if (inNumerals && written === numeral) level = 3;
            else if (written === letter) level = 2;
            else if (written === numeral) level = 3;
            else wrong(block, inNumerals ? `${numeral} or ${letter}` : letter);
            if (level === 2 && list.counts[2] === 0 && list.counts[3] > 0)
                throw new Failure(
                    `refused: line ${block.line} is numbered (a) after items such as (i) in the same clause; put it before them`,
                );
            block.number = step(list, level);
        }
        gap = false;
    }
    return lists;
}

const PAGE_WIDTH = 9026;

function tableXml(rows, runsXml) {
    const cells = rows.map(([line, text]) => {
        const inner = text.replace(/^\|/, '').replace(/(?<!\\)\|$/, '');
        return { line, cells: inner.split(/(?<!\\)\|/).map((c) => c.trim()) };
    });
    const [head, rule, ...rest] = cells;
    if (rule === undefined || !rule.cells.every((c) => /^:?-+:?$/.test(c)))
        throw new Failure(
            `refused: line ${head.line} starts a table with no | --- | row under its headings`,
        );
    const columns = head.cells.length;
    for (const row of cells)
        if (row.cells.length !== columns)
            throw new Failure(
                `refused: line ${row.line} has ${row.cells.length} cells, but the table has ${columns} columns`,
            );
    const width = Math.floor(PAGE_WIDTH / columns);
    const border = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
        .map(
            (side) =>
                `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="808080"/>`,
        )
        .join('');
    const row = ({ line, cells: content }, first) =>
        `<w:tr><w:trPr><w:cantSplit/>${first ? '<w:tblHeader/>' : ''}</w:trPr>${content
            .map(
                (text) =>
                    `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:spacing w:before="60" w:after="60"/></w:pPr>${runsXml(line, text, first)}</w:p></w:tc>`,
            )
            .join('')}</w:tr>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="${width * columns}" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${width}"/>`.repeat(columns)}</w:tblGrid>${row(head, true)}${rest.map((r) => row(r, false)).join('')}</w:tbl><w:p/>`;
}

const LIST_LEVELS = [
    ['decimal', '%1.', 720, 720],
    ['decimal', '%1.%2', 720, 720],
    ['lowerLetter', '(%3)', 1287, 567],
    ['lowerRoman', '(%4)', 1854, 567],
];

function numberingXml(lists) {
    const level = (i, format, text, left, hanging, more = '') =>
        `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${format}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${left}" w:hanging="${hanging}"/></w:pPr>${more}</w:lvl>`;
    const definitions = [
        `<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${level(0, 'bullet', '•', 1287, 567)}</w:abstractNum>`,
    ];
    for (let id = 1; id <= lists; id += 1)
        definitions.push(
            `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="multilevel"/>${LIST_LEVELS.map((l, i) => level(i, ...l)).join('')}</w:abstractNum>`,
        );
    const nums = definitions.map(
        (_, id) =>
            `<w:num w:numId="${id + 1}"><w:abstractNumId w:val="${id}"/></w:num>`,
    );
    return `${XML}<w:numbering ${WORD_SPACE}>${definitions.join('')}${nums.join('')}</w:numbering>`;
}

function stylesXml() {
    const style = (id, name, pPr, rPr) =>
        `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr>${pPr}</w:pPr><w:rPr>${rPr}</w:rPr></w:style>`;
    const size = (n) => `<w:sz w:val="${n}"/><w:szCs w:val="${n}"/>`;
    return `${XML}<w:styles ${WORD_SPACE}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:eastAsia="Arial" w:hAnsi="Arial" w:cs="Arial"/>${size(22)}<w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${[
        style(
            'Title',
            'Title',
            '<w:keepNext/><w:spacing w:after="320"/>',
            `<w:b/><w:bCs/>${size(36)}`,
        ),
        style(
            'Heading1',
            'heading 1',
            '<w:keepNext/><w:spacing w:before="280" w:after="140"/><w:outlineLvl w:val="0"/>',
            `<w:b/><w:bCs/>${size(24)}`,
        ),
        style(
            'Heading2',
            'heading 2',
            '<w:keepNext/><w:spacing w:before="200" w:after="120"/><w:outlineLvl w:val="1"/>',
            `<w:b/><w:bCs/>${size(22)}`,
        ),
    ].join('')}</w:styles>`;
}

function create(text) {
    const blocks = readBlocks(text);
    if (blocks[0]?.kind !== 'heading' || blocks[0].depth !== 1)
        throw new Failure('refused: start the draft with its title, # Title');
    const second = blocks.slice(1).find((b) => b.depth === 1);
    if (second !== undefined)
        throw new Failure(
            `refused: line ${second.line} is a second title; use ## for headings`,
        );
    const lists = numberBlocks(blocks);
    const count = { headings: 0, paragraphs: 0, tables: 0, placeholders: 0 };

    const runsXml = (line, content, allBold = false) => {
        let result;
        try {
            result = inlineRuns(content);
        } catch (e) {
            if (e instanceof BadLine)
                throw new Failure(`refused: line ${line} ${e.message}`);
            throw e;
        }
        count.placeholders += result.placeholders;
        return result.runs
            .map(({ text: t, bold, italic, marked }) => {
                const rPr = [
                    bold || allBold ? '<w:b/><w:bCs/>' : '',
                    italic ? '<w:i/><w:iCs/>' : '',
                    marked ? '<w:highlight w:val="yellow"/>' : '',
                ].join('');
                return `<w:r>${rPr === '' ? '' : `<w:rPr>${rPr}</w:rPr>`}${TEXT(t)}</w:r>`;
            })
            .join('');
    };

    const body = blocks.map((block) => {
        if (block.kind === 'table') {
            count.tables += 1;
            return tableXml(block.rows, runsXml);
        }
        const heading = block.kind === 'heading' || block.heading === true;
        count[heading ? 'headings' : 'paragraphs'] += 1;
        let pPr = '';
        if (block.depth === 1) pPr = '<w:pStyle w:val="Title"/>';
        else if (heading) pPr = `<w:pStyle w:val="Heading${block.depth - 1}"/>`;
        const numPr = (level, num) =>
            `<w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="${num}"/></w:numPr>`;
        if (block.number !== undefined)
            pPr += numPr(block.number.level, block.number.list + 1);
        else if (block.kind === 'bullet') pPr += numPr(0, 1);
        return `<w:p>${pPr === '' ? '' : `<w:pPr>${pPr}</w:pPr>`}${runsXml(block.line, block.text)}</w:p>`;
    });

    const relationships = (items) =>
        `${XML}<Relationships ${RELATIONSHIPS}>${items.map(([type, path], i) => `<Relationship Id="rId${i + 1}" Type="${RELATED}/${type}" Target="${path}"/>`).join('')}</Relationships>`;
    const field = (name) =>
        `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${name} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
    const parts = {
        '[Content_Types].xml': `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${WORD_TYPE}.document.main+xml"/>${['styles', 'numbering', 'settings', 'footer'].map((n) => `<Override PartName="/word/${n}.xml" ContentType="${WORD_TYPE}.${n}+xml"/>`).join('')}</Types>`,
        '_rels/.rels': relationships([['officeDocument', 'word/document.xml']]),
        'word/document.xml': `${XML}<w:document ${WORD_SPACE} xmlns:r="${RELATED}"><w:body>${body.join('')}<w:sectPr><w:footerReference w:type="default" r:id="rId4"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`,
        'word/_rels/document.xml.rels': relationships(
            ['styles', 'numbering', 'settings', 'footer'].map((n) => [
                n,
                `${n}.xml`,
            ]),
        ),
        'word/styles.xml': stylesXml(),
        'word/numbering.xml': numberingXml(lists),
        'word/settings.xml': `${XML}<w:settings ${WORD_SPACE}><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
        'word/footer.xml': `${XML}<w:ftr ${WORD_SPACE}><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r>${TEXT('Page ')}</w:r>${field('PAGE')}<w:r>${TEXT(' of ')}</w:r>${field('NUMPAGES')}</w:p></w:ftr>`,
    };
    return {
        data: writeZip(
            Object.entries(parts).map(([name, part]) => ({ name, text: part })),
        ),
        count,
    };
}

/** A file's bytes, up to a size, from a path that must be an ordinary file. */
function readGiven(given, limit = MAX_FILE) {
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
        if (fstatSync(fd).size > limit)
            throw new Failure(
                `refused: ${name} is over ${limit / 1024 / 1024} MB`,
            );
        return readFileSync(fd);
    } finally {
        closeSync(fd);
    }
}

function readWord(given, types) {
    const type = extname(given).toLowerCase();
    if (type === '.doc' || type === '.rtf' || type === '.odt')
        throw new Failure(
            `refused: ${type} isn't supported; save the document as .docx and give that file`,
        );
    if (!types.includes(type)) throw new Failure('refused: give a .docx file');
    const data = readGiven(given);
    // Word wraps password-protected documents in its older file format.
    if (data.length >= 4 && data.readUInt32BE(0) === 0xd0cf11e0)
        throw new Failure(
            'refused: the document is password-protected or in the old .doc format; save an unprotected .docx copy and give that',
        );
    return openZip(data);
}

function readText(given, type) {
    if (extname(given).toLowerCase() !== type)
        throw new Failure(
            `refused: give a ${type} file, not ${oneLine(given)}`,
        );
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(
            readGiven(given, MAX_TEXT),
        );
    } catch (e) {
        if (e instanceof Failure) throw e;
        throw new Failure(`refused: ${oneLine(given)} isn't UTF-8 text`);
    }
}

function target(given, type) {
    const here = realpathSync(process.cwd());
    const path = resolve(here, given);
    const folder = resolve(here, FOLDER);
    let existing = dirname(path);
    while (!existsSync(existing)) existing = dirname(existing);
    const real = resolve(realpathSync(existing), relative(existing, path));
    if (
        extname(path) !== type ||
        !inside(folder, path) ||
        !inside(folder, real)
    )
        throw new Failure(`refused: write to a ${type} file inside ${FOLDER}/`);
    if (existsSync(path))
        throw new Failure(`refused: ${oneLine(given)} already exists`);
    return path;
}

const summaryOf = (count) =>
    Object.entries(count)
        .map(([name, n]) => `${name} ${n}`)
        .join(', ');

function write(path, given, data, count) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data, { flag: 'wx' });
    return `wrote ${oneLine(given)}: ${summaryOf(count)}`;
}

function runRead([from, to]) {
    const path = target(to, '.md');
    const { count, authors, sections } = convert(
        readWord(from, ['.docx', '.docm', '.dotx']).read,
    );
    const text = [
        '# Text of a Word document',
        '',
        `Source: ${oneLine(resolve(from))}`,
        `Found: ${summaryOf(count)}`,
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
    return write(path, to, text, count);
}

function runCreate([from, to]) {
    const path = target(to, '.docx');
    const { data, count } = create(readText(from, '.md'));
    return write(path, to, data, count);
}

function runRedline([from, list, to], author) {
    const path = target(to, '.docx');
    const zip = readWord(from, ['.docx']);
    let edits;
    try {
        edits = JSON.parse(readText(list, '.json'));
    } catch (e) {
        if (e instanceof Failure) throw e;
        throw new Failure(`refused: ${oneLine(list)} isn't valid JSON`);
    }
    if (!Array.isArray(edits) || edits.length === 0)
        throw new Failure(`refused: ${oneLine(list)} isn't a list of edits`);
    const { data, count } = redline(zip, edits, author);
    return write(path, to, data, count);
}

function main([command, ...rest]) {
    const args = [...rest];
    let author = 'shield draft';
    if (command === 'redline' && args.length === 5) {
        const [flag, name] = args.splice(3);
        if (flag !== '--author') throw new Usage();
        author = oneLine(name);
        if (author === '' || author.length > 100 || !author.isWellFormed())
            throw new Failure(
                'refused: give an author name of 1 to 100 characters',
            );
    }
    const run = { read: runRead, create: runCreate, redline: runRedline };
    if (
        !Object.hasOwn(run, command ?? '') ||
        args.length !== (command === 'redline' ? 3 : 2) ||
        args.includes('')
    )
        throw new Usage();
    try {
        return run[command](args, author);
    } catch (e) {
        // Offsets in a damaged archive can point outside the file.
        if (e instanceof RangeError) throw new Failure(DAMAGED);
        throw e;
    }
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
