import { Buffer } from 'node:buffer';
import {
    closeSync,
    fstatSync,
    openSync,
    readFileSync,
    realpathSync,
    statSync,
} from 'node:fs';
import { extname, isAbsolute, relative, sep } from 'node:path';
import process from 'node:process';

const DEFAULT_MAX_BYTES = 20 * 1024 * 1024;
// Tests lower the size limit.
const override = Number(process.env.SHIELD_BACKLOG_MAX_BYTES);
const MAX_BYTES =
    Number.isFinite(override) && override > 0 ? override : DEFAULT_MAX_BYTES;
const MAX_ITEMS = 100;
// In UTF-8 bytes, small enough for the agent's shell tool to return in full, so the Dispatcher can
// pass it on inline.
const MAX_OUTPUT = 25_000;
// Room for the first line, which is written once the counts are known.
const FIRST_LINE_ROOM = 200;
const MAX_VALUE = 200;
const MAX_DESCRIPTION = 300;
const MAX_MENTION = 128;

const USAGE = `Usage: node .agents/scripts/shield-backlog.mjs <file>
  Prints the open items of a backlog export (.csv, .tsv, .json, .md or .txt) kept outside the folder shield is installed in, without people's fields.
`;

const FIELDS = {
    key: [
        'issue key',
        'key',
        'id',
        'card id',
        'short link',
        'number',
        'idshort',
    ],
    title: ['summary', 'title', 'name', 'card name'],
    type: ['issue type', 'type', 'work type'],
    status: ['status', 'list', 'list name', 'state'],
    priority: ['priority'],
    labels: ['labels', 'label', 'tags'],
    parent: [
        'parent',
        'parent summary',
        'parent issue',
        'epic link',
        'epic name',
        'epic',
        'milestone',
    ],
    links: ['blocks', 'blocked by'],
    estimate: [
        'story points',
        'story point estimate',
        'original estimate',
        'estimate',
        'size',
        'points',
    ],
    sprint: ['sprint', 'cycle', 'cycle name', 'iteration'],
    due: ['due date', 'due'],
    created: ['created', 'created at'],
    updated: [
        'updated',
        'updated at',
        'last activity date',
        'date last activity',
    ],
    description: ['description', 'card description', 'body', 'desc'],
};
const JOINED = new Set(['labels', 'parent', 'links', 'sprint']);
const META = [
    'labels',
    'parent',
    'links',
    'estimate',
    'sprint',
    'due',
    'created',
    'updated',
];
const CLOSED_STATUSES = new Set([
    'done',
    'closed',
    'resolved',
    "won't do",
    "won't fix",
    'cancelled',
    'canceled',
    'rejected',
    'duplicate',
]);
const TEXT_TYPES = new Set(['.md', '.txt']);

class Failure extends Error {}
class Usage extends Error {}

const isObject = (value) =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const squash = (name) => name.toLowerCase().replace(/[\s_-]+/g, '');

const ALIASES = new Map();
for (const [field, names] of Object.entries(FIELDS)) {
    names.forEach((name, rank) => ALIASES.set(squash(name), { field, rank }));
}

const LINK_PREFIX = /^(in|out)ward issue link\s*/i;

const kinds = new Map();
/** What a column or property holds, by its name: a backlog field, a closed flag, or nothing to print. */
function kindOf(name) {
    let kind = kinds.get(name);
    if (kind !== undefined) return kind;
    const trimmed = name.trim();
    const inner = /^custom field \((.*)\)$/i.exec(trimmed)?.[1] ?? trimmed;
    const key = squash(inner);
    const link = LINK_PREFIX.exec(inner);
    if (link !== null) {
        kind = {
            field: 'links',
            rank: 0,
            label: oneLine(
                `${link[1].toLowerCase()} ${inner.slice(link[0].length)}`,
                60,
            ),
        };
    } else if (key === 'statuscategory') kind = { flag: 'category' };
    else if (key === 'archived') kind = { flag: 'archived' };
    else {
        const alias = ALIASES.get(key);
        kind =
            alias === undefined
                ? {}
                : {
                      ...alias,
                      label: alias.field === 'links' ? oneLine(inner, 60) : '',
                  };
    }
    kinds.set(name, kind);
    return kind;
}

