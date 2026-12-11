import { Buffer } from 'node:buffer';
import {
    closeSync,
    constants,
    fstatSync,
    lstatSync,
    openSync,
    readdirSync,
    readFileSync,
} from 'node:fs';
import process from 'node:process';

const RECORDS = '.memory/records';
const TYPES = [
    'decision',
    'pitfall',
    'architecture',
    'convention',
    'knowledge',
];
const STATUSES = ['draft', 'active', 'superseded', 'archived'];
const PRIORITIES = ['critical', 'high', 'normal', 'low'];
const REQUIRED = [
    'schema_version',
    'id',
    'type',
    'title',
    'summary',
    'status',
    'priority',
    'created',
    'updated',
];
const SINGLE = [...REQUIRED, 'last_verified', 'superseded_by'];
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_SUMMARY = 200;
const MAX_UNREADABLE = 5;
// In UTF-8 bytes, small enough for an agent's shell tool to return in full.
const DEFAULT_MAX_LIST = 25_000;
const DEFAULT_MAX_RECORD = 50_000;
// Tests lower both limits.
const override = Number(process.env.SHIELD_MEMORY_MAX_BYTES);
const lowered = Number.isFinite(override) && override > 0;
const MAX_LIST = lowered ? override : DEFAULT_MAX_LIST;
const MAX_RECORD = lowered ? override : DEFAULT_MAX_RECORD;
const HEADER = 'id\ttype\tstatus\tpriority\tupdated\ttitle\tsummary';

// The blank logs earlier versions seeded: a log holding only these lines has no entries.
const LOGS = [
    {
        name: 'decisions.md',
        shipped: [
            'Durable project decisions and why they were made. Newest first.',
            '## Template',
            '### DD/MM/YYYY: Decision title',
            '- **Decision**:',
            '- **Context**:',
            '- **Alternatives considered**:',
            '- **Consequences**:',
            '- **Revisit when**:',
        ],
    },
    {
        name: 'pitfalls.md',
        shipped: [
            'Traps future agents and people should avoid. Newest first.',
            '## Template',
            '### DD/MM/YYYY: Pitfall title',
            '- **Symptom**:',
            '- **Cause**:',
            '- **How to avoid it**:',
            '- **How to check**:',
        ],
    },
];

const USAGE = `Usage: node .agents/scripts/shield-memory.mjs <command>
  list [--all | --status <status>] [--type <type>] [--tag <tag>] [--path <path>]
      One line per active record in ${RECORDS}/, most important first.
  get <id> [<id> ...]
      The records in full.
  check
      Checks every record and the links between them.
`;

class Failure extends Error {}
class Usage extends Error {}

const ESCAPES = { n: '\n', t: '\t', r: '\r', '"': '"', '\\': '\\', '/': '/' };

const normalise = (text) => text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

