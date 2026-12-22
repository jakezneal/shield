import { Buffer, isUtf8 } from 'node:buffer';
import {
    closeSync,
    constants,
    fchmodSync,
    fstatSync,
    lstatSync,
    mkdirSync,
    openSync,
    readdirSync,
    readFileSync,
    readSync,
    realpathSync,
    renameSync,
    unlinkSync,
    writeFileSync,
} from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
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
// Tests lower these limits.
const override = Number(process.env.SHIELD_MEMORY_MAX_BYTES);
const lowered = Number.isFinite(override) && override > 0;
const MAX_LIST = lowered ? override : DEFAULT_MAX_LIST;
const MAX_RECORD = lowered ? override : DEFAULT_MAX_RECORD;
const HEADER = 'id\ttype\tstatus\tpriority\tupdated\ttitle\tsummary';
// Bytes kept for recall's Must follow line, whose token count isn't known until the records are chosen.
const MUST_FOLLOW_HEADER = 100;

// The blank logs earlier versions seeded: a log holding only these lines has no entries.
const LOGS = [
    {
        name: 'decisions.md',
        type: 'decision',
        shipped: [
            '# Decisions',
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
        type: 'pitfall',
        shipped: [
            '# Pitfalls',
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
  recall [--role <role>] [--run <run folder>] [--path <path>]... [--query <words>] [--limit <n>] [--budget <tokens>]
      The records a task needs: the critical ones that apply in full, then
      the others matching its paths, modules or words, each with why.
      A role without a strategy of its own gets the default one.
  search <words>... [--path <path>]... [--type <type>] [--tag <tag>] [--all] [--limit <n>] [--budget <tokens>]
      The records whose title, summary, tags or body hold the words, or
      whose applies_to matches the paths.
  check
      Checks every record and the links between them.
  migrate [--write]
      Shows how the entries in an older decisions.md or pitfalls.md would
      move into records; --write moves them.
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

/** A regular file's bytes, or its first max bytes, never through a symlink; undefined when it isn't one. */
function readBytes(path, max) {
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
        if (max === undefined) return readFileSync(fd);
        const buffer = Buffer.alloc(max);
        let filled = 0;
        while (filled < max) {
            const n = readSync(fd, buffer, filled, max - filled, null);
            if (n === 0) break;
            filled += n;
        }
        return buffer.subarray(0, filled);
    } finally {
        closeSync(fd);
    }
}

/** A regular file's text, never through a symlink; undefined when it isn't one. */
function readRegular(path) {
    const bytes = readBytes(path);
    return bytes === undefined ? undefined : normalise(bytes.toString('utf8'));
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

function toRecord(stem, path, text) {
    const { fields, errors } = parse(text);
    if (errors !== undefined) return { stem, path, errors };
    return {
        stem,
        path,
        fields,
        missing: REQUIRED.filter((k) => !fields.has(k)),
        supersedes: many(fields, 'supersedes').map(linked),
        supersededBy: linked(one(fields, 'superseded_by')),
    };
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
            return [
                { ...toRecord(name.slice(0, -'.md'.length), path, text), text },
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

/** What an older log holds beyond the blank text earlier versions seeded: 'entries', 'text' when only text outside entries is left, or undefined for nothing. */
function olderLog(path, log) {
    try {
        if (lstatSync(path).isSymbolicLink()) return 'entries';
    } catch {
        return undefined;
    }
    const bytes = readBytes(path);
    if (bytes === undefined) return undefined;
    const left = normalise(bytes.toString('utf8'))
        .split('\n')
        .some((line) => {
            const bare = line.trim();
            return bare !== '' && !log.shipped.includes(bare);
        });
    if (!left) return undefined;
    if (!isUtf8(bytes)) return 'entries';
    const plan = planLog(log, bytes, { today: localToday() });
    return plan.pending.length > 0 ||
        plan.items.some((item) => item.kind === 'keep')
        ? 'entries'
        : 'text';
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
const moreNamed = (n) =>
    `… ${n} more (get them, or narrow with --type, --tag or --path): `;

const readable = (r) =>
    r.errors === undefined &&
    r.missing.length === 0 &&
    TYPES.includes(one(r.fields, 'type')) &&
    STATUSES.includes(one(r.fields, 'status')) &&
    PRIORITIES.includes(one(r.fields, 'priority'));

const byUpdated = (a, b) =>
    one(b.fields, 'updated') > one(a.fields, 'updated')
        ? 1
        : one(b.fields, 'updated') < one(a.fields, 'updated')
          ? -1
          : 0;
const byStem = (a, b) => (a.stem < b.stem ? -1 : a.stem > b.stem ? 1 : 0);
const byImportance = (a, b) =>
    rank(a) - rank(b) || byUpdated(a, b) || byStem(a, b);

const row = (r) =>
    [
        r.stem,
        ...['type', 'status', 'priority', 'updated', 'title', 'summary'].map(
            (k) => one(r.fields, k),
        ),
    ]
        .map((cell) => oneLine(cell, 300))
        .join('\t');

/** The Unreadable and Older log lines that end list's output. */
function footers(all) {
    const footer = [];
    const unreadable = all.filter((r) => !readable(r)).map((r) => r.path);
    if (unreadable.length > 0) {
        const named = unreadable.slice(0, MAX_UNREADABLE).join(', ');
        const rest = unreadable.length - MAX_UNREADABLE;
        footer.push(
            `Unreadable, run check: ${named}${rest > 0 ? ` and ${rest} more` : ''}`,
        );
    }
    for (const log of LOGS) {
        const path = `.memory/${log.name}`;
        const held = olderLog(path, log);
        if (held === 'entries')
            footer.push(
                `Older log, not yet moved into records: ${path} (read it too)`,
            );
        else if (held === 'text')
            footer.push(
                `Older log, nothing left to move, only text outside entries: ${path} (read it too)`,
            );
    }
    return footer;
}

const size = (lines) =>
    lines.reduce((total, l) => total + Buffer.byteLength(l) + 1, 0);

function list(args) {
    const chosen = options(args);
    const all = readRecords();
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
        .sort(byImportance);
    const ids = rows.map((r) => r.stem);

    const footer = footers(all);
    const head = rows.length === 0 ? ['No records.'] : [HEADER];
    const room = MAX_LIST - size(head) - size(footer);
    const idBytes = new Array(ids.length + 1).fill(0);
    for (let i = ids.length - 1; i >= 0; i -= 1)
        idBytes[i] = idBytes[i + 1] + Buffer.byteLength(ids[i]) + 2;
    const naming = (from) =>
        from === ids.length
            ? 0
            : Buffer.byteLength(moreNamed(ids.length - from)) +
              idBytes[from] -
              1;
    const shown = [];
    let used = 0;
    for (const r of rows) {
        const line = row(r);
        const bytes = Buffer.byteLength(line) + 1;
        const rest = shown.length + 1;
        const counting =
            rest === ids.length ? 0 : size([more(ids.length - rest)]);
        if (
            used + bytes >
            Math.min(room - counting, Math.max(room - naming(rest), room / 2))
        )
            break;
        shown.push(line);
        used += bytes;
    }
    const cut = ids.slice(shown.length);
    const tail =
        cut.length === 0
            ? []
            : [
                  namedIds(moreNamed(cut.length), cut, room - used) ??
                      more(cut.length),
              ];
    return { out: [...head, ...shown, ...tail, ...footer] };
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

const PRODUCT = {
    read: [
        ['brief.md'],
        ['ticket.md'],
        ['plan.md', ['Outcome', 'Acceptance criteria']],
    ],
    types: ['decision', 'knowledge', 'convention', 'architecture', 'pitfall'],
};
/** For each role, the run files and plan sections that give a task's paths and keywords, and the order of types in a tie. */
const STRATEGIES = {
    architect: {
        read: [['brief.md'], ['ticket.md']],
        types: [
            'decision',
            'architecture',
            'convention',
            'pitfall',
            'knowledge',
        ],
    },
    developer: {
        read: [['ticket.md'], ['plan.md', ['Outcome', 'Steps']]],
        types: [
            'pitfall',
            'convention',
            'architecture',
            'decision',
            'knowledge',
        ],
    },
    reviewer: {
        read: [
            ['ticket.md'],
            ['plan.md', ['Outcome', 'Acceptance criteria', 'Steps']],
        ],
        types: [
            'convention',
            'decision',
            'pitfall',
            'architecture',
            'knowledge',
        ],
    },
    tester: {
        read: [
            ['ticket.md'],
            ['plan.md', ['Acceptance criteria', 'Steps', 'Verification']],
        ],
        types: [
            'pitfall',
            'knowledge',
            'convention',
            'architecture',
            'decision',
        ],
    },
    'product-owner': PRODUCT,
    'product-manager': PRODUCT,
    writer: {
        read: [['ticket.md'], ['plan.md', ['Outcome', 'Steps']]],
        types: [
            'pitfall',
            'convention',
            'architecture',
            'decision',
            'knowledge',
        ],
    },
    editor: {
        read: [
            ['ticket.md'],
            ['plan.md', ['Outcome', 'Acceptance criteria', 'Steps']],
        ],
        types: [
            'convention',
            'decision',
            'pitfall',
            'architecture',
            'knowledge',
        ],
    },
};
const DISPATCHER = {
    read: [['brief.md'], ['ticket.md'], ['plan.md', ['Outcome']]],
    types: [],
};
const DEFAULT = {
    read: [
        ['brief.md'],
        ['ticket.md'],
        ['plan.md', ['Outcome', 'Acceptance criteria', 'Design']],
    ],
    types: ['decision', 'convention', 'architecture', 'pitfall', 'knowledge'],
};
// Common English and code words that would match most records without saying what a task is about.
const STOPWORDS = new Set(
    `the and for with that this from into are was were has have not but you your
    its all any can each how what when which who why will would should could been
    being than then them they their there these those also only more most must may
    such via per out our over under own off onto upon about after before while
    where here just very much many some other same does did done yes now new get
    got let use used using add make need set show take keep give see like way
    change src lib`
        .split(/\s+/)
        .filter((w) => w !== ''),
);
const DEFAULTS = { limit: 30, budget: 3000, moduleDepth: 2 };
const RANGES = { limit: [1, 200], budget: [500, 6000], moduleDepth: [1, 5] };
const SETTINGS = new Map([
    ['memory limit', 'limit'],
    ['memory budget', 'budget'],
    ['module depth', 'moduleDepth'],
]);
const RUNS = '.shield/runs';
const MAX_RUN_FILE = 200_000;
const MAX_LISTED_WORDS = 5;
const MAX_FIRST_PATHS = 5;
const SPAN = /`([^`\n]+)`/g;
const EXTENSION = /\.[A-Za-z0-9]{1,8}$/;
// Files a run folder holds, which name the run's own notes rather than the project's code.
const RUN_FILE =
    /^(?:brief|ticket|plan(?:-v\d+)?|design|ia|ux|seo|summary|(?:answers|develop|escalate|review|test|acceptance)-\d+|memory-[a-z-]+)\.md$/;
const RUN_LOG = /^logs\/[a-z-]+-\d+-\d+\.log$/;
// Long plans give hundreds of keywords; only the most used decide the order.
const MAIN_WORDS = 50;
// A main word in the titles, summaries or tags of at most 1 in RARE_SHARE active records, and at least RARE_MIN, is a key word.
const RARE_SHARE = 20;
const RARE_MIN = 2;

const fold = (word) =>
    word.endsWith('ies')
        ? `${word.slice(0, -3)}y`
        : word.endsWith('s') && !/(?:ss|us|is)$/.test(word)
          ? word.slice(0, -1)
          : word;

/** The words matching compares: lowercase, without stopwords, short or all-digit words, and with plurals folded. */
function words(text) {
    const out = [];
    for (const raw of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
        const word = fold(raw);
        if (
            raw.length < 3 ||
            /^\p{N}+$/u.test(raw) ||
            STOPWORDS.has(raw) ||
            STOPWORDS.has(word)
        )
            continue;
        out.push(word);
    }
    return out;
}

const unique = (items) => [...new Set(items)];

/** A path's first folders, not counting a final segment with an extension; undefined at the root. */
function moduleOf(path, depth) {
    const parts = path.split('/').filter((p) => p !== '');
    if (parts.length > 0 && /[^.]\.[A-Za-z0-9]{1,8}$/.test(parts.at(-1)))
        parts.pop();
    return parts.length === 0 ? undefined : parts.slice(0, depth).join('/');
}

const unsafePath = (path) =>
    /^([/\\~]|[A-Za-z]:)/.test(path) || path.includes('..');

/** Relative paths written in backticks, without a trailing :line or :line-line. */
function taskPaths(text) {
    const out = [];
    for (const [, inner] of text.matchAll(SPAN)) {
        const bare = inner.replace(/:\d+(?:-\d+)?$/, '');
        if (!/^[A-Za-z0-9_./@-]+$/.test(bare)) continue;
        if (!bare.includes('/') && !EXTENSION.test(bare)) continue;
        if (bare.startsWith('-') || unsafePath(bare) || bare.includes('://'))
            continue;
        const path = withoutDot(bare);
        if (
            path === '' ||
            (!path.includes('/') && RUN_FILE.test(path)) ||
            `${path}/`.startsWith('.shield/') ||
            RUN_LOG.test(path)
        )
            continue;
        out.push(path);
    }
    return out;
}

/** The named ## sections of a Markdown file, or all of it when it has none of them. */
function sections(text, names) {
    if (names === undefined) return text;
    const wanted = new Set(names.map((n) => n.toLowerCase()));
    const lines = text.split('\n');
    const code = codeLines(lines);
    const kept = [];
    let keep = false;
    let found = false;
    lines.forEach((line, i) => {
        const head = code[i] ? null : /^##[ \t]+(.+?)[ \t]*$/.exec(line);
        if (head !== null) {
            keep = wanted.has(head[1].replace(/[ \t]+#+$/, '').toLowerCase());
            found ||= keep;
        }
        if (keep) kept.push(line);
    });
    return found ? kept.join('\n') : text;
}

/** A regular file's first bytes as text, never through a symlink, without a character the cut split. */
function readStart(path, max) {
    const bytes = readBytes(path, max);
    if (bytes === undefined) return undefined;
    const text = bytes.toString('utf8');
    return normalise(
        bytes.length === max ? text.replace(/\uFFFD+$/, '') : text,
    );
}

/** The run folder, as a path from the project root, after checking it is a real folder directly inside .shield/runs. */
function runFolder(arg) {
    const refused = new Failure(
        `refused: ${oneLine(arg, 80)} isn't a run folder`,
    );
    const runs = resolve(RUNS);
    const target = resolve(arg);
    if (dirname(target) !== runs) {
        let same = false;
        try {
            same = realpathSync(dirname(target)) === realpathSync(runs);
        } catch {}
        if (!same) throw refused;
    }
    const folder = `${RUNS}/${basename(target)}`;
    for (const path of ['.shield', RUNS, folder])
        if (!realFolder(path)) throw refused;
    return folder;
}

/** The paths, keywords and main words the strategy takes from a run folder, and the files they came from. */
function runContext(folder, strategy) {
    const files = [];
    const texts = [];
    for (const [name, names] of strategy.read) {
        const text = readStart(`${folder}/${name}`, MAX_RUN_FILE);
        if (text === undefined) continue;
        files.push(name);
        texts.push(sections(text, names));
    }
    const text = texts.join('\n');
    const prose = text
        .split('\n')
        .filter((l) => !/^[ \t]{0,3}#/.test(l))
        .join('\n');
    const uses = new Map();
    for (const word of words(prose)) uses.set(word, (uses.get(word) ?? 0) + 1);
    const keywords = [...uses.keys()];
    const main =
        keywords.length > MAIN_WORDS
            ? [...keywords]
                  .sort((a, b) => uses.get(b) - uses.get(a))
                  .slice(0, MAIN_WORDS)
            : keywords;
    return { files, paths: taskPaths(text), keywords, main };
}

const whole = (text, [min, max]) =>
    /^\d+$/.test(text) && Number(text) >= min && Number(text) <= max
        ? Number(text)
        : undefined;

/** The limits from .memory/workflow.md's ## Memory section, with a note for each line that can't be used. */
function settings() {
    const chosen = { ...DEFAULTS };
    const notes = [];
    const text = readRegular('.memory/workflow.md');
    if (text === undefined) return { ...chosen, notes };
    const lines = text.split('\n');
    const code = codeLines(lines);
    let inside = false;
    lines.forEach((line, i) => {
        if (code[i]) return;
        const head = /^##[ \t]+(.+?)[ \t]*$/.exec(line);
        if (head !== null) {
            inside = head[1].toLowerCase() === 'memory';
            return;
        }
        const setting = /^[ \t]*[-*][ \t]+([A-Za-z ]+?)[ \t]*:(.*)$/.exec(line);
        if (!inside || setting === null) return;
        const key = SETTINGS.get(setting[1].toLowerCase());
        if (key === undefined) return;
        const given = whole(
            setting[2].replace(/<!--.*?-->/g, '').trim(),
            RANGES[key],
        );
        if (given === undefined)
            notes.push(
                `Ignored .memory/workflow.md "${oneLine(line, 80)}"; using ${DEFAULTS[key]}`,
            );
        else chosen[key] = given;
    });
    return { ...chosen, notes };
}

const RECALL_OPTIONS = [
    '--role',
    '--run',
    '--path',
    '--query',
    '--limit',
    '--budget',
];
const SEARCH_OPTIONS = ['--path', '--type', '--tag', '--limit', '--budget'];

function retrievalOptions(args, command) {
    const chosen = { paths: [], query: [], words: [] };
    const named = command === 'recall' ? RECALL_OPTIONS : SEARCH_OPTIONS;
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        if (command === 'search' && arg === '--all') {
            chosen.all = true;
            continue;
        }
        if (command === 'search' && !arg.startsWith('-')) {
            chosen.words.push(arg);
            continue;
        }
        if (!named.includes(arg))
            throw new Usage(
                `${arg.startsWith('-') ? 'unknown option' : 'unexpected'} ${oneLine(arg, 60)}`,
            );
        const given = args[i + 1];
        if (given === undefined || given === '')
            throw new Usage(`${arg} needs a value`);
        i += 1;
        if (arg === '--role') {
            const role = given.trim().toLowerCase().replace(/\s+/g, '-');
            if (!ID.test(role))
                throw new Usage(
                    '--role must be a role id: letters and digits, with words joined by hyphens',
                );
            chosen.role = role;
            chosen.fallback = !Object.hasOwn(STRATEGIES, role);
        } else if (arg === '--path') {
            if (unsafePath(given))
                throw new Usage('--path must be a relative path without ..');
            chosen.paths.push(withoutDot(given));
        } else if (arg === '--limit' || arg === '--budget') {
            const key = arg.slice(2);
            const [min, max] = RANGES[key];
            chosen[key] = whole(given, RANGES[key]);
            if (chosen[key] === undefined)
                throw new Usage(
                    `${arg} is a whole number from ${min} to ${max}`,
                );
        } else if (arg === '--type') {
            if (!TYPES.includes(given))
                throw new Usage(`--type is one of ${TYPES.join(', ')}`);
            chosen.type = given;
        } else if (arg === '--query') chosen.query.push(given);
        else chosen[arg.slice(2)] = given;
    }
    if (
        command === 'search' &&
        chosen.words.length === 0 &&
        chosen.paths.length === 0 &&
        chosen.tag === undefined &&
        chosen.type === undefined
    )
        throw new Usage('search needs words, --path, --tag or --type');
    return chosen;
}

/** A record's text after its frontmatter, without HTML comments. */
const bodyText = (text) => {
    const lines = text.split('\n');
    const end = lines.findIndex((l, i) => i > 0 && l.trimEnd() === '---');
    return lines
        .slice(end + 1)
        .join('\n')
        .replace(/<!--[\s\S]*?-->/g, ' ');
};

const listed = (items) =>
    items.length > MAX_LISTED_WORDS
        ? `${items.slice(0, MAX_LISTED_WORDS).join(', ')} and ${items.length - MAX_LISTED_WORDS} more`
        : items.join(', ');

/** What a record matches in the task: its group (0 path, 1 module, 2 words, 3 body), the distinct key words and keywords, and the why text. */
function match(record, task) {
    const applies = many(record.fields, 'applies_to').map(withoutDot);
    const paths = applies.filter((a) =>
        task.paths.some((p) => within(a, p) || within(p, a)),
    );
    const modules =
        paths.length > 0
            ? []
            : unique(
                  applies
                      .map((a) => moduleOf(a, task.depth))
                      .filter(
                          (m) => m !== undefined && task.modules.includes(m),
                      ),
              );
    const own = new Set(
        words(
            `${one(record.fields, 'title')} ${one(record.fields, 'summary')}`,
        ),
    );
    const tags = many(record.fields, 'tags');
    const tagWords = new Set(tags.flatMap(words));
    const said = task.keywords.filter((k) => own.has(k));
    const tagged = task.keywords.filter((k) => !own.has(k) && tagWords.has(k));
    const body =
        task.bodyKeywords.length === 0
            ? new Set()
            : new Set(words(bodyText(record.text ?? '')));
    const inBody = task.bodyKeywords.filter(
        (k) => !own.has(k) && !tagWords.has(k) && body.has(k),
    );
    const group =
        paths.length > 0
            ? 0
            : modules.length > 0
              ? 1
              : said.length > 0 || tagged.length > 0
                ? 2
                : inBody.length > 0
                  ? 3
                  : undefined;
    if (group === undefined) return undefined;
    const isKey = task.isKey ?? (() => false);
    const hit = unique([...said, ...tagged, ...inBody]);
    const key = hit.filter(isKey);
    const plain = (found) => found.filter((k) => !isKey(k));
    const taggedBy = tags.filter((t) =>
        words(t).some((w) => plain(tagged).includes(w)),
    );
    const why = [
        ...(paths.length > 0 ? [`path ${listed(paths)}`] : []),
        ...(modules.length > 0 ? [`module ${listed(modules)}`] : []),
        ...(key.length > 0 ? [`key ${listed(key)}`] : []),
        ...(plain(said).length > 0 ? [`words ${listed(plain(said))}`] : []),
        ...(taggedBy.length > 0 ? [`tag ${listed(taggedBy)}`] : []),
        ...(plain(inBody).length > 0 ? [`body ${listed(plain(inBody))}`] : []),
        ...(group >= 2 && applies.length > 0
            ? [`scoped to ${listed(applies)}`]
            : []),
    ];
    return {
        record,
        group,
        key: key.length,
        distinct: hit.length,
        why: why.join('; '),
    };
}

/** Which words count as key: main words in the titles, summaries or tags of few active records. */
function keyWords(active, main) {
    const seen = new Map();
    for (const r of active)
        for (const word of new Set(
            words(
                [
                    one(r.fields, 'title'),
                    one(r.fields, 'summary'),
                    ...many(r.fields, 'tags'),
                ].join(' '),
            ),
        ))
            seen.set(word, (seen.get(word) ?? 0) + 1);
    const most = Math.max(RARE_MIN, Math.floor(active.length / RARE_SHARE));
    return (word) => main.has(word) && (seen.get(word) ?? 0) <= most;
}

const ranked = (types) => (a, b) =>
    a.group - b.group ||
    rank(a.record) - rank(b.record) ||
    b.key - a.key ||
    b.distinct - a.distinct ||
    (types.length === 0
        ? 0
        : types.indexOf(one(a.record.fields, 'type')) -
          types.indexOf(one(b.record.fields, 'type'))) ||
    byUpdated(a.record, b.record) ||
    byStem(a.record, b.record);

const tokens = (bytes) => Math.ceil(bytes / 4);

/** The Matched rows that fit the limit and the budget, the ids of the rest, and the rows' bytes. */
function matchedRows(found, limit, budget) {
    const rows = [];
    let used = 0;
    for (const f of found) {
        if (rows.length === limit) break;
        const line = `${row(f.record)}\t${oneLine(f.why, 300)}`;
        const bytes = Buffer.byteLength(line) + 1;
        if (tokens(used + bytes) > budget) break;
        rows.push(line);
        used += bytes;
    }
    return {
        lines: rows.length > 0 ? [`${HEADER}\twhy`, ...rows] : [],
        cut: found.slice(rows.length).map((f) => f.record.stem),
        used,
    };
}

const MORE_MATCHED = 'More matched (get them, or raise --limit or --budget): ';
const moreMatched = (n) => `${n} more matched; raise --limit or --budget`;

/** A line naming the ids in room bytes: all of them, the first few and a count of the rest, or undefined when not one fits. */
function namedIds(prefix, ids, room, suffix = '') {
    const all = `${prefix}${ids.join(', ')}`;
    if (size([all]) <= room) return all;
    let bytes = Buffer.byteLength(prefix) + 1;
    let fits = 0;
    for (let k = 1; k < ids.length; k += 1) {
        bytes += Buffer.byteLength(ids[k - 1]) + (k > 1 ? 2 : 0);
        if (
            bytes + Buffer.byteLength(` and ${ids.length - k} more${suffix}`) >
            room
        )
            break;
        fits = k;
    }
    return fits === 0
        ? undefined
        : `${prefix}${ids.slice(0, fits).join(', ')} and ${ids.length - fits} more${suffix}`;
}

/** A note naming the words given that matching leaves out, or none. */
function ignoredWords(given) {
    const left = unique(
        given
            .join(' ')
            .toLowerCase()
            .split(/[^\p{L}\p{N}]+/u)
            .filter((w) => w !== '' && words(w).length === 0),
    );
    return left.length === 0
        ? []
        : [
              `Ignored words (too common, too short or numbers): ${oneLine(left.join(', '), 200)}`,
          ];
}

function recall(args) {
    const chosen = retrievalOptions(args, 'recall');
    const strategy =
        chosen.role === undefined
            ? DISPATCHER
            : chosen.fallback
              ? DEFAULT
              : STRATEGIES[chosen.role];
    const limits = settings();
    const limit = chosen.limit ?? limits.limit;
    const budget = chosen.budget ?? limits.budget;
    const depth = limits.moduleDepth;
    const context =
        chosen.run === undefined
            ? { files: [], paths: [], keywords: [], main: [] }
            : runContext(runFolder(chosen.run), strategy);
    const query = words(chosen.query.join(' '));
    const paths = unique([...context.paths, ...chosen.paths]);
    const keywords = unique([...context.keywords, ...query]);
    const task = {
        paths,
        modules: unique(
            paths.map((p) => moduleOf(p, depth)).filter((m) => m !== undefined),
        ),
        depth,
        keywords,
        bodyKeywords: unique(query),
    };
    const sources = [
        ...context.files,
        ...(chosen.paths.length > 0 ? ['--path'] : []),
        ...(chosen.query.length > 0 ? ['--query'] : []),
    ];
    const first = `Memory for ${chosen.role ?? 'the Dispatcher'}${
        chosen.fallback ? ' (default strategy)' : ''
    }: ${paths.length} paths${
        paths.length > 0
            ? ` (${paths
                  .slice(0, MAX_FIRST_PATHS)
                  .map((p) => oneLine(p, 100))
                  .join(', ')}${paths.length > MAX_FIRST_PATHS ? ', …' : ''})`
            : ''
    }, ${keywords.length} keywords${
        context.keywords.length > MAIN_WORDS
            ? ` (the ${MAIN_WORDS} most used are main)`
            : ''
    } from ${sources.length > 0 ? sources.join(', ') : 'none'}; module depth ${depth}, limit ${limit}, budget ${budget} tokens`;

    const all = readRecords();
    const active = all
        .filter(readable)
        .filter((r) => one(r.fields, 'status') === 'active');
    const head = [first, ...limits.notes, ...ignoredWords(chosen.query)];
    if (active.length === 0)
        return { out: [...head, 'No records.', ...footers(all)] };
    task.isKey = keyWords(active, new Set([...context.main, ...query]));

    const critical = active.filter(
        (r) => one(r.fields, 'priority') === 'critical',
    );
    const applies = (r) => {
        if (paths.length === 0 || many(r.fields, 'applies_to').length === 0)
            return true;
        const hit = match(r, { ...task, keywords: [], bodyKeywords: [] });
        return hit !== undefined;
    };
    const mustFollow = critical.filter(applies).sort(byImportance);
    const elsewhere = critical.filter((r) => !applies(r)).sort(byImportance);
    const others = active.filter(
        (r) => one(r.fields, 'priority') !== 'critical',
    );
    const hits = others
        .map((r) => match(r, task))
        .filter((m) => m !== undefined)
        .sort(ranked(strategy.types));
    const hitStems = new Set(hits.map((h) => h.record.stem));
    const unmatched = others
        .filter((r) => !hitStems.has(r.stem))
        .map((r) => r.stem);
    const table = matchedRows(hits, limit, budget);
    const elsewhereLines =
        elsewhere.length > 0
            ? [
                  `Critical elsewhere (get if your work reaches it): ${elsewhere
                      .map(
                          (r) =>
                              `${r.stem} (${many(r.fields, 'applies_to').map(withoutDot).join(', ')})`,
                      )
                      .join(', ')}`,
              ]
            : [];
    const matchedLine = `Matched: ${hits.length} of ${active.length} active records`;
    const footer = footers(all);
    const getNow = (ids) =>
        `Get these now (critical, too long to print here): ${ids.join(', ')}`;
    const tooLong = (id) =>
        `Longer than the room left, printed anyway (read the output in full): ${id}`;
    const notMatched = 'Not matched: ';
    const notCounted = `${unmatched.length} active records not matched; list shows them`;
    const named = [
        ...(table.cut.length > 0
            ? [`${MORE_MATCHED}${table.cut.join(', ')}`]
            : []),
        ...(unmatched.length > 0
            ? [`${notMatched}${unmatched.join(', ')}`]
            : []),
    ];
    const counted = [
        ...(table.cut.length > 0 ? [moreMatched(table.cut.length)] : []),
        ...(unmatched.length > 0 ? [notCounted] : []),
    ];
    // The id lines keep at least the room they had when they shared the rows' budget, and always room for their counts.
    const idsReserve = Math.max(
        size(counted),
        Math.min(size(named), Math.max(0, budget * 4 - table.used)),
    );
    // What the critical records can take so the whole output stays within what a shell tool returns in full.
    const cap =
        MAX_LIST -
        size([
            ...head,
            ...elsewhereLines,
            matchedLine,
            ...table.lines,
            ...footer,
            getNow(mustFollow.map((r) => r.stem)),
            tooLong(mustFollow[0]?.stem ?? ''),
        ]) -
        idsReserve -
        MUST_FOLLOW_HEADER;
    const printed = [];
    const later = [];
    let printedBytes = 0;
    for (const r of mustFollow) {
        const text = `==> ${r.path} <==\n${capped(r.text)}`;
        const bytes = Buffer.byteLength(text) + 1;
        if (printed.length > 0 && printedBytes + bytes > cap)
            later.push(r.stem);
        else {
            printed.push(text);
            printedBytes += bytes;
        }
    }
    const full = printed.join('\n');
    const over = printed.length > 0 && printedBytes > cap;
    const before = [
        ...head,
        `Must follow (critical): ${mustFollow.length} records, about ${tokens(Buffer.byteLength(full))} tokens`,
        ...(later.length > 0 ? [getNow(later)] : []),
        ...(over ? [tooLong(mustFollow[0].stem)] : []),
        ...(full === '' ? [] : [full.replace(/\n$/, '')]),
        ...elsewhereLines,
        matchedLine,
        ...table.lines,
    ];
    // Past the cap already through one long critical record, the id lines still get their reserve.
    let room = MAX_LIST - size(before) - size(footer);
    if (over) room = Math.max(idsReserve, room);
    const more =
        table.cut.length === 0
            ? []
            : [
                  namedIds(
                      MORE_MATCHED,
                      table.cut,
                      room -
                          (unmatched.length > 0
                              ? Math.min(
                                    size([notCounted]),
                                    size([
                                        `${notMatched}${unmatched.join(', ')}`,
                                    ]),
                                )
                              : 0),
                  ) ?? moreMatched(table.cut.length),
              ];
    room -= size(more);
    const not =
        unmatched.length === 0
            ? []
            : [
                  namedIds(notMatched, unmatched, room, '; list shows them') ??
                      notCounted,
              ];
    return { out: [...before, ...more, ...not, ...footer] };
}

function search(args) {
    const chosen = retrievalOptions(args, 'search');
    const limits = settings();
    const limit = chosen.limit ?? limits.limit;
    const budget = chosen.budget ?? limits.budget;
    const depth = limits.moduleDepth;
    const keywords = unique(words(chosen.words.join(' ')));
    const paths = unique(chosen.paths);
    const all = readRecords();
    const task = {
        paths,
        modules: unique(
            paths.map((p) => moduleOf(p, depth)).filter((m) => m !== undefined),
        ),
        depth,
        keywords,
        bodyKeywords: keywords,
        isKey: keyWords(
            all
                .filter(readable)
                .filter((r) => one(r.fields, 'status') === 'active'),
            new Set(keywords),
        ),
    };
    const pool = all
        .filter(readable)
        .filter(
            (r) => chosen.all === true || one(r.fields, 'status') === 'active',
        );
    const filters = [
        ...(chosen.type === undefined ? [] : [`type ${chosen.type}`]),
        ...(chosen.tag === undefined ? [] : [`tag ${chosen.tag}`]),
    ];
    const searched = chosen.words.length > 0 || paths.length > 0;
    const hits = pool
        .filter(
            (r) =>
                (chosen.type === undefined ||
                    one(r.fields, 'type') === chosen.type) &&
                (chosen.tag === undefined ||
                    many(r.fields, 'tags').includes(chosen.tag)),
        )
        .map((r) =>
            searched
                ? match(r, task)
                : {
                      record: r,
                      group: 0,
                      key: 0,
                      distinct: 0,
                      why: filters.join('; '),
                  },
        )
        .filter((m) => m !== undefined)
        .sort(ranked([]));
    const kind = chosen.all === true ? 'records' : 'active records';
    const table = matchedRows(hits, limit, budget);
    const before = [
        ...ignoredWords(chosen.words),
        ...limits.notes,
        `Matched: ${hits.length} of ${pool.length} ${kind}`,
        ...table.lines,
    ];
    const after = [
        ...footers(all),
        `${pool.length - hits.length} other ${kind} not matched`,
    ];
    const more =
        table.cut.length === 0
            ? []
            : [
                  namedIds(
                      MORE_MATCHED,
                      table.cut,
                      MAX_LIST - size(before) - size(after),
                  ) ?? moreMatched(table.cut.length),
              ];
    return { out: [...before, ...more, ...after] };
}

const SECTIONS = [
    'Decision',
    'Context',
    'Alternatives considered',
    'Consequences',
    'Revisit when',
    'Symptom',
    'Cause',
    'How to avoid it',
    'How to check',
];
const SUMMARY_FROM = {
    decision: ['Decision'],
    pitfall: ['How to avoid it', 'Symptom'],
};
const MAX_SLUG = 60;
const FENCE = /^[ \t]*(`{3,}|~{3,})/;
const HEADING = /^(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/;
const DATE_LIKE = /^(?:\d+[/.-]\d+[/.-]\d+|DD\/MM\/YYYY|YYYY-MM-DD)/;
const SEPARATOR = /^(?:[ \t]*:|[ \t]+[-\u{2013}\u{2014}](?=[ \t]|$))[ \t]*/u;
const FIELD = /^ ?[-*+][ \t]+\*\*([^*]+?)(?:\*\*:|:\*\*)[ \t]*(.*)$/;

function splitLines(bytes) {
    const lines = [];
    let start = 0;
    for (let i = 0; i < bytes.length; i += 1) {
        if (bytes[i] !== 0x0a && bytes[i] !== 0x0d) continue;
        const end = bytes[i] === 0x0d && bytes[i + 1] === 0x0a ? i + 2 : i + 1;
        lines.push({
            bytes: bytes.subarray(start, end),
            text: bytes.subarray(start, i).toString('utf8'),
        });
        start = end;
        i = end - 1;
    }
    if (start < bytes.length)
        lines.push({
            bytes: bytes.subarray(start),
            text: bytes.subarray(start).toString('utf8'),
        });
    if (lines.length > 0)
        lines[0].text = lines[0].text.replace(/^\u{FEFF}/u, '');
    return lines;
}

function codeLines(texts) {
    let open = '';
    return texts.map((text) => {
        const fence = FENCE.exec(text)?.[1];
        if (open === '') {
            if (fence === undefined) return false;
            open = fence;
            return true;
        }
        if (
            fence !== undefined &&
            fence[0] === open[0] &&
            fence.length >= open.length &&
            text.trim() === fence
        )
            open = '';
        return true;
    });
}

function heading(text) {
    const match = HEADING.exec(text);
    if (match === null) return undefined;
    return {
        level: match[1].length,
        text: (match[2] ?? '').replace(/(?:^|[ \t]+)#+$/, '').trim(),
    };
}

function realDate(like) {
    const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(like);
    const pad = (n) => n.padStart(2, '0');
    const iso = dmy === null ? like : `${dmy[3]}-${pad(dmy[2])}-${pad(dmy[1])}`;
    return isDate(iso) ? iso : undefined;
}

function localToday() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const blankEnds = (lines) => {
    const first = lines.findIndex((l) => l.trim() !== '');
    if (first === -1) return [];
    const last = lines.findLastIndex((l) => l.trim() !== '');
    return lines.slice(first, last + 1);
};

function dedent(lines) {
    const indents = lines
        .filter((l) => l.trim() !== '')
        .map((l) => /^[ \t]*/.exec(l)[0].length);
    const common = indents.length === 0 ? 0 : Math.min(...indents);
    return lines.map((l) => l.slice(common));
}

function content(texts, code) {
    const prose = [];
    const fields = [];
    for (let i = 0; i < texts.length; i += 1) {
        const field = code[i] ? null : FIELD.exec(texts[i]);
        if (field !== null && field[1].trim() !== '') {
            const label = field[1].trim();
            fields.push({
                label:
                    SECTIONS.find(
                        (s) => s.toLowerCase() === label.toLowerCase(),
                    ) ?? label,
                first: field[2],
                rest: [],
            });
        } else if (fields.length === 0) prose.push(texts[i]);
        else fields.at(-1).rest.push(texts[i]);
    }
    return {
        prose: blankEnds(prose).join('\n'),
        sections: fields
            .map((f) => ({
                label: f.label,
                text: blankEnds([f.first, ...dedent(f.rest)]).join('\n'),
            }))
            .filter((s) => s.text !== ''),
    };
}

function cleanSummary(text) {
    return text
        .split('\n')
        .filter((l) => !FENCE.test(l))
        .map((l) => l.trim().replace(/^(?:[-*+]|\d+[.)])[ \t]+/, ''))
        .join(' ')
        .replaceAll('**', '')
        .replace(/\s+/g, ' ')
        .replace(/[\p{Cc}\p{Cf}]/gu, '')
        .replace(/ {2,}/g, ' ')
        .trim();
}

function summarise(type, sections, prose, title) {
    const preferred = (SUMMARY_FROM[type] ?? []).flatMap((label) =>
        sections.filter((s) => s.label === label).map((s) => s.text),
    );
    for (const source of [
        ...preferred,
        ...sections.map((s) => s.text),
        prose,
        title,
    ]) {
        const text = cleanSummary(source);
        if (text === '') continue;
        const points = [...text];
        if (points.length <= MAX_SUMMARY) return text;
        const head = points.slice(0, MAX_SUMMARY - 1).join('');
        const space = head.lastIndexOf(' ');
        return `${space > 0 ? head.slice(0, space) : head}…`;
    }
    return '';
}

function slug(title) {
    const base = title
        .normalize('NFKD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/['\u{2019}]/gu, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    if (base.length <= MAX_SLUG || base[MAX_SLUG] === '-')
        return base.slice(0, MAX_SLUG);
    const cut = base.slice(0, MAX_SLUG);
    const dash = cut.lastIndexOf('-');
    return dash > 0 ? cut.slice(0, dash) : cut;
}

const quoted = (text) => `"${text.replace(/[\\"]/g, (c) => `\\${c}`)}"`;

function recordBody(title, prose, sections) {
    return `${[
        `# ${title}`,
        ...(prose === '' ? [] : [prose]),
        ...sections.map((s) => `## ${s.label}\n\n${s.text}`),
    ].join('\n\n')}\n`;
}

const bodyOf = (text) => {
    const lines = text.split('\n');
    const end = lines.findIndex((l, i) => i > 0 && l.trimEnd() === '---');
    return end === -1 ? undefined : lines.slice(end + 2).join('\n');
};

function recordText({ id, type, title, summary, date, body }) {
    const front = [
        '---',
        'schema_version: 1',
        `id: ${id}`,
        `type: ${type}`,
        `title: ${quoted(title)}`,
        `aliases: [${quoted(title)}]`,
        `summary: ${quoted(summary)}`,
        'status: active',
        'priority: normal',
        `created: ${date}`,
        `updated: ${date}`,
        'last_verified:',
        'tags: []',
        'applies_to: []',
        'related: []',
        'supersedes: []',
        'superseded_by:',
        '---',
    ];
    return `${front.join('\n')}\n\n${body}`;
}

function taken(path) {
    try {
        lstatSync(path);
        return true;
    } catch (e) {
        return e?.code !== 'ENOENT';
    }
}

const realFolder = (path) => {
    try {
        return lstatSync(path).isDirectory();
    } catch {
        return false;
    }
};

function planLog(log, bytes, state) {
    const lines = splitLines(bytes);
    const texts = lines.map((l) => l.text);
    const code = codeLines(texts);
    const heads = texts.map((t, i) => (code[i] ? undefined : heading(t)));
    const starts = (h) =>
        h !== undefined &&
        (h.level === 3 || (h.level === 2 && DATE_LIKE.test(h.text)));
    const shipped = (i) => log.shipped.includes(texts[i].trim());
    const text = (i) => texts[i].trim() !== '' && !shipped(i);

    const entries = [];
    const outside = [];
    let run = [];
    for (let i = 0; i < texts.length;) {
        if (!starts(heads[i])) {
            if (text(i)) run.push(i);
            i += 1;
            continue;
        }
        if (run.length > 0) outside.push(run);
        run = [];
        let end = i + 1;
        while (end < texts.length && !(heads[end]?.level <= 3)) end += 1;
        entries.push({ start: i, end });
        i = end;
    }
    if (run.length > 0) outside.push(run);

    const pending = [];
    const items = outside.map((found) => ({
        kind: 'text',
        line: found[0] + 1,
        last: found.at(-1) + 1,
    }));
    for (const { start, end } of entries) {
        const under = [];
        for (let i = start + 1; i < end; i += 1) under.push(i);
        if (shipped(start) && under.every((i) => !text(i) || shipped(i)))
            continue;
        const keep = (reason) =>
            items.push({
                kind: 'keep',
                line: start + 1,
                heading: texts[start].trim(),
                reason,
            });
        const { text: written } = heads[start];
        const like = DATE_LIKE.exec(written)?.[0];
        let date = state.today;
        let rest = written;
        if (like !== undefined) {
            date = realDate(like);
            if (date === undefined) {
                keep('not a real date');
                continue;
            }
            rest = written.slice(like.length);
            const separator = SEPARATOR.exec(rest);
            if (separator === null && rest.trim() !== '') {
                keep('no separator after the date');
                continue;
            }
            rest = separator === null ? '' : rest.slice(separator[0].length);
        }
        const title = rest.trim();
        if (title === '') {
            keep('no title');
            continue;
        }
        const { prose, sections } = content(
            under.map((i) => texts[i]),
            under.map((i) => code[i]),
        );
        if (prose === '' && sections.length === 0) {
            keep('nothing under the heading');
            continue;
        }
        pending.push({
            line: start + 1,
            start,
            end,
            title,
            date,
            dated: like !== undefined,
            prose,
            sections,
            body: recordBody(title, prose, sections),
        });
    }
    return { log, lines, items, pending, outsideText: outside.length > 0 };
}

/** Marks the entries an earlier run already wrote, dated ones first, so an entry with no date can't take a dated entry's record. */
function matchRecorded(plans, state) {
    const all = plans.flatMap((plan) =>
        (plan.pending ?? []).map((entry) => ({ type: plan.log.type, entry })),
    );
    for (const dated of [true, false])
        for (const { type, entry } of all) {
            if (entry.dated !== dated) continue;
            // A dateless entry took today's date, so a rerun on another day matches on the title alone.
            const key = [type, entry.title, ...(dated ? [entry.date] : [])];
            // Only a record this script wrote from the same entry counts, so no unrelated or edited record removes the entry's text.
            entry.recorded = (state.existing.get(key.join('\n')) ?? []).find(
                (r) => !state.claimed.has(r.path) && r.body === entry.body,
            )?.path;
            if (entry.recorded !== undefined) state.claimed.add(entry.recorded);
        }
}

function placeEntries(plan, state) {
    const { log, items } = plan;
    for (const entry of plan.pending) {
        const { line, start, end, title, date, body } = entry;
        if (entry.recorded !== undefined) {
            items.push({
                kind: 'already',
                line,
                start,
                end,
                path: entry.recorded,
                title,
            });
            continue;
        }
        const base = slug(title) || `${log.type}-${date}`;
        let id = base;
        for (let n = 2; state.given.has(id) || state.isTaken(id); n += 1)
            id = `${base}-${n}`;
        const summary = summarise(log.type, entry.sections, entry.prose, title);
        const path = `${RECORDS}/${id}.md`;
        const record = recordText({
            id,
            type: log.type,
            title,
            summary,
            date,
            body,
        });
        const candidate = toRecord(id, path, normalise(record));
        const found = problems(candidate, state.byStem);
        if (found.length > 0) {
            items.push({
                kind: 'keep',
                line,
                heading: plan.lines[start].text.trim(),
                reason: `would not pass check: ${found.join('; ')}`,
            });
            continue;
        }
        state.given.add(id);
        state.byStem.set(id, candidate);
        items.push({
            kind: 'move',
            line,
            start,
            end,
            id,
            path,
            record,
            title,
            summary,
            date,
            dated: entry.dated,
        });
    }
    items.sort((a, b) => a.line - b.line);
}

const moreLines = (n) => `… ${n} more lines`;

function cappedLines(lines) {
    const size = (all) =>
        all.reduce((total, l) => total + Buffer.byteLength(l) + 1, 0);
    if (size(lines) <= MAX_LIST) return lines;
    const room = MAX_LIST - size([moreLines(lines.length)]);
    const shown = [];
    let used = 0;
    for (const line of lines) {
        const bytes = Buffer.byteLength(line) + 1;
        if (used + bytes > room) break;
        shown.push(line);
        used += bytes;
    }
    return [...shown, moreLines(lines.length - shown.length)];
}

const reasonOf = (e) => oneLine(e?.code ?? e?.message ?? String(e), 80);

function report(plan, write) {
    const counts = [
        ['move', write ? 'moved' : 'to move'],
        ['already', 'already in records'],
        ['keep', write ? 'kept' : 'to keep'],
        ['failed', 'failed'],
    ]
        .map(([kind, words]) => [
            plan.items.filter((item) => item.kind === kind).length,
            words,
        ])
        .filter(([n]) => n > 0)
        .map(([n, words]) => `${n} ${words}`);
    const out = [
        `${plan.log.path}: ${counts.length > 0 ? counts.join(', ') : write ? 'nothing moved' : 'nothing to move'}`,
    ];
    for (const item of plan.items) {
        const title = oneLine(item.title ?? '');
        if (item.kind === 'move') {
            const when = item.dated ? item.date : `no date so ${item.date}`;
            out.push(
                `  ${write ? 'moved' : 'move'} ${item.path}, ${when}: ${title}`,
                `    summary: ${item.summary}`,
            );
        } else if (item.kind === 'already')
            out.push(
                `  ${write ? 'removed, already in records' : 'already in records'} ${item.path}: ${title}`,
            );
        else if (item.kind === 'keep')
            out.push(
                `  ${write ? 'kept' : 'keep'} line ${item.line}, "${oneLine(item.heading)}": ${item.reason}`,
            );
        else if (item.kind === 'failed')
            out.push(
                `  failed ${item.path}: ${item.reason}; the entry stays in its log`,
            );
        else
            out.push(
                `  ${write ? 'kept' : 'keep'} ${item.line === item.last ? `line ${item.line}` : `lines ${item.line}-${item.last}`}: text outside any entry`,
            );
    }
    if (plan.failed !== undefined)
        out.push(
            `  failed ${plan.log.path}: ${plan.failed}; the entries stay in the log`,
        );
    else
        out.push(
            `  ${write ? 'done' : 'afterwards'}: ${plan.deleted ? 'the log is deleted' : "the log keeps what can't be moved"}`,
        );
    return out;
}

const leavesNothing = (plan) =>
    !plan.outsideText &&
    plan.items.every((item) => item.kind === 'move' || item.kind === 'already');

const BOM = Buffer.from([0xef, 0xbb, 0xbf]);

function create(path, data, mode) {
    const fd = openSync(path, 'wx', mode);
    let done = false;
    try {
        // The mode given to open is narrowed by the umask; some filesystems refuse chmod, so the mode is kept only where it can be.
        if (mode !== undefined && (fstatSync(fd).mode & 0o777) !== mode)
            try {
                fchmodSync(fd, mode);
            } catch {}
        writeFileSync(fd, data);
        done = true;
    } finally {
        closeSync(fd);
        if (!done)
            try {
                unlinkSync(path);
            } catch {}
    }
}

function rewrite(plan) {
    const { path, name } = plan.log;
    if (plan.deleted) {
        unlinkSync(path);
        return;
    }
    const gone = new Set();
    for (const item of plan.items)
        if (item.kind === 'move' || item.kind === 'already')
            for (let i = item.start; i < item.end; i += 1) gone.add(i);
    if (gone.size === 0) return;
    const temp = `.memory/.${name}.shield-migrate`;
    try {
        unlinkSync(temp);
    } catch (e) {
        if (e?.code !== 'ENOENT') throw e;
    }
    const kept = plan.lines.filter((_, i) => !gone.has(i)).map((l) => l.bytes);
    if (gone.has(0) && plan.lines[0].bytes.subarray(0, 3).equals(BOM))
        kept.unshift(BOM);
    try {
        create(temp, Buffer.concat(kept), lstatSync(path).mode & 0o777);
        renameSync(temp, path);
    } catch (e) {
        try {
            unlinkSync(temp);
        } catch {}
        throw e;
    }
}

function migrate(args) {
    if (args.length > 1 || (args.length === 1 && args[0] !== '--write'))
        throw new Usage(
            args.length > 1
                ? 'migrate takes at most one option'
                : `unknown option ${oneLine(args[0], 60)}`,
        );
    const write = args.length === 1;
    const found = LOGS.flatMap((log) => {
        const path = `.memory/${log.name}`;
        let stat;
        try {
            stat = lstatSync(path);
        } catch {
            return [];
        }
        if (stat.isSymbolicLink())
            return [{ ...log, path, skipped: "it's a symbolic link" }];
        const bytes = readBytes(path);
        if (bytes === undefined) return [];
        if (!isUtf8(bytes))
            return [{ ...log, path, skipped: "it isn't UTF-8" }];
        return [{ ...log, path, bytes }];
    });
    if (found.length === 0) return { out: ['No older logs.'] };

    const records = readRecords();
    const existing = new Map();
    for (const r of records.filter((r) => r.fields !== undefined)) {
        const [type, title, created] = ['type', 'title', 'created'].map((k) =>
            one(r.fields, k),
        );
        const text = readRegular(r.path);
        const found = { path: r.path, body: text && bodyOf(text) };
        for (const key of [
            `${type}\n${title}\n${created}`,
            `${type}\n${title}`,
        ])
            existing.set(key, [...(existing.get(key) ?? []), found]);
    }
    const folder = recordsFolder();
    const state = {
        today: localToday(),
        existing,
        claimed: new Set(),
        given: new Set(),
        byStem: new Map(records.map((r) => [r.stem, r])),
        isTaken: (id) => folder && taken(`${RECORDS}/${id}.md`),
    };
    const plans = found.map((log) =>
        log.skipped === undefined ? planLog(log, log.bytes, state) : { log },
    );
    matchRecorded(plans, state);
    for (const plan of plans) {
        if (plan.items === undefined) continue;
        placeEntries(plan, state);
        plan.deleted = leavesNothing(plan);
    }

    let code = 0;
    let written = 0;
    if (write && plans.some((plan) => plan.items !== undefined)) {
        if (!realFolder('.memory') || (taken(RECORDS) && !realFolder(RECORDS)))
            throw new Failure(
                ".memory/records isn't a folder shield can write to",
            );
        const moves = plans.flatMap((plan) =>
            (plan.items ?? []).filter((item) => item.kind === 'move'),
        );
        let folderError;
        if (moves.length > 0 && !taken(RECORDS))
            try {
                mkdirSync(RECORDS);
            } catch (e) {
                folderError = reasonOf(e);
            }
        for (const item of moves) {
            try {
                if (folderError !== undefined) throw new Error(folderError);
                create(item.path, item.record);
                written += 1;
            } catch (e) {
                item.kind = 'failed';
                item.reason = folderError ?? reasonOf(e);
                code = 1;
            }
        }
        for (const plan of plans) {
            if (plan.items === undefined) continue;
            plan.deleted = leavesNothing(plan);
            try {
                rewrite(plan);
            } catch (e) {
                plan.failed = reasonOf(e);
                code = 1;
            }
        }
    }

    const out = [
        write
            ? `Wrote ${written} records.`
            : 'Dry run: nothing written. Add --write to move these entries.',
    ];
    for (const plan of plans)
        if (plan.items === undefined)
            out.push(
                `${plan.log.path}: skipped, ${plan.log.skipped}; move its entries by hand`,
            );
        else out.push(...report(plan, write));
    return { out: cappedLines(out), code };
}

function main([command, ...args]) {
    if (command === 'list') return list(args);
    if (command === 'get') return get(args);
    if (command === 'recall') return recall(args);
    if (command === 'search') return search(args);
    if (command === 'check') return check(args);
    if (command === 'migrate') return migrate(args);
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