const oneLine = (value, max = Infinity) =>
    cut(
        String(value)
            .replace(/[^\P{Cc}\s]|\p{Cf}/gu, '')
            .replace(/\s+/g, ' ')
            .trim(),
        max,
    );

function cut(text, max) {
    if (text.length <= max) return text;
    let end = max - 3;
    const code = text.charCodeAt(end - 1);
    if (code >= 0xd800 && code <= 0xdbff) end -= 1;
    return `${text.slice(0, end)}...`;
}

const WORD = /^[\p{L}\p{N}\p{M}]$/u;
const LETTER = /^\p{L}$/u;
const SPACELESS =
    /^[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Thai}\p{scx=Lao}\p{scx=Khmer}\p{scx=Myanmar}]$/u;
const LOCAL_SIGNS = new Set(['.', '_', '%', '+', '-', "'", '’']);
const DOMAIN_SIGNS = new Set(['.', '-']);
const NAME_SIGNS = new Set(['.', '_', '-']);
const NO_SIGNS = new Set();
const isHigh = (code) => code >= 0xd800 && code <= 0xdbff;
const isLow = (code) => code >= 0xdc00 && code <= 0xdfff;

/** The character, a surrogate pair whole, that starts at `start`; '' at the end. */
function charFrom(text, start) {
    if (start >= text.length) return '';
    const size =
        isHigh(text.charCodeAt(start)) && isLow(text.charCodeAt(start + 1))
            ? 2
            : 1;
    return text.slice(start, start + size);
}

/** The character, a surrogate pair whole, that ends at `end`; '' at the start. */
function charTo(text, end) {
    if (end <= 0) return '';
    const size =
        end >= 2 &&
        isLow(text.charCodeAt(end - 1)) &&
        isHigh(text.charCodeAt(end - 2))
            ? 2
            : 1;
    return text.slice(end - size, end);
}

const isPart = (char, signs) =>
    char !== '' && (signs.has(char) || WORD.test(char));

/**
 * Follows a run of letters, digits, marks and signs from `from`, forward or back, one character at
 * a time, until `limit`. It also stops where letters change between a script written without
 * spaces (Chinese, Japanese, Thai and the like) and one written with them, so an address in such
 * text doesn't take the words around it. A sign resets the check, so mixed-script domains such as
 * `例え.jp` stay whole.
 */
function run(text, from, signs, forward, limit) {
    let at = from;
    let spaceless;
    for (;;) {
        const char = forward ? charFrom(text, at) : charTo(text, at);
        if (!isPart(char, signs)) break;
        if (forward ? at + char.length > limit : at - char.length < limit)
            break;
        if (signs.has(char)) spaceless = undefined;
        else if (LETTER.test(char)) {
            const kind = SPACELESS.test(char);
            if (spaceless === undefined) spaceless = kind;
            else if (kind !== spaceless) break;
        }
        at += forward ? char.length : -char.length;
    }
    return at;
}

/**
 * Replaces email addresses. A scan from each `@` stops at the next `@` either way, since `@` is
 * neither a local nor a domain character, so the whole pass is linear.
 */
function maskEmails(text) {
    const out = [];
    let from = 0;
    let at = text.indexOf('@');
    while (at !== -1) {
        const start = run(text, at, LOCAL_SIGNS, false, from);
        let end = run(text, at + 1, DOMAIN_SIGNS, true, text.length);
        while (end > at + 1 && (text[end - 1] === '.' || text[end - 1] === '-'))
            end -= 1;
        const domain = text.slice(at + 1, end);
        // Any label after the first that starts with two letters will do, so an address
        // running into a digit (`example.com2`) is still masked.
        if (
            start < at &&
            !domain.startsWith('.') &&
            /\.[\p{L}\p{M}]{2}/u.test(domain)
        ) {
            out.push(text.slice(from, start), '[email removed]');
            from = end;
            at = text.indexOf('@', end);
        } else {
            at = text.indexOf('@', at + 1);
        }
    }
    out.push(text.slice(from));
    return out.join('');
}