const oneLine = (text, max = 200) => {
    const flat = String(text)
        .replace(/[^\P{Cc}]|\p{Cf}/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return flat.length > max ? `${flat.slice(0, max - 3)}...` : flat;
};

/** A regular file's text, never through a symlink; undefined when it isn't one. */
function readRegular(path) {
    try {
        if (!lstatSync(path).isFile()) return undefined;
    } catch {
        return undefined;
    }
    let fd;
    try {
        // Non-blocking, so a named pipe swapped in after the check can't hang the script.
        fd = openSync(
            path,
            constants.O_RDONLY |
                (constants.O_NOFOLLOW ?? 0) |
                (constants.O_NONBLOCK ?? 0),
        );
    } catch {
        return undefined;
    }
    try {
        if (!fstatSync(fd).isFile()) return undefined;
        return normalise(readFileSync(fd, 'utf8'));
    } finally {
        closeSync(fd);
    }
}

function scalar(text) {
    if (text.startsWith('"')) {
        const match = /^"((?:[^"\\]|\\.)*)"\s*(?:#.*)?$/.exec(text);
        if (match === null) return { error: 'unclosed or misplaced quote' };
        return {
            value: match[1].replace(/\\(.)/g, (all, c) => ESCAPES[c] ?? all),
        };
    }
    if (text.startsWith("'")) {
        const match = /^'((?:[^']|'')*)'\s*(?:#.*)?$/.exec(text);
        if (match === null) return { error: 'unclosed or misplaced quote' };
        return { value: match[1].replace(/''/g, "'") };
    }
    const plain = text.startsWith('#') ? '' : text.replace(/\s+#.*$/, '');
    const bare = plain.trim();
    // YAML parsers, Obsidian's included, refuse these unquoted or read them as something else.
    const reserved = /^(?:[`@&*!%?|>,\]}]|-(?:\s|$))/.exec(bare)?.[0];
    if (reserved !== undefined)
        return { error: `quote a value that starts with "${reserved}"` };
    if (bare.endsWith(':'))
        return { error: 'quote a value that ends with ":"' };
    if (/:\s/.test(plain)) return { error: 'quote a value that holds ": "' };
    return { value: bare };
}

/** Splits a flow list's inside on the commas outside quotes. */
function splitFlow(inner) {
    const parts = [];
    let quote = '';
    let start = 0;
    for (let i = 0; i < inner.length; i += 1) {
        const c = inner[i];
        if (quote === '"' && c === '\\') i += 1;
        else if (quote !== '' && c === quote) quote = '';
        else if (quote === '' && (c === '"' || c === "'")) quote = c;
        else if (quote === '' && c === ',') {
            parts.push(inner.slice(start, i));
            start = i + 1;
        }
    }
    parts.push(inner.slice(start));
    return parts.map((p) => p.trim()).filter((p) => p !== '');
}

function value(raw, inList) {
    const text = raw.trim();
    if (text.startsWith('[[')) return { error: 'quote links, as "[[id]]"' };
    if (text.startsWith('|') || text.startsWith('>'))
        return { error: "block scalars (| or >) aren't supported" };
    if (text.startsWith('{')) return { error: "nested maps aren't supported" };
    if (text.startsWith('[')) {
        if (inList) return { error: "nested lists aren't supported" };
        const match = /^\[(.*)\]\s*(?:#.*)?$/.exec(text);
        if (match === null) return { error: 'unclosed list' };
        const items = [];
        for (const part of splitFlow(match[1])) {
            const item = value(part, true);
            if (item.error !== undefined) return item;
            items.push(item.value);
        }
        return { value: items };
    }
    return scalar(text);
}

/** The frontmatter's keys and values, in a flat YAML subset, or the reasons it can't be read. */
function parse(text) {
    const lines = text.split('\n');
    if (lines[0]?.trimEnd() !== '---')
        return { errors: ['missing frontmatter'] };
    const end = lines.findIndex((l, i) => i > 0 && l.trimEnd() === '---');
    if (end === -1) return { errors: ['unclosed frontmatter'] };
    const fields = new Map();
    const errors = [];
    let open;
    for (let i = 1; i < end; i += 1) {
        const line = lines[i];
        const where = `line ${i + 1}: `;
        if (/^\s*(#.*)?$/.test(line)) continue;
        const item = /^\s*-(?:\s+(.*))?$/.exec(line);
        if (item !== null) {
            if (open === undefined) {
                errors.push(
                    `${where}a list item needs its key on the line above`,
                );
                continue;
            }
            const result = value(item[1] ?? '', true);
            if (result.error !== undefined) errors.push(where + result.error);
            else {
                if (!Array.isArray(fields.get(open))) fields.set(open, []);
                fields.get(open).push(result.value);
            }
            continue;
        }
        open = undefined;
        const pair = /^([A-Za-z_][\w-]*)\s*:(?:\s+(.*))?$/.exec(line);
        if (pair === null) {
            errors.push(
                where +
                    (/^\s+[^\s:]+\s*:/.test(line)
                        ? "nested maps aren't supported"
                        : 'not a "key: value" line'),
            );
            continue;
        }
        const [, key, raw = ''] = pair;
        if (fields.has(key)) {
            errors.push(`${where}duplicate key ${key}`);
            continue;
        }
        const result =
            raw.trim() === '' || raw.trim().startsWith('#')
                ? { value: '' }
                : value(raw, false);
        if (result.error !== undefined) {
            errors.push(where + result.error);
            fields.set(key, '');
            continue;
        }
        fields.set(key, result.value);
        if (result.value === '') open = key;
    }
    return errors.length > 0 ? { errors } : { fields };
}

/** A link's record id: `[[id]]`, `[[id|alias]]` and a bare id are the same. */
const linked = (text) =>
    (
        /^\[\[([^\]|#]*)(?:[|#][^\]]*)?\]\]$/.exec(text.trim())?.[1] ?? text
    ).trim();

const one = (fields, key) => {
    const found = fields.get(key);
    return typeof found === 'string' ? found : '';
};
const many = (fields, key) => {
    const found = fields.get(key);
    if (Array.isArray(found)) return found.filter((v) => v.trim() !== '');
    return typeof found === 'string' && found.trim() !== '' ? [found] : [];
};

const withoutDot = (path) => {
    const bare = path
        .trim()
        .replace(/^(\.\/)+/, '')
        .replace(/\/+$/, '');
    return bare === '.' ? '' : bare;
};

function recordsFolder() {
    try {
        return lstatSync(RECORDS).isDirectory();
    } catch {
        return false;
    }
}

/** Every record: regular .md files directly inside the records folder, never followed links. */
function readRecords() {
    if (!recordsFolder()) return [];
    return readdirSync(RECORDS, { withFileTypes: true })
        .filter((e) => e.isFile() && e.name.endsWith('.md'))
        .map((e) => e.name)
        .sort()
        .flatMap((name) => {
            const path = `${RECORDS}/${name}`;
            const text = readRegular(path);
            if (text === undefined) return [];
            const stem = name.slice(0, -'.md'.length);
            const { fields, errors } = parse(text);
            if (errors !== undefined) return [{ stem, path, errors }];
            return [
                {
                    stem,
                    path,
                    fields,
                    missing: REQUIRED.filter((k) => !fields.has(k)),
                    supersedes: many(fields, 'supersedes').map(linked),
                    supersededBy: linked(one(fields, 'superseded_by')),
                },
            ];
        });
}

function isDate(text) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (match === null) return false;
    const [year, month, day] = match.slice(1).map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
    );
}

function problems(record, byStem) {
    if (record.errors !== undefined) return record.errors;
    const { fields, stem } = record;
    const out = record.missing.map((k) => `missing ${k}`);
    for (const key of SINGLE)
        if (Array.isArray(fields.get(key)))
            out.push(`${key} must be one value`);
    const has = (key) => fields.has(key);
    const shown = (key) => oneLine(one(fields, key));

    if (has('schema_version') && one(fields, 'schema_version') !== '1')
        out.push('schema_version must be 1');
    const id = one(fields, 'id');
    if (has('id')) {
        if (!ID.test(id)) out.push(`id ${oneLine(id)} isn't kebab-case`);
        else if (id !== stem) out.push(`id ${id} doesn't match the filename`);
    }
    for (const [key, allowed] of [
        ['type', TYPES],
        ['status', STATUSES],
        ['priority', PRIORITIES],
    ]) {
        if (!has(key)) continue;
        if (one(fields, key) === '') out.push(`${key} is empty`);
        else if (!allowed.includes(one(fields, key)))
            out.push(`${key} ${shown(key)} isn't one of ${allowed.join(', ')}`);
    }
    for (const key of ['created', 'updated', 'last_verified']) {
        const text = one(fields, key);
        if (!has(key) || (text === '' && key === 'last_verified')) continue;
        if (text === '') out.push(`${key} is empty`);
        else if (!isDate(text))
            out.push(`${key} ${shown(key)} isn't a real YYYY-MM-DD date`);
    }
    const created = one(fields, 'created');
    const updated = one(fields, 'updated');
    if (isDate(created) && isDate(updated) && updated < created)
        out.push('updated is earlier than created');
    if (has('title') && one(fields, 'title').trim() === '')
        out.push('title is empty');
    const summary = one(fields, 'summary');
    if (has('summary')) {
        if (summary.trim() === '') out.push('summary is empty');
        else if (/[\n\r]/.test(summary)) out.push("summary isn't one line");
        else if ([...summary].length > MAX_SUMMARY)
            out.push(`summary is over ${MAX_SUMMARY} characters`);
    }
    for (const tag of many(fields, 'tags'))
        if (!ID.test(tag))
            out.push(`tag ${oneLine(tag)} isn't lowercase kebab-case`);
    for (const path of many(fields, 'applies_to')) {
        const bare = withoutDot(path);
        if (
            /^([/\\~]|[A-Za-z]:)/.test(bare) ||
            bare.split(/[/\\]/).includes('..')
        )
            out.push(
                `applies_to ${oneLine(path)} must be a relative path without ..`,
            );
    }
    for (const key of ['related', 'supersedes', 'superseded_by'])
        for (const link of many(fields, key).map(linked))
            if (link !== '' && !byStem.has(link))
                out.push(`${key} ${oneLine(link)} names no record`);

    const status = one(fields, 'status');
    const by = record.supersededBy;
    if (status === 'superseded' && by === '')
        out.push('status is superseded but superseded_by is empty');
    if (by !== '' && has('status') && status !== 'superseded')
        out.push("superseded_by is set but status isn't superseded");
    const newer = byStem.get(by);
    if (newer?.fields !== undefined && !newer.supersedes.includes(stem))
        out.push(
            `superseded_by ${by}, but ${by} doesn't list ${stem} in supersedes`,
        );
    for (const older of record.supersedes) {
        const found = byStem.get(older);
        if (found?.fields !== undefined && found.supersededBy !== stem)
            out.push(
                `supersedes ${older}, but ${older}'s superseded_by isn't ${stem}`,
            );
    }
    return out;
}

function check(args) {
    if (args.length > 0) throw new Usage();
    const all = readRecords();
    const byStem = new Map(all.map((r) => [r.stem, r]));
    const lines = all.flatMap((r) =>
        problems(r, byStem).map((p) => `${r.path}: ${p}`),
    );
    if (lines.length === 0) return { out: [`ok: ${all.length} records`] };
    return { out: lines, code: 1 };
}

/** Whether an older log holds anything beyond the blank text earlier versions seeded. */
function hasEntries(path, shipped) {
    try {
        if (lstatSync(path).isSymbolicLink()) return true;
    } catch {
        return false;
    }
    const text = readRegular(path);
    if (text === undefined) return false;
    let title = false;
    return text.split('\n').some((line) => {
        const bare = line.trim();
        if (!title && line.startsWith('# ')) {
            title = true;
            return false;
        }
        return bare !== '' && !shipped.includes(bare);
    });
}

const PRIORITY_RANK = new Map(PRIORITIES.map((p, i) => [p, i]));
const rank = (record) =>
    PRIORITY_RANK.get(one(record.fields, 'priority')) ?? PRIORITIES.length;

/** Whether one path is the other or a folder holding it. */
const within = (outer, inner) =>
    outer === '' || inner === outer || inner.startsWith(`${outer}/`);

function options(args) {
    const chosen = {};
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (arg === '--all') {
            chosen.all = true;
            continue;
        }
        if (!['--status', '--type', '--tag', '--path'].includes(arg))
            throw new Usage(`unknown option ${oneLine(arg, 60)}`);
        const given = args[i + 1];
        if (given === undefined || given === '')
            throw new Usage(`${arg} needs a value`);
        chosen[arg.slice(2)] = given;
        i += 1;
    }
    if (chosen.all && chosen.status !== undefined)
        throw new Usage('give --all or --status, not both');
    if (chosen.status !== undefined && !STATUSES.includes(chosen.status))
        throw new Usage(`--status is one of ${STATUSES.join(', ')}`);
    if (chosen.type !== undefined && !TYPES.includes(chosen.type))
        throw new Usage(`--type is one of ${TYPES.join(', ')}`);
    return chosen;
}

