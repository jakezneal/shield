import { readFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { parseEnv } from 'node:util';
import {
    brotliDecompressSync,
    constants,
    gunzipSync,
    inflateSync,
} from 'node:zlib';

const GOOGLE_PSI = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed';
// Tests point these at a local server, skip the pause and shorten the time limit.
const PSI = process.env.SHIELD_SITE_CHECK_PSI_URL ?? GOOGLE_PSI;
const PAUSE_MS = Number(process.env.SHIELD_SITE_CHECK_PAUSE_MS ?? 1000);
// Stays under the 2-minute limit agents' shell tools commonly set.
const DEADLINE_MS = Number(
    process.env.SHIELD_SITE_CHECK_DEADLINE_MS ?? 100_000,
);

const MAX_URLS = 15;
const MAX_REDIRECTS = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_HTML = 1024 * 1024;
const MAX_TAG = 4096;
const MAX_SCRIPT_HOSTS = 20;
const MAX_COOKIES = 20;
const MAX_FAILS = 15;
const MAX_HEADER_LENGTH = 500;
const PAGE_TIMEOUT_MS = 15_000;
const SPEED_TIMEOUT_MS = 90_000;
const DAY = 24 * 60 * 60 * 1000;

const HEADERS = [
    'strict-transport-security',
    'content-security-policy',
    'x-frame-options',
    'x-content-type-options',
    'referrer-policy',
    'permissions-policy',
    'cross-origin-opener-policy',
    'server',
    'x-powered-by',
    'cache-control',
    'content-encoding',
    'content-type',
];
const SECURITY_HEADERS = HEADERS.slice(0, 7);
const CATEGORIES = ['performance', 'accessibility', 'best-practices', 'seo'];
const LAB = [
    'first-contentful-paint',
    'largest-contentful-paint',
    'total-blocking-time',
    'cumulative-layout-shift',
    'speed-index',
];
const SKIPPED_MODES = ['informative', 'manual', 'notApplicable'];

const USAGE = `Usage:
  node .agents/scripts/shield-site-check.mjs headers <url> [<url> ...]   (1 to ${MAX_URLS} URLs on one site)
  node .agents/scripts/shield-site-check.mjs speed <url> [mobile|desktop]
`;

class Failure extends Error {}
class Usage extends Error {}

const isObject = (value) =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

// Page text is untrusted: keep one printable line.
const oneLine = (value, max = Infinity) => {
    const text = String(value ?? '')
        .replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ')
        .trim();
    return text.length > max ? `${text.slice(0, max - 3)}...` : text;
};

const pause = () => new Promise((done) => setTimeout(done, PAUSE_MS));

function webUrl(text) {
    let url;
    try {
        url = new URL(text);
    } catch {
        throw new Usage();
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:')
        throw new Usage();
    if (url.username !== '' || url.password !== '') throw new Usage();
    return url;
}

const siteName = (url) => url.hostname.toLowerCase().replace(/^www\./, '');
const siteOf = (url) => ({ name: siteName(url), port: url.port });

/** Why a URL is off the site, if it is: a scheme's default port is always on it. */
function offSite(url, site) {
    if (siteName(url) !== site.name) return 'other host';
    if (url.port !== '' && url.port !== site.port) return 'other port';
    return undefined;
}

function get(url) {
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
    return new Promise((done) => {
        const started = Date.now();
        const req = send(url, {
            method: 'GET',
            agent: false,
            headers: {
                'User-Agent': 'shield-site-check',
                Accept: 'text/html,*/*;q=0.8',
                'Accept-Encoding': 'gzip, deflate, br',
            },
        });
        const timer = setTimeout(
            () =>
                req.destroy(
                    new Error(`timed out after ${PAGE_TIMEOUT_MS / 1000} s`),
                ),
            PAGE_TIMEOUT_MS,
        );
        req.on('error', (e) => {
            clearTimeout(timer);
            done({ error: e.message });
        });
        req.on('response', (res) => {
            const tls = certificate(res.socket);
            const chunks = [];
            let bytes = 0;
            let cut = false;
            const finish = () => {
                clearTimeout(timer);
                done({
                    status: res.statusCode ?? 0,
                    headers: res.headers,
                    body: Buffer.concat(chunks),
                    bytes,
                    cut,
                    ms: Date.now() - started,
                    tls,
                });
            };
            res.on('data', (chunk) => {
                if (cut) return;
                bytes += chunk.length;
                if (bytes > MAX_BYTES) {
                    cut = true;
                    chunks.push(
                        chunk.subarray(0, chunk.length - (bytes - MAX_BYTES)),
                    );
                    bytes = MAX_BYTES;
                    res.destroy();
                    finish();
                    return;
                }
                chunks.push(chunk);
            });
            res.on('end', finish);
            res.on('error', (e) => {
                if (cut) return;
                clearTimeout(timer);
                done({ error: e.message });
            });
        });
        req.end();
    });
}

function certificate(socket) {
    if (typeof socket?.getPeerCertificate !== 'function') return undefined;
    const cert = socket.getPeerCertificate();
    if (!isObject(cert) || !cert.valid_to) return undefined;
    const expires = new Date(cert.valid_to);
    if (Number.isNaN(expires.getTime())) return undefined;
    return {
        issuer: oneLine(
            cert.issuer?.O ?? cert.issuer?.CN ?? 'unknown issuer',
            100,
        ),
        expires: expires.toISOString().slice(0, 10),
        days: Math.floor((expires.getTime() - Date.now()) / DAY),
    };
}

function decoded(page) {
    const encoding = String(page.headers['content-encoding'] ?? '')
        .trim()
        .toLowerCase();
    const options = { maxOutputLength: MAX_BYTES };
    if (encoding === '' || encoding === 'identity') return page.body;
    if (encoding === 'gzip' || encoding === 'x-gzip')
        return gunzipSync(page.body, {
            ...options,
            finishFlush: constants.Z_SYNC_FLUSH,
        });
    if (encoding === 'deflate')
        return inflateSync(page.body, {
            ...options,
            finishFlush: constants.Z_SYNC_FLUSH,
        });
    if (encoding === 'br')
        return brotliDecompressSync(page.body, {
            ...options,
            finishFlush: constants.BROTLI_OPERATION_FLUSH,
        });
    throw new Error(`unknown content-encoding ${oneLine(encoding, 40)}`);
}

function attribute(tag, name) {
    const match = new RegExp(
        `\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`,
        'i',
    ).exec(tag);
    return match ? (match[1] ?? match[2] ?? match[3] ?? '') : undefined;
}

// One pass, so a page can't make it slow: a quoted ">" doesn't end a tag, and an
// opening with no ">" within MAX_TAG characters is skipped along with them.
function tags(html, name) {
    // ASCII only: full lowercasing turns "İ" into two characters, so positions in
    // the lowered text would no longer match the page's.
    const lower = html.replace(/[A-Z]+/g, (s) => s.toLowerCase());
    const open = `<${name}`;
    const found = [];
    let from = 0;
    for (;;) {
        const start = lower.indexOf(open, from);
        if (start === -1) return found;
        const next = lower[start + open.length];
        if (next !== undefined && !/[\s/>]/.test(next)) {
            from = start + open.length;
            continue;
        }
        const limit = Math.min(html.length, start + MAX_TAG);
        let quote = '';
        let end = -1;
        for (let i = start + open.length; i < limit; i++) {
            const c = html[i];
            if (quote !== '') {
                if (c === quote) quote = '';
            } else if (c === '"' || c === "'") quote = c;
            else if (c === '>') {
                end = i;
                break;
            }
        }
        if (end === -1) {
            from = Math.max(limit, start + open.length);
            continue;
        }
        found.push(html.slice(start, end + 1));
        from = end + 1;
    }
}

function htmlFacts(html, pageUrl, site) {
    let generator;
    const hosts = [];
    for (const tag of tags(html, 'meta')) {
        if (
            generator === undefined &&
            attribute(tag, 'name')?.toLowerCase() === 'generator'
        )
            generator = oneLine(attribute(tag, 'content'), 100);
    }
    for (const tag of tags(html, 'script')) {
        const src = attribute(tag, 'src');
        if (!src) continue;
        let url;
        try {
            url = new URL(src, pageUrl);
        } catch {
            continue;
        }
        if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
        const host = url.hostname.toLowerCase();
        if (siteName(url) === site.name || hosts.includes(host)) continue;
        hosts.push(host);
        if (hosts.length === MAX_SCRIPT_HOSTS) break;
    }
    return { generator, hosts };
}

function cookieLine(cookie, n) {
    const attributes = String(cookie)
        .split(';')
        .slice(1)
        .map((part) => part.trim().toLowerCase());
    const sameSiteValue = attributes
        .find((a) => a.startsWith('samesite='))
        ?.slice('samesite='.length)
        .trim();
    const flag = (name) => (attributes.includes(name) ? 'yes' : 'no');
    const shown = sameSiteValue
        ? sameSiteValue.charAt(0).toUpperCase() + sameSiteValue.slice(1)
        : 'none';
    return `  cookie ${n}: secure=${flag('secure')} httponly=${flag('httponly')} samesite=${oneLine(shown, 20)}`;
}

function describe(page, url, site) {
    const out = [];
    for (const name of HEADERS) {
        const value = page.headers[name];
        if (value === undefined) continue;
        const text = Array.isArray(value) ? value.join(', ') : value;
        out.push(`  header ${name}: ${oneLine(text, MAX_HEADER_LENGTH)}`);
    }
    for (const name of SECURITY_HEADERS) {
        if (page.headers[name] === undefined) out.push(`  missing ${name}`);
    }
    const cookies = page.headers['set-cookie'] ?? [];
    cookies
        .slice(0, MAX_COOKIES)
        .forEach((cookie, i) => out.push(cookieLine(cookie, i + 1)));
    if (cookies.length > MAX_COOKIES)
        out.push(`  cookies ${cookies.length - MAX_COOKIES} more`);
    if (page.tls)
        out.push(
            `  tls ${page.tls.issuer}, expires ${page.tls.expires} (${page.tls.days} days)`,
        );
    if (/html/i.test(String(page.headers['content-type'] ?? ''))) {
        let html;
        try {
            html = decoded(page).subarray(0, MAX_HTML).toString('utf8');
        } catch (e) {
            out.push(
                `  error the page couldn't be decoded: ${oneLine(e.message, 100)}`,
            );
        }
        if (html !== undefined) {
            const facts = htmlFacts(html, url, site);
            if (facts.generator) out.push(`  generator ${facts.generator}`);
            for (const host of facts.hosts) out.push(`  script-host ${host}`);
        }
    }
    return out;
}

async function headers(texts) {
    if (texts.length === 0 || texts.length > MAX_URLS) throw new Usage();
    const urls = texts.map(webUrl);
    const site = siteOf(urls[0]);
    const started = Date.now();
    let fetched = 0;
    let first = true;
    for (const [i, start] of urls.entries()) {
        // Each page is written as soon as it is done, so a run cut short keeps them.
        const out = [];
        const write = () => process.stdout.write(`${out.join('\n')}\n`);
        const reason = offSite(start, site);
        if (
            reason !== undefined ||
            (i > 0 && Date.now() - started > DEADLINE_MS)
        ) {
            out.push(`skipped ${texts[i]} (${reason ?? 'time limit'})`);
            write();
            continue;
        }
        out.push(`page ${start.href}`);
        let url = start;
        for (let hop = 0; ; hop++) {
            if (!first) await pause();
            first = false;
            const page = await get(url);
            if (page.error !== undefined) {
                out.push(`  error ${oneLine(page.error, 200)}`);
                break;
            }
            fetched++;
            out.push(
                `  status ${page.status} ${page.ms}ms ${page.bytes} bytes`,
            );
            const location = page.headers.location;
            if (page.status >= 300 && page.status < 400 && location) {
                let next;
                try {
                    next = new URL(location, url);
                } catch {
                    next = undefined;
                }
                const to = oneLine(next ? next.href : location, 200);
                const followable =
                    next !== undefined &&
                    (next.protocol === 'http:' || next.protocol === 'https:') &&
                    next.username === '' &&
                    next.password === '';
                const away = followable ? offSite(next, site) : 'other host';
                if (away !== undefined) {
                    out.push(
                        `  redirect ${page.status} ${to} (${away}, not followed)`,
                    );
                } else if (hop >= MAX_REDIRECTS) {
                    out.push(
                        `  redirect ${page.status} ${to} (more than ${MAX_REDIRECTS} redirects, not followed)`,
                    );
                } else if (Date.now() - started > DEADLINE_MS) {
                    out.push(
                        `  redirect ${page.status} ${to} (time limit, not followed)`,
                    );
                } else {
                    out.push(`  redirect ${page.status} ${to}`);
                    url = next;
                    continue;
                }
            }
            out.push(...describe(page, url, site));
            break;
        }
        write();
    }
    if (fetched === 0) throw new Failure('headers: no page could be fetched');
    return undefined;
}

/** The key goes only to Google, or to a local test server. */
function keyGoesTo(address) {
    if (address === GOOGLE_PSI) return true;
    try {
        return ['127.0.0.1', 'localhost', '[::1]'].includes(
            new URL(address).hostname,
        );
    } catch {
        return false;
    }
}

let dotEnv;

/** A variable set in the environment wins over the same one in .env. */
function optional(name) {
    if (dotEnv === undefined) {
        try {
            dotEnv = parseEnv(readFileSync('.env', 'utf8'));
        } catch {
            dotEnv = {};
        }
    }
    return process.env[name] || dotEnv[name] || undefined;
}

async function speed(args) {
    const [text, strategy = 'mobile', ...rest] = args;
    if (text === undefined || rest.length > 0) throw new Usage();
    if (strategy !== 'mobile' && strategy !== 'desktop') throw new Usage();
    const url = webUrl(text);
    const key = keyGoesTo(PSI) ? optional('PAGESPEED_API_KEY') : undefined;
    const query = new URLSearchParams({ url: url.href, strategy });
    for (const category of CATEGORIES) query.append('category', category);
    if (key) query.set('key', key);
    const hide = (message) =>
        key ? String(message).split(key).join('[key]') : String(message);
    let response;
    try {
        response = await fetch(`${PSI}?${query}`, {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(SPEED_TIMEOUT_MS),
        });
    } catch (e) {
        // Fetch's messages can quote the request, which holds the key.
        const code = e?.cause?.code ?? e?.name ?? 'unknown error';
        throw new Failure(
            `speed: the request failed (${oneLine(hide(code), 40)})`,
        );
    }
    if (response.status === 429)
        throw new Failure(
            key
                ? "speed: HTTP 429, the key's quota is used up: try later, or check its quota in Google Cloud"
                : 'speed: HTTP 429, PageSpeed Insights is out of quota for requests without a key: set PAGESPEED_API_KEY in .env',
        );
    let body;
    try {
        body = await response.json();
    } catch {
        throw new Failure(
            `speed: HTTP ${response.status}, and the response wasn't JSON`,
        );
    }
    if (!response.ok) {
        const reason = isObject(body?.error)
            ? oneLine(hide(body.error.message), 200)
            : '';
        throw new Failure(
            hide(
                `speed: HTTP ${response.status}${reason ? `: ${reason}` : ''}`,
            ),
        );
    }
    const result = isObject(body?.lighthouseResult)
        ? body.lighthouseResult
        : {};
    const categories = isObject(result.categories) ? result.categories : {};
    const audits = isObject(result.audits) ? result.audits : {};
    const out = [
        `speed ${url.href} ${strategy} lighthouse ${oneLine(result.lighthouseVersion, 20) || 'unknown'}`,
    ];
    for (const id of CATEGORIES) {
        const score = categories[id]?.score;
        out.push(
            `  score ${id} ${typeof score === 'number' ? Math.round(score * 100) : 'none'}`,
        );
    }
    const metrics = isObject(body?.loadingExperience?.metrics)
        ? Object.entries(body.loadingExperience.metrics).filter(([, m]) =>
              isObject(m),
          )
        : [];
    if (metrics.length === 0) out.push('  field none');
    for (const [name, metric] of metrics)
        out.push(
            `  field ${oneLine(name, 60)} ${oneLine(metric.percentile, 20)} ${oneLine(metric.category, 20)}`,
        );
    for (const id of LAB) {
        const audit = audits[id];
        if (isObject(audit) && audit.displayValue)
            out.push(
                `  lab ${oneLine(audit.title, 100)}: ${oneLine(audit.displayValue, 60)}`,
            );
    }
    for (const category of CATEGORIES) {
        const refs = Array.isArray(categories[category]?.auditRefs)
            ? categories[category].auditRefs
            : [];
        let shown = 0;
        for (const ref of refs) {
            const audit = audits[ref?.id];
            if (
                !isObject(audit) ||
                SKIPPED_MODES.includes(audit.scoreDisplayMode)
            )
                continue;
            if (typeof audit.score !== 'number' || audit.score >= 0.9) continue;
            const value = oneLine(audit.displayValue, 100);
            out.push(
                `  fail ${category} ${oneLine(ref.id, 60)}: ${oneLine(audit.title, 150)}${value ? ` (${value})` : ''}`,
            );
            if (++shown === MAX_FAILS) break;
        }
    }
    const packs = Array.isArray(result.stackPacks) ? result.stackPacks : [];
    for (const pack of packs) {
        if (isObject(pack) && pack.title)
            out.push(`  stack ${oneLine(pack.title, 60)}`);
    }
    return out.join('\n');
}

async function main(args) {
    const [command, ...rest] = args;
    if (command === 'headers') return headers(rest);
    if (command === 'speed') return speed(rest);
    throw new Usage();
}

try {
    const out = await main(process.argv.slice(2));
    if (out !== undefined) process.stdout.write(`${out}\n`);
} catch (e) {
    if (e instanceof Usage) {
        process.stderr.write(USAGE);
        process.exit(2);
    }
    if (!(e instanceof Failure)) throw e;
    process.stderr.write(`${e.message}\n`);
    process.exit(1);
}
