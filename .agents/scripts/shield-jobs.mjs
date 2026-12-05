import {
    appendFileSync,
    existsSync,
    mkdirSync,
    readFileSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

const ADVERTS = join('jobs', 'adverts');
const INDEX = join(ADVERTS, 'index.tsv');
const REPOST_DAYS = 60;
const DAY = 24 * 60 * 60 * 1000;
// Tests point these at a local server.
const REED =
    process.env.SHIELD_JOBS_REED_URL ?? 'https://www.reed.co.uk/api/1.0';
const ADZUNA =
    process.env.SHIELD_JOBS_ADZUNA_URL ?? 'https://api.adzuna.com/v1/api/jobs';

const USAGE = `Usage:
  node .agents/scripts/shield-jobs.mjs search reed|adzuna '<query parameters as JSON>'
  node .agents/scripts/shield-jobs.mjs add < adverts.json
`;

class Failure extends Error {}

const isObject = (value) =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const oneLine = (value) =>
    String(value ?? '')
        .replace(/\s+/g, ' ')
        .trim();

const ENTITIES = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    pound: '£',
    euro: '€',
    ndash: '-',
    mdash: '-',
    rsquo: "'",
    lsquo: "'",
    rdquo: '"',
    ldquo: '"',
    hellip: '...',
    bull: '-',
};

function plainText(html) {
    return String(html ?? '')
        .replace(/<\s*(br|\/p|\/div|\/li|\/h[1-6]|\/tr)\b[^>]*>/gi, '\n')
        .replace(/<\s*li\b[^>]*>/gi, '- ')
        .replace(/<[^>]*>/g, '')
        .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
        .replace(/&#x([0-9a-f]+);/gi, (_, n) =>
            String.fromCodePoint(parseInt(n, 16)),
        )
        .replace(
            /&([a-z]+);/gi,
            (all, name) => ENTITIES[name.toLowerCase()] ?? all,
        )
        .split('\n')
        .map((line) => line.replace(/[ \t ]+/g, ' ').trim())
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

function money(amount, currency) {
    const n = Number(amount);
    const shown = n.toLocaleString('en-GB', { maximumFractionDigits: 2 });
    if (currency === undefined || currency === 'GBP') return `£${shown}`;
    return `${currency} ${shown}`;
}

function pay(min, max, currency, per, estimated) {
    const amounts = [min, max]
        .filter((v) => v !== null && v !== undefined && Number(v) > 0)
        .map((v) => money(v, currency));
    if (amounts.length === 0) return 'Not given';
    const range =
        amounts.length === 2 && amounts[0] !== amounts[1]
            ? `${amounts[0]} to ${amounts[1]}`
            : amounts[0];
    return `${range}${per ? ` ${oneLine(per)}` : ''}${estimated ? ' (estimated by Adzuna)' : ''}`;
}

function isoDate(value) {
    const text = oneLine(value);
    const uk = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
    if (uk) return `${uk[3]}-${uk[2]}-${uk[1]}`;
    if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
    return text;
}

const today = () => new Date().toISOString().slice(0, 10);

const matchKey = (advert) =>
    [advert.title, advert.company, advert.location]
        .map((s) =>
            oneLine(s)
                .toLowerCase()
                .replace(/[^\p{L}\p{N}]+/gu, ' ')
                .trim(),
        )
        .join('|');

const fileName = (advert) =>
    `${advert.source}-${String(advert.id)
        .replace(/[^A-Za-z0-9_-]/g, '-')
        .slice(0, 80)}.md`;

function readIndex() {
    if (!existsSync(INDEX)) return [];
    return readFileSync(INDEX, 'utf8')
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => {
            const [source, id, found, key, file] = line.split('\t');
            return { source, id, found, key, file };
        });
}

/** The index entry this advert repeats, if any. */
function seenBefore(index, advert) {
    const sameId = index.find(
        (e) => e.source === advert.source && e.id === String(advert.id),
    );
    if (sameId) return { kind: 'seen', entry: sameId };
    const key = matchKey(advert);
    const since = Date.now() - REPOST_DAYS * DAY;
    const repost = index.find(
        (e) => e.key === key && Date.parse(e.found) >= since,
    );
    if (repost) return { kind: 'repost', entry: repost };
    return undefined;
}