const more = (n) => `… ${n} more; narrow with --type, --tag or --path`;

function list(args) {
    const chosen = options(args);
    const all = readRecords();
    const readable = (r) =>
        r.errors === undefined &&
        r.missing.length === 0 &&
        TYPES.includes(one(r.fields, 'type')) &&
        STATUSES.includes(one(r.fields, 'status')) &&
        PRIORITIES.includes(one(r.fields, 'priority'));
    const unreadable = all.filter((r) => !readable(r)).map((r) => r.path);
    const path =
        chosen.path === undefined ? undefined : withoutDot(chosen.path);
    const rows = all
        .filter(readable)
        .filter((r) => {
            const status = one(r.fields, 'status');
            if (chosen.status !== undefined) return status === chosen.status;
            return chosen.all === true || status === 'active';
        })
        .filter(
            (r) =>
                chosen.type === undefined ||
                one(r.fields, 'type') === chosen.type,
        )
        .filter(
            (r) =>
                chosen.tag === undefined ||
                many(r.fields, 'tags').includes(chosen.tag),
        )
        .filter((r) => {
            if (path === undefined) return true;
            const paths = many(r.fields, 'applies_to').map(withoutDot);
            return (
                paths.length === 0 ||
                paths.some((p) => within(p, path) || within(path, p))
            );
        })
        .sort(
            (a, b) =>
                rank(a) - rank(b) ||
                (one(b.fields, 'updated') > one(a.fields, 'updated')
                    ? 1
                    : one(b.fields, 'updated') < one(a.fields, 'updated')
                      ? -1
                      : 0) ||
                (a.stem < b.stem ? -1 : a.stem > b.stem ? 1 : 0),
        )
        .map((r) =>
            [
                r.stem,
                ...[
                    'type',
                    'status',
                    'priority',
                    'updated',
                    'title',
                    'summary',
                ].map((k) => one(r.fields, k)),
            ]
                .map((cell) => oneLine(cell, 300))
                .join('\t'),
        );

    const footer = [];
    if (unreadable.length > 0) {
        const named = unreadable.slice(0, MAX_UNREADABLE).join(', ');
        const rest = unreadable.length - MAX_UNREADABLE;
        footer.push(
            `Unreadable, run check: ${named}${rest > 0 ? ` and ${rest} more` : ''}`,
        );
    }
    for (const { name, shipped } of LOGS) {
        const log = `.memory/${name}`;
        if (hasEntries(log, shipped))
            footer.push(
                `Older log, not yet moved into records: ${log} (read it too)`,
            );
    }
    const head = rows.length === 0 ? ['No records.'] : [HEADER];
    const size = (lines) =>
        lines.reduce((total, l) => total + Buffer.byteLength(l) + 1, 0);
    const room =
        MAX_LIST - size(head) - size(footer) - size([more(rows.length)]);
    const shown = [];
    let used = 0;
    for (const row of rows) {
        const bytes = Buffer.byteLength(row) + 1;
        if (used + bytes > room) break;
        shown.push(row);
        used += bytes;
    }
    const cut = rows.length - shown.length;
    return {
        out: [...head, ...shown, ...(cut > 0 ? [more(cut)] : []), ...footer],
    };
}