/** Replaces Jira mentions, `[~accountid:...]` and `[~name]`. */
function maskMentions(text) {
    const out = [];
    let from = 0;
    let at = text.indexOf('[~');
    while (at !== -1) {
        let end = at + 2;
        const limit = Math.min(text.length, end + MAX_MENTION);
        while (end < limit && !'[]\n'.includes(text[end])) end += 1;
        if (end > at + 2 && text[end] === ']') {
            out.push(text.slice(from, at), '[person]');
            from = end + 1;
            at = text.indexOf('[~', end + 1);
        } else {
            at = text.indexOf('[~', at + 2);
        }
    }
    out.push(text.slice(from));
    return out.join('');
}

/**
 * Replaces `@name` mentions, as Trello and others write them. Runs after emails are masked, so an
 * `@` with a letter or digit before it is something else and stays.
 */
function maskNames(text) {
    const out = [];
    let from = 0;
    let at = text.indexOf('@');
    while (at !== -1) {
        let end = run(text, at + 1, NAME_SIGNS, true, text.length);
        while (end > at + 1 && NAME_SIGNS.has(text[end - 1])) end -= 1;
        if (end > at + 1 && !isPart(charTo(text, at), NO_SIGNS)) {
            out.push(text.slice(from, at), '[person]');
            from = end;
            at = text.indexOf('@', end);
        } else {
            at = text.indexOf('@', at + 1);
        }
    }
    out.push(text.slice(from));
    return out.join('');
}

const mask = (text) => maskNames(maskEmails(maskMentions(text)));

/** RFC 4180 rows, in one pass. A quote opens a quoted value only at its start. */
function parseDelimited(text, delimiter) {
    const rows = [];
    let row = [];
    let i = 0;
    const breakAt = (from) => {
        let j = from;
        while (
            j < text.length &&
            text[j] !== delimiter &&
            text[j] !== '\n' &&
            text[j] !== '\r'
        )
            j += 1;
        return j;
    };
    while (i < text.length) {
        let value = '';
        if (text[i] === '"') {
            const parts = [];
            let start = i + 1;
            for (;;) {
                const quote = text.indexOf('"', start);
                if (quote === -1) {
                    parts.push(text.slice(start));
                    i = text.length;
                    break;
                }
                parts.push(text.slice(start, quote));
                if (text[quote + 1] === '"') {
                    parts.push('"');
                    start = quote + 2;
                } else {
                    i = quote + 1;
                    break;
                }
            }
            const end = breakAt(i);
            value = parts.join('') + text.slice(i, end);
            i = end;
        } else {
            const end = breakAt(i);
            value = text.slice(i, end);
            i = end;
        }
        row.push(value);
        if (i >= text.length) break;
        if (text[i] === delimiter) {
            i += 1;
            if (i === text.length) row.push('');
            continue;
        }
        i += text[i] === '\r' && text[i + 1] === '\n' ? 2 : 1;
        rows.push(row);
        row = [];
    }
    if (row.length > 0) rows.push(row);
    return rows;
}

const scalar = (value) =>
    typeof value === 'string'
        ? value
        : typeof value === 'number' || typeof value === 'boolean'
          ? String(value)
          : '';
const named = (value) =>
    isObject(value)
        ? (Object.hasOwn(value, 'name') ? scalar(value.name) : '') ||
          (Object.hasOwn(value, 'value') ? scalar(value.value) : '')
        : scalar(value);
const plain = (value) =>
    Array.isArray(value)
        ? value
              .map(named)
              .filter((v) => v.trim() !== '')
              .join(', ')
        : named(value);

const isClosedStatus = (status) =>
    CLOSED_STATUSES.has(
        status
            .trim()
            .toLowerCase()
            .replace(/[\u2018\u2019]/g, "'"),
    );

