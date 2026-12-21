import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after } from 'node:test';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

export const SCRIPT = resolve(
    import.meta.dirname,
    '../../.agents/scripts/shield-docs.mjs',
);
export const work = realpathSync(mkdtempSync(join(tmpdir(), 'shield-docs-')));
after(() => rmSync(work, { recursive: true, force: true }));

export const W =
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
export const REL =
    'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

export function zip(parts: Record<string, string>, stored = false): Buffer {
    const locals: Buffer[] = [];
    const central: Buffer[] = [];
    let offset = 0;
    for (const [name, text] of Object.entries(parts)) {
        const data = Buffer.from(text);
        const packed = stored ? data : deflateRawSync(data);
        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(stored ? 0 : 8, 8);
        local.writeUInt32LE(packed.length, 18);
        local.writeUInt32LE(data.length, 22);
        local.writeUInt16LE(Buffer.byteLength(name), 26);
        const entry = Buffer.alloc(46);
        entry.writeUInt32LE(0x02014b50, 0);
        entry.writeUInt16LE(stored ? 0 : 8, 10);
        entry.writeUInt32LE(packed.length, 20);
        entry.writeUInt32LE(data.length, 24);
        entry.writeUInt16LE(Buffer.byteLength(name), 28);
        entry.writeUInt32LE(offset, 42);
        locals.push(local, Buffer.from(name), packed);
        central.push(entry, Buffer.from(name));
        offset += 30 + Buffer.byteLength(name) + packed.length;
    }
    const directory = Buffer.concat(central);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(Object.keys(parts).length, 10);
    end.writeUInt32LE(directory.length, 12);
    end.writeUInt32LE(offset, 16);
    return Buffer.concat([...locals, directory, end]);
}

/** A document with the given body, and other parts by type (`styles`, `comments` and so on). */
export function docx(
    body: string,
    others: Record<string, string> = {},
    stored = false,
): Buffer {
    const rels = (items: [string, string][]) =>
        `<?xml version="1.0"?><Relationships>${items
            .map(
                ([type, path], i) =>
                    `<Relationship Id="r${i}" Type="${REL}/${type}" Target="${path}"/>`,
            )
            .join('')}</Relationships>`;
    return zip(
        {
            '[Content_Types].xml':
                '<?xml version="1.0"?><Types><Default Extension="xml" ContentType="application/xml"/></Types>',
            '_rels/.rels': rels([['officeDocument', 'word/document.xml']]),
            'word/_rels/document.xml.rels': rels(
                Object.keys(others).map((type) => [type, `${type}.xml`]),
            ),
            'word/document.xml': `<?xml version="1.0"?><w:document ${W}><w:body>${body}</w:body></w:document>`,
            ...Object.fromEntries(
                Object.entries(others).map(([type, text]) => [
                    `word/${type}.xml`,
                    text,
                ]),
            ),
        },
        stored,
    );
}

export const r = (text: string, rPr = ''): string =>
    `<w:r>${rPr === '' ? '' : `<w:rPr>${rPr}</w:rPr>`}<w:t xml:space="preserve">${text}</w:t></w:r>`;
export const p = (content: string, pPr = ''): string =>
    `<w:p>${pPr === '' ? '' : `<w:pPr>${pPr}</w:pPr>`}${content}</w:p>`;
export const num = (id: number, level: number): string =>
    `<w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="${id}"/></w:numPr>`;
export const lvl = (
    i: number,
    format: string,
    text: string,
    more = '',
): string =>
    `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${format}"/>${more}<w:lvlText w:val="${text}"/></w:lvl>`;
export const LEVELS = [
    lvl(0, 'decimal', '%1.'),
    lvl(1, 'decimal', '%1.%2'),
    lvl(2, 'lowerLetter', '(%3)'),
    lvl(3, 'lowerRoman', '(%4)'),
].join('');
export const numbering = (nums: string, levels = LEVELS): string =>
    `<w:numbering ${W}><w:abstractNum w:abstractNumId="0">${levels}</w:abstractNum>${nums}</w:numbering>`;
export const NUM1 = '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>';

/** A run by someone else, for tracked changes in a fixture. */
export const BY = 'w:id="1" w:author="Sam Lee" w:date="2026-12-01T09:00:00Z"';

export interface Ran {
    code: number | null;
    out: string;
    err: string;
}

export function script(
    dir: string,
    args: string[],
    env: Record<string, string> = {},
): Ran {
    const result = spawnSync(process.execPath, [SCRIPT, ...args], {
        cwd: dir,
        encoding: 'utf8',
        timeout: 20_000,
        env: { PATH: process.env.PATH ?? '', ...env },
    });
    return { code: result.status, out: result.stdout, err: result.stderr };
}

let count = 0;
/** A new, empty project folder, in a folder of its own. */
export function project(): string {
    count += 1;
    const dir = join(work, String(count), 'project');
    mkdirSync(dir, { recursive: true });
    return dir;
}

export interface Result extends Ran {
    dir: string;
    text: string;
}

/** Runs `read` on a document. */
export function run(
    data: Buffer,
    { name = 'contract.docx', to = 'legal/acme/text/001-contract.md' } = {},
    env: Record<string, string> = {},
): Result {
    const dir = project();
    writeFileSync(join(dir, '..', name), data);
    const ran = script(dir, ['read', join('..', name), to], env);
    const path = join(dir, to);
    return {
        ...ran,
        dir,
        text: existsSync(path) ? readFileSync(path, 'utf8') : '',
    };
}

/** The lines of the Text section. */
export function body(data: Buffer): string[] {
    const { code, err, text } = run(data);
    assert.equal(code, 0, err);
    return (text.split('\n## Text\n')[1] ?? '')
        .split('\n## ')[0]!
        .split('\n')
        .filter((l) => l !== '');
}