function capped(text) {
    const bytes = Buffer.from(text);
    if (bytes.length <= MAX_RECORD)
        return text.endsWith('\n') ? text : `${text}\n`;
    const kept = bytes
        .subarray(0, MAX_RECORD)
        .toString('utf8')
        .replace(/\uFFFD$/, '');
    return `${kept}\n… cut at ${MAX_RECORD} bytes; open the file to read the rest\n`;
}

function get(args) {
    if (args.length === 0) throw new Usage();
    const ids = args.map(linked);
    const bad = args.filter((_, i) => !ID.test(ids[i]));
    if (bad.length > 0)
        throw new Failure(
            bad
                .map(
                    (arg) =>
                        `refused: ${oneLine(arg, 80) || '""'} isn't a record id`,
                )
                .join('\n'),
        );
    const found = [];
    const err = [];
    for (const id of new Set(ids)) {
        const path = `${RECORDS}/${id}.md`;
        const text = recordsFolder() ? readRegular(path) : undefined;
        if (text === undefined) err.push(`not found: ${path}`);
        else found.push(`==> ${path} <==\n${capped(text)}`);
    }
    return {
        text: found.join('\n'),
        err,
        code: err.length > 0 ? 1 : 0,
    };
}

function main([command, ...args]) {
    if (command === 'list') return list(args);
    if (command === 'get') return get(args);
    if (command === 'check') return check(args);
    throw new Usage();
}

try {
    const { out, text, err = [], code = 0 } = main(process.argv.slice(2));
    if (out !== undefined) process.stdout.write(`${out.join('\n')}\n`);
    if (text !== undefined) process.stdout.write(text);
    if (err.length > 0) process.stderr.write(`${err.join('\n')}\n`);
    process.exitCode = code;
} catch (e) {
    if (e instanceof Usage) {
        process.stderr.write(
            e.message === '' ? USAGE : `${e.message}\n${USAGE}`,
        );
        process.exit(2);
    }
    if (!(e instanceof Failure)) throw e;
    process.stderr.write(`${e.message}\n`);
    process.exit(1);
}