function save(index, advert) {
    mkdirSync(ADVERTS, { recursive: true });
    const file = fileName(advert);
    const found = today();
    const field = (label, value) =>
        `- ${label}: ${oneLine(value) || 'Not given'}\n`;
    writeFileSync(
        join(ADVERTS, file),
        `# ${oneLine(advert.title)}\n\n` +
            field('Source', advert.source) +
            field('ID', advert.id) +
            field('URL', advert.url) +
            field('Company', advert.company) +
            field('Location', advert.location) +
            field('Pay', advert.pay) +
            field('Type', advert.type) +
            field('Posted', advert.posted) +
            field('Found', found) +
            field(
                'Full text',
                advert.fullText
                    ? 'yes'
                    : 'no, a snippet: open the URL for the rest',
            ) +
            `\n${plainText(advert.text) || 'No description given.'}\n`,
    );
    const entry = {
        source: advert.source,
        id: String(advert.id),
        found,
        key: matchKey(advert),
        file,
    };
    appendFileSync(
        INDEX,
        `${[entry.source, oneLine(entry.id), entry.found, entry.key, entry.file].join('\t')}\n`,
    );
    index.push(entry);
    return file;
}

async function getJson(url, headers, label) {
    let response;
    try {
        response = await fetch(url, {
            headers: { Accept: 'application/json', ...headers },
            signal: AbortSignal.timeout(30_000),
        });
    } catch (e) {
        throw new Failure(
            `${label}: ${e instanceof Error ? e.message : String(e)}`,
        );
    }
    if (!response.ok) throw new Failure(`${label}: HTTP ${response.status}`);
    try {
        return await response.json();
    } catch {
        throw new Failure(`${label}: the response wasn't JSON`);
    }
}

function queryOf(params, defaults) {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...defaults, ...params })) {
        if (v === null || v === undefined) continue;
        query.set(k, String(v));
    }
    return query;
}

let dotEnv;

/** A variable set in the environment wins over the same one in .env. */
function need(name, source) {
    if (dotEnv === undefined) {
        try {
            dotEnv = parseEnv(readFileSync('.env', 'utf8'));
        } catch {
            dotEnv = {};
        }
    }
    const value = process.env[name] || dotEnv[name];
    if (!value)
        throw new Failure(`${source}: not searched: set ${name} in .env`);
    return value;
}

const Sources = {
    async reed(params) {
        const key = need('REED_API_KEY', 'reed');
        const headers = {
            Authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}`,
        };
        const body = await getJson(
            `${REED}/search?${queryOf(params, { resultsToTake: 100 })}`,
            headers,
            'reed: not searched',
        );
        const results = Array.isArray(body?.results) ? body.results : [];
        return {
            adverts: results.filter(isObject).map((r) => ({
                source: 'reed',
                id: String(r.jobId ?? ''),
                url: r.jobUrl ?? `https://www.reed.co.uk/jobs/${r.jobId}`,
                title: r.jobTitle,
                company: r.employerName,
                location: r.locationName,
                pay: pay(r.minimumSalary, r.maximumSalary, r.currency),
                type: '',
                posted: isoDate(r.date),
                text: r.jobDescription,
                fullText: false,
            })),
            // The search gives a shortened description; the details call gives it all.
            async complete(advert) {
                try {
                    const d = await getJson(
                        `${REED}/jobs/${encodeURIComponent(advert.id)}`,
                        headers,
                        'reed details',
                    );
                    if (!isObject(d) || !d.jobDescription) return advert;
                    return {
                        ...advert,
                        url: d.jobUrl ?? advert.url,
                        pay: pay(
                            d.minimumSalary,
                            d.maximumSalary,
                            d.currency,
                            d.salaryType,
                        ),
                        type: [d.contractType, d.jobType]
                            .filter(Boolean)
                            .join(', '),
                        text: d.jobDescription,
                        fullText: true,
                    };
                } catch {
                    return advert;
                }
            },
        };
    },

    async adzuna(params) {
        const id = need('ADZUNA_APP_ID', 'adzuna');
        const key = need('ADZUNA_APP_KEY', 'adzuna');
        const { country = 'gb', page = 1, ...rest } = params;
        const query = queryOf(rest, { results_per_page: 50 });
        query.set('app_id', id);
        query.set('app_key', key);
        query.set('content-type', 'application/json');
        const body = await getJson(
            `${ADZUNA}/${encodeURIComponent(country)}/search/${encodeURIComponent(page)}?${query}`,
            {},
            'adzuna: not searched',
        );
        const results = Array.isArray(body?.results) ? body.results : [];
        return {
            adverts: results.filter(isObject).map((r) => ({
                source: 'adzuna',
                id: String(r.id ?? ''),
                url: r.redirect_url,
                title: r.title,
                company: r.company?.display_name,
                location: r.location?.display_name,
                pay: pay(
                    r.salary_min,
                    r.salary_max,
                    'GBP',
                    '',
                    String(r.salary_is_predicted) === '1',
                ),
                type: [r.contract_type, r.contract_time]
                    .filter(Boolean)
                    .map((t) => String(t).replace(/_/g, ' '))
                    .join(', '),
                posted: isoDate(r.created),
                text: r.description,
                fullText: false,
            })),
            complete: async (advert) => advert,
        };
    },
};