/** One item from its named values: the raw backlog fields, and whether it is closed. */
function record(entries) {
    const first = new Map();
    const joined = new Map();
    let closed = false;
    for (const [name, value] of entries) {
        if (value.trim() === '') continue;
        const kind = kindOf(name);
        if (kind.flag === 'category')
            closed ||= value.trim().toLowerCase() === 'done';
        else if (kind.flag === 'archived')
            closed ||= value.trim().toLowerCase() === 'true';
        else if (kind.field === undefined) continue;
        else if (JOINED.has(kind.field)) {
            let held = joined.get(kind.field);
            if (held === undefined) {
                held = { values: new Set(), length: 0, more: false };
                joined.set(kind.field, held);
            }
            const text = kind.label === '' ? value : `${kind.label} ${value}`;
            if (held.values.has(text)) continue;
            // The joined text is cut at MAX_VALUE anyway, and stopping keeps many columns linear.
            if (held.length > MAX_VALUE) {
                held.more = true;
                continue;
            }
            held.values.add(text);
            held.length += text.length + 2;
        } else {
            const held = first.get(kind.field);
            if (held === undefined || kind.rank < held.rank)
                first.set(kind.field, { rank: kind.rank, value });
        }
    }
    const item = {};
    for (const [field, { value }] of first) item[field] = value;
    for (const [field, { values, more }] of joined)
        item[field] = [...values, ...(more ? ['...'] : [])].join(', ');
    if (item.status !== undefined && isClosedStatus(item.status)) closed = true;
    return { item, closed };
}

function fromDelimited(text, delimiter) {
    const [headers = [], ...rows] = parseDelimited(text, delimiter);
    return rows
        .filter((row) => row.some((cell) => cell.trim() !== ''))
        .map((row) =>
            record(
                row
                    .slice(0, headers.length)
                    .map((cell, i) => [headers[i], cell]),
            ),
        );
}

function fromTrello(board) {
    const lists = new Map();
    for (const list of Array.isArray(board.lists) ? board.lists : []) {
        if (isObject(list)) lists.set(list.id, list);
    }
    const labels = new Map();
    for (const label of Array.isArray(board.labels) ? board.labels : []) {
        if (isObject(label)) labels.set(label.id, label);
    }
    const labelName = (label) =>
        isObject(label) ? scalar(label.name) || scalar(label.color) : '';
    return board.cards.filter(isObject).map((card) => {
        const list = lists.get(card.idList);
        const cardLabels = Array.isArray(card.labels)
            ? card.labels
            : (Array.isArray(card.idLabels) ? card.idLabels : []).map((id) =>
                  labels.get(id),
              );
        const item = {
            key: scalar(card.idShort),
            title: scalar(card.name),
            status: isObject(list) ? scalar(list.name) : '',
            labels: cardLabels
                .map(labelName)
                .filter((name) => name !== '')
                .join(', '),
            due: scalar(card.due),
            updated: scalar(card.dateLastActivity),
            description: scalar(card.desc),
        };
        for (const field of Object.keys(item))
            if (item[field].trim() === '') delete item[field];
        const closed =
            card.closed === true ||
            (isObject(list) && list.closed === true) ||
            isClosedStatus(item.status ?? '');
        return { item, closed };
    });
}

function fromJson(text) {
    let data;
    try {
        data = JSON.parse(text);
    } catch {
        throw new Failure("refused: the file isn't valid JSON");
    }
    if (isObject(data) && Array.isArray(data.cards))
        return { format: 'trello', items: fromTrello(data) };
    if (!Array.isArray(data))
        throw new Failure(
            "refused: the JSON isn't a Trello board export or a list of items",
        );
    const items = data
        .filter(isObject)
        .map((object) =>
            record(
                Object.entries(object).map(([name, value]) => [
                    name,
                    plain(value),
                ]),
            ),
        );
    return { format: 'json', items };
}

function block(item, number) {
    const value = (field) => {
        const raw = item[field];
        return raw === undefined
            ? ''
            : oneLine(
                  mask(oneLine(raw)),
                  field === 'description' ? MAX_DESCRIPTION : MAX_VALUE,
              );
    };
    const head = ['key', 'type', 'status', 'priority', 'title'].map(
        (field) => value(field) || '-',
    );
    if (head[0] === '-') head[0] = `item ${number}`;
    const lines = [head.join(' | ')];
    const meta = META.map((field) => [field, value(field)]).filter(
        ([, text]) => text !== '',
    );
    if (meta.length > 0)
        lines.push(
            `  ${meta.map(([field, text]) => `${field}: ${text}`).join('; ')}`,
        );
    const description = value('description');
    if (description !== '') lines.push(`  ${description}`);
    return lines.join('\n');
}