/** An archive's parts, in order. */
export function unzip(data: Buffer): Map<string, Buffer> {
    const parts = new Map<string, Buffer>();
    const end = data.lastIndexOf(Buffer.from('PK\x05\x06'));
    let at = data.readUInt32LE(end + 16);
    for (let n = data.readUInt16LE(end + 10); n > 0; n -= 1) {
        const length = data.readUInt16LE(at + 28);
        const start = data.readUInt32LE(at + 42);
        const from =
            start +
            30 +
            data.readUInt16LE(start + 26) +
            data.readUInt16LE(start + 28);
        const packed = data.subarray(from, from + data.readUInt32LE(at + 20));
        parts.set(
            data.toString('utf8', at + 46, at + 46 + length),
            data.readUInt16LE(at + 10) === 0 ? packed : inflateRawSync(packed),
        );
        at +=
            46 +
            length +
            data.readUInt16LE(at + 30) +
            data.readUInt16LE(at + 32);
    }
    return parts;
}

export const part = (data: Buffer, name: string): string =>
    unzip(data).get(name)?.toString('utf8') ?? '';

export interface Node {
    name: string;
    attrs: string;
    children: (Node | string)[];
}

/** Parses XML, failing the test if it isn't well formed. */
export function xml(text: string): Node {
    const root: Node = { name: '', attrs: '', children: [] };
    const stack = [root];
    for (const [token] of text.matchAll(/<[^>]*>|[^<]+/g)) {
        const top = stack.at(-1)!;
        if (!token.startsWith('<')) {
            assert.doesNotMatch(token, /&(?!(amp|lt|gt|quot|apos|#\d+);)/);
            top.children.push(token);
        } else if (token.startsWith('</')) {
            assert.equal(top.name, token.slice(2, -1));
            stack.pop();
        } else if (!token.startsWith('<?')) {
            const [, name, attrs, empty] =
                /^<([\w:]+)((?:\s+[\w:]+="[^"]*")*)\s*(\/?)>$/.exec(token) ??
                assert.fail(token);
            const node = { name: name!, attrs: attrs!, children: [] };
            top.children.push(node);
            if (empty === '') stack.push(node);
        }
    }
    assert.equal(stack.length, 1);
    return root;
}

export const nodes = (node: Node): Node[] =>
    node.children.flatMap((c) =>
        typeof c === 'string' ? [] : [c, ...nodes(c)],
    );
const child = (node: Node | undefined, name: string): Node | undefined =>
    node?.children.find(
        (c): c is Node => typeof c !== 'string' && c.name === name,
    );
const show = (node: Node | string): string =>
    typeof node === 'string'
        ? node
        : `<${node.name}${node.attrs}>${node.children.map(show).join('')}`;

/**
 * The paragraphs left once one author's changes are all accepted or all rejected, as
 * `properties|text`, with each run's formatting and other people's changes shown.
 */
export function settle(
    document: string,
    how: 'accept' | 'reject',
    author = 'shield draft',
): string[] {
    const mine = (node: Node | undefined) =>
        node?.attrs.includes(`w:author="${author}"`) === true;
    const gone = how === 'accept' ? 'w:del' : 'w:ins';
    const inline = (node: Node): string =>
        node.children
            .map((c) => {
                if (typeof c === 'string' || /^w:[pr]Pr$/.test(c.name))
                    return '';
                if (c.name === 'w:r') {
                    const rPr = child(c, 'w:rPr');
                    const text = c.children
                        .map((t) => {
                            if (typeof t === 'string' || t === rPr) return '';
                            if (/^w:(t|delText)$/.test(t.name))
                                return t.children
                                    .join('')
                                    .replace(/&#(\d+);/g, (_, n: string) =>
                                        String.fromCodePoint(Number(n)),
                                    );
                            return /^w:comment/.test(t.name)
                                ? ''
                                : `<${t.name.replace('delInstr', 'instr')}>`;
                        })
                        .join('');
                    return text === ''
                        ? ''
                        : `\u0001${rPr === undefined ? '' : show(rPr)}\u0002${text}`;
                }
                if (/^w:(ins|del|moveTo|moveFrom)$/.test(c.name)) {
                    if (!mine(c)) {
                        const text = inline(c);
                        return text === ''
                            ? ''
                            : `\u0003${c.name}{${text}\u0003}`;
                    }
                    return c.name === gone ? '' : inline(c);
                }
                return c.name.startsWith('w:comment') ? '' : inline(c);
            })
            .join('');
    // Neighbouring pieces that differ only in how they were cut are one.
    const tidy = (text: string): string => {
        let last = '';
        return text
            .replaceAll(/\u0003\}\u0003w:ins\{/g, '')
            .replaceAll(
                /\u0001([^\u0002]*)\u0002|\u0003(\}|[\w:]+\{)/g,
                (_, format?: string, change?: string) => {
                    if (format === undefined) {
                        last = '';
                        return `{${change}`;
                    }
                    const same = format === last;
                    last = format;
                    return same ? '' : `[${format}]`;
                },
            );
    };
    const out: string[] = [];
    let held = '';
    for (const p of nodes(xml(document)).filter((n) => n.name === 'w:p')) {
        const pPr = child(p, 'w:pPr');
        const rPr = child(pPr, 'w:rPr');
        held += inline(p);
        if (mine(child(rPr, gone))) continue;
        const kept = (pPr?.children ?? []).filter(
            (c) => typeof c !== 'string' && c !== rPr,
        );
        out.push(`${kept.map(show).join('')}|${tidy(held)}`);
        held = '';
    }
    if (held !== '') out.push(`unfinished|${tidy(held)}`);
    return out;
}