async function record(source, adverts, complete) {
    const index = readIndex();
    const counts = { found: adverts.length, new: 0, seen: 0, reposts: 0 };
    const lines = [];
    for (const given of adverts) {
        const raw = { ...given };
        for (const k of ['title', 'company', 'location'])
            raw[k] = oneLine(plainText(raw[k]));
        if (!raw.id || !raw.title) continue;
        const earlier = seenBefore(index, raw);
        if (earlier?.kind === 'seen') {
            counts.seen++;
            continue;
        }
        if (earlier?.kind === 'repost') {
            counts.reposts++;
            continue;
        }
        const advert = await complete(raw);
        const file = save(index, advert);
        counts.new++;
        lines.push(
            `new ${join(ADVERTS, file)} | ${[advert.title, advert.company, advert.location, advert.pay].map((v) => oneLine(v) || 'Not given').join(' | ')}`,
        );
    }
    lines.push(
        `${source}: ${counts.found} found, ${counts.new} new, ${counts.seen} seen before, ${counts.reposts} likely reposts`,
    );
    return lines.join('\n');
}

function parseParams(text) {
    if (text === undefined || text === '') return {};
    let params;
    try {
        params = JSON.parse(text);
    } catch {
        throw new Failure('the query parameters must be a JSON object');
    }
    if (!isObject(params))
        throw new Failure('the query parameters must be a JSON object');
    for (const [k, v] of Object.entries(params)) {
        if (!['string', 'number', 'boolean'].includes(typeof v))
            throw new Failure(
                `parameter ${k} must be a string, number or boolean`,
            );
    }
    return params;
}

function readAdded(text) {
    let given;
    try {
        given = JSON.parse(text);
    } catch {
        throw new Failure('add: stdin must be a JSON advert or a list of them');
    }
    const list = Array.isArray(given) ? given : [given];
    return list.map((a, i) => {
        if (!isObject(a))
            throw new Failure(`add: advert ${i + 1} isn't an object`);
        for (const field of ['source', 'id', 'url', 'title', 'text']) {
            if (!oneLine(a[field]))
                throw new Failure(`add: advert ${i + 1} has no ${field}`);
        }
        if (!/^[a-z0-9-]+$/.test(a.source))
            throw new Failure(
                `add: advert ${i + 1}: source must be lower-case letters, digits and hyphens`,
            );
        return {
            source: a.source,
            id: String(a.id),
            url: a.url,
            title: a.title,
            company: a.company,
            location: a.location,
            pay: a.pay || 'Not given',
            type: a.type,
            posted: isoDate(a.posted),
            text: a.text,
            fullText: true,
        };
    });
}

async function main(args) {
    const [command, source, params] = args;
    if (command === 'search' && Object.hasOwn(Sources, source ?? '')) {
        const found = await Sources[source](parseParams(params));
        return record(source, found.adverts, found.complete);
    }
    if (command === 'add' && source === undefined) {
        const adverts = readAdded(readFileSync(0, 'utf8'));
        const sources = [...new Set(adverts.map((a) => a.source))].join(', ');
        return record(sources || 'add', adverts, async (a) => a);
    }
    process.stderr.write(USAGE);
    process.exit(2);
}

try {
    process.stdout.write(`${await main(process.argv.slice(2))}\n`);
} catch (e) {
    if (!(e instanceof Failure)) throw e;
    process.stderr.write(`${e.message}\n`);
    process.exit(1);
}