function items(format, all) {
    const out = [];
    let size = 0;
    let open = 0;
    let shown = 0;
    let full = false;
    all.forEach(({ item, closed }, i) => {
        if (closed) return;
        open += 1;
        if (full || shown === MAX_ITEMS) return;
        const text = block(item, i + 1);
        const bytes = Buffer.byteLength(text) + 1;
        if (size + bytes > MAX_OUTPUT - FIRST_LINE_ROOM) {
            full = true;
            return;
        }
        out.push(text);
        size += bytes;
        shown += 1;
    });
    return [
        summary(format, all.length, open, all.length - open, shown),
        ...out,
    ];
}

function text(content) {
    const lines = mask(
        content.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n\t]|\p{Cf}/gu, ''),
    ).split('\n');
    if (lines.at(-1) === '') lines.pop();
    const out = [];
    let size = 0;
    let full = false;
    let total = 0;
    let shown = 0;
    for (const line of lines) {
        const counted = line.trim() !== '';
        if (counted) total += 1;
        const bytes = Buffer.byteLength(line) + 1;
        if (full || size + bytes > MAX_OUTPUT - FIRST_LINE_ROOM) {
            full = true;
            continue;
        }
        out.push(line);
        size += bytes;
        if (counted) shown += 1;
    }
    return [summary('text', total, total, 0, shown), ...out];
}

const summary = (format, total, open, closed, shown) =>
    `backlog ${format} items ${total} open ${open} closed ${closed} shown ${shown} not-shown ${open - shown}`;

const size = (bytes) =>
    bytes >= 1024 * 1024
        ? `${Math.round(bytes / (1024 * 1024))} MB`
        : `${bytes} bytes`;

function inside(folder, path) {
    const rel = relative(folder, path);
    return (
        rel === '' ||
        (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
    );
}

function read(given) {
    let path;
    try {
        path = realpathSync.native(given);
    } catch {
        throw new Failure(`refused: ${oneLine(given, 200)} wasn't found`);
    }
    const here = realpathSync.native(process.cwd());
    // macOS and Windows file systems usually ignore case.
    if (inside(here, path) || inside(here.toLowerCase(), path.toLowerCase()))
        throw new Failure(
            'refused: the file is inside the folder shield is installed in; read exports where you keep them, outside it',
        );
    const notFile = `refused: ${oneLine(given, 200)} isn't a file`;
    // Checked before opening, since opening a named pipe waits until the other end opens it.
    if (!statSync(path).isFile()) throw new Failure(notFile);
    let fd;
    try {
        fd = openSync(path, 'r');
    } catch {
        throw new Failure(`refused: ${oneLine(given, 200)} couldn't be read`);
    }
    try {
        const stat = fstatSync(fd);
        if (!stat.isFile()) throw new Failure(notFile);
        const type = extname(path).toLowerCase();
        if (type === '.xlsx' || type === '.xls')
            throw new Failure(
                'refused: this is a spreadsheet; save it as CSV and give that file',
            );
        if (!['.csv', '.tsv', '.json', ...TEXT_TYPES].includes(type))
            throw new Failure(
                'refused: give a .csv, .tsv, .json, .md or .txt export',
            );
        if (stat.size > MAX_BYTES)
            throw new Failure(
                `refused: the file is over ${size(MAX_BYTES)}; export open items only, with fewer fields`,
            );
        return {
            type,
            content: readFileSync(fd, 'utf8').replace(/^\uFEFF/, ''),
        };
    } finally {
        closeSync(fd);
    }
}

function main(args) {
    if (args.length !== 1 || args[0] === '') throw new Usage();
    const { type, content } = read(args[0]);
    if (TEXT_TYPES.has(type)) return text(content);
    if (type === '.json') {
        const { format, items: all } = fromJson(content);
        return items(format, all);
    }
    const format = type.slice(1);
    return items(format, fromDelimited(content, format === 'tsv' ? '\t' : ','));
}

try {
    process.stdout.write(`${main(process.argv.slice(2)).join('\n')}\n`);
} catch (e) {
    if (e instanceof Usage) {
        process.stderr.write(USAGE);
        process.exit(2);
    }
    if (!(e instanceof Failure)) throw e;
    process.stderr.write(`${e.message}\n`);
    process.exit(1);
}
