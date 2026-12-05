import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import {
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

const SCRIPT = resolve(
    import.meta.dirname,
    '../../.agents/scripts/shield-jobs.mjs',
);

interface Seen {
    path: string;
    auth: string;
}

const REED_SEARCH = {
    results: [
        {
            jobId: 101,
            employerName: 'Acme &amp; Co',
            jobTitle: 'React Developer',
            locationName: 'London',
            minimumSalary: 500,
            maximumSalary: 600,
            currency: 'GBP',
            date: '01/12/2026',
            jobDescription: 'Short...',
            jobUrl: 'https://www.reed.co.uk/jobs/react-developer/101',
        },
        {
            jobId: 102,
            employerName: 'Beta',
            jobTitle: 'Vue Developer',
            locationName: 'Remote',
            date: '02/12/2026',
            jobDescription: 'Another',
        },
    ],
};

const REED_DETAILS: Record<string, unknown> = {
    '101': {
        jobId: 101,
        jobDescription:
            '<p>Build things.</p><ul><li>React</li><li>Outside IR35</li></ul>',
        minimumSalary: 500,
        maximumSalary: 600,
        currency: 'GBP',
        salaryType: 'per day',
        contractType: 'Contract',
        jobType: 'Full Time',
    },
};

const ADZUNA_SEARCH = {
    results: [
        {
            id: '9001',
            title: 'Frontend Engineer',
            company: { display_name: 'Gamma' },
            location: { display_name: 'Leeds, West Yorkshire' },
            salary_min: 70000,
            salary_max: 70000,
            salary_is_predicted: '1',
            contract_type: 'permanent',
            contract_time: 'full_time',
            created: '2026-12-03T10:00:00Z',
            redirect_url: 'https://www.adzuna.co.uk/jobs/land/ad/9001',
            description: 'A snippet',
        },
    ],
};

let server: Server;
let origin = '';
let work = '';
const requests: Seen[] = [];

function reply(req: IncomingMessage): [number, unknown] {
    const url = new URL(req.url ?? '/', 'http://x');
    if (url.pathname === '/reed/search') return [200, REED_SEARCH];
    const details = /^\/reed\/jobs\/(\d+)$/.exec(url.pathname);
    if (details) return [200, REED_DETAILS[details[1]!] ?? {}];
    if (url.pathname === '/adzuna/gb/search/1') return [200, ADZUNA_SEARCH];
    if (url.pathname === '/adzuna/xx/search/1') return [401, {}];
    return [404, {}];
}

before(async () => {
    work = mkdtempSync(join(tmpdir(), 'shield-jobs-'));
    server = createServer((req, res) => {
        requests.push({
            path: req.url ?? '',
            auth: req.headers.authorization ?? '',
        });
        const [status, body] = reply(req);
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(body));
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const address = server.address();
    if (address === null || typeof address === 'string')
        throw new Error('the test server has no port');
    origin = `http://127.0.0.1:${address.port}`;
});
after(() => {
    server.close();
    rmSync(work, { recursive: true, force: true });
});

interface Result {
    code: number;
    out: string;
    err: string;
}

function run(
    dir: string,
    args: string[],
    env: Record<string, string> = {},
    stdin = '',
): Promise<Result> {
    return new Promise((done) => {
        const child = execFile(
            process.execPath,
            [SCRIPT, ...args],
            {
                cwd: dir,
                env: {
                    PATH: process.env.PATH ?? '',
                    SHIELD_JOBS_REED_URL: `${origin}/reed`,
                    SHIELD_JOBS_ADZUNA_URL: `${origin}/adzuna`,
                    ...env,
                },
            },
            (error, out, err) =>
                done({
                    code:
                        error === null
                            ? 0
                            : typeof error.code === 'number'
                              ? error.code
                              : 1,
                    out,
                    err,
                }),
        );
        child.stdin?.end(stdin);
    });
}

const project = (): string => mkdtempSync(join(work, 'project-'));
const KEYS = {
    REED_API_KEY: 'reed-key',
    ADZUNA_APP_ID: 'app',
    ADZUNA_APP_KEY: 'key',
};
const advert = (dir: string, file: string) =>
    readFileSync(join(dir, 'jobs/adverts', file), 'utf8');

describe('shield-jobs.mjs', () => {
    it('searches Reed with the key as the Basic user, and saves full adverts', async () => {
        const dir = project();
        const r = await run(
            dir,
            ['search', 'reed', '{"keywords":"react","contract":true}'],
            KEYS,
        );
        assert.equal(r.code, 0, r.err);
        const search = requests.find(
            (q) =>
                q.path.startsWith('/reed/search') && q.path.includes('react'),
        )!;
        assert.equal(
            search.auth,
            `Basic ${Buffer.from('reed-key:').toString('base64')}`,
        );
        assert.match(search.path, /keywords=react&contract=true|contract=true/);
        assert.match(search.path, /resultsToTake=100/);
        assert.match(
            r.out,
            /^new jobs\/adverts\/reed-101\.md \| React Developer \| Acme & Co \| London \| £500 to £600 per day$/m,
        );
        assert.match(
            r.out,
            /^reed: 2 found, 2 new, 0 seen before, 0 likely reposts$/m,
        );
        const text = advert(dir, 'reed-101.md');
        assert.ok(text.startsWith('# React Developer\n'));
        assert.ok(text.includes('- Type: Contract, Full Time\n'));
        assert.ok(text.includes('- Posted: 2026-12-01\n'));
        assert.ok(text.includes('- Full text: yes\n'));
        assert.ok(text.includes('Build things.\n- React\n- Outside IR35'));
        assert.ok(
            advert(dir, 'reed-102.md').includes(
                '- Full text: no, a snippet: open the URL for the rest',
            ),
        );
        assert.ok(advert(dir, 'reed-102.md').includes('- Pay: Not given'));
    });

    it('skips adverts it has seen, by ID', async () => {
        const dir = project();
        await run(dir, ['search', 'reed', '{}'], KEYS);
        const again = await run(dir, ['search', 'reed', '{}'], KEYS);
        assert.equal(
            again.out,
            'reed: 2 found, 0 new, 2 seen before, 0 likely reposts\n',
        );
    });

    it('skips a repost with the same title, company and location within 60 days', async () => {
        const dir = project();
        mkdirSync(join(dir, 'jobs/adverts'), { recursive: true });
        const recent = new Date(Date.now() - 10 * 86_400_000)
            .toISOString()
            .slice(0, 10);
        const old = new Date(Date.now() - 90 * 86_400_000)
            .toISOString()
            .slice(0, 10);
        writeFileSync(
            join(dir, 'jobs/adverts/index.tsv'),
            `linkedin\t1\t${recent}\treact developer|acme co|london\tlinkedin-1.md\n` +
                `linkedin\t2\t${old}\tvue developer|beta|remote\tlinkedin-2.md\n`,
        );
        const r = await run(dir, ['search', 'reed', '{}'], KEYS);
        assert.match(
            r.out,
            /^reed: 2 found, 1 new, 0 seen before, 1 likely reposts$/m,
        );
        assert.match(r.out, /reed-102\.md/);
    });

    it('searches Adzuna with its ID and key, marking estimated pay and snippets', async () => {
        const dir = project();
        const r = await run(
            dir,
            ['search', 'adzuna', '{"what":"frontend","where":"Leeds"}'],
            KEYS,
        );
        assert.equal(r.code, 0, r.err);
        const search = requests.find((q) =>
            q.path.startsWith('/adzuna/gb/search/1'),
        )!;
        const query = new URL(search.path, 'http://x').searchParams;
        assert.equal(query.get('app_id'), 'app');
        assert.equal(query.get('app_key'), 'key');
        assert.equal(query.get('what'), 'frontend');
        assert.equal(query.get('results_per_page'), '50');
        const text = advert(dir, 'adzuna-9001.md');
        assert.ok(text.includes('- Pay: £70,000 (estimated by Adzuna)\n'));
        assert.ok(text.includes('- Type: permanent, full time\n'));
        assert.ok(text.includes('- Full text: no, a snippet'));
    });

    it('says which key is missing and searches nothing', async () => {
        const dir = project();
        const r = await run(dir, ['search', 'reed', '{}']);
        assert.equal(r.code, 1);
        assert.equal(r.err, 'reed: not searched: set REED_API_KEY in .env\n');
        assert.deepEqual(readdirSync(dir), []);
    });

    it('reads keys from .env, with the environment winning', async () => {
        const dir = project();
        writeFileSync(
            join(dir, '.env'),
            '# keys\nREED_API_KEY="from-file"\nADZUNA_APP_ID=file-app\nADZUNA_APP_KEY=file-key\n',
        );
        const reed = await run(dir, [
            'search',
            'reed',
            '{"keywords":"dotenv"}',
        ]);
        assert.equal(reed.code, 0, reed.err);
        assert.equal(
            requests.find((q) => q.path.includes('dotenv'))!.auth,
            `Basic ${Buffer.from('from-file:').toString('base64')}`,
        );
        const adzuna = await run(
            dir,
            ['search', 'adzuna', '{"what":"dotenv"}'],
            { ADZUNA_APP_ID: 'shell-app' },
        );
        assert.equal(adzuna.code, 0, adzuna.err);
        const query = new URL(
            requests.findLast((q) => q.path.includes('what=dotenv'))!.path,
            'http://x',
        ).searchParams;
        assert.equal(query.get('app_id'), 'shell-app');
        assert.equal(query.get('app_key'), 'file-key');
    });

    it('reports an HTTP failure without the key', async () => {
        const r = await run(
            project(),
            ['search', 'adzuna', '{"country":"xx"}'],
            KEYS,
        );
        assert.equal(r.code, 1);
        assert.equal(r.err, 'adzuna: not searched: HTTP 401\n');
    });

    it('adds adverts read from a browser, and refuses incomplete ones', async () => {
        const dir = project();
        const one = {
            source: 'linkedin',
            id: '4012345678',
            url: 'https://www.linkedin.com/jobs/view/4012345678/',
            title: 'Senior Web Developer',
            company: 'Delta',
            location: 'Remote',
            text: 'Full advert text',
        };
        const r = await run(dir, ['add'], {}, JSON.stringify([one]));
        assert.equal(r.code, 0, r.err);
        assert.match(r.out, /^new jobs\/adverts\/linkedin-4012345678\.md \|/m);
        assert.ok(
            advert(dir, 'linkedin-4012345678.md').includes('- Full text: yes'),
        );
        const bad = await run(
            dir,
            ['add'],
            {},
            JSON.stringify({ ...one, text: '' }),
        );
        assert.equal(bad.code, 1);
        assert.equal(bad.err, 'add: advert 1 has no text\n');
    });

    it('refuses parameters that are not a flat JSON object', async () => {
        const r = await run(
            project(),
            ['search', 'reed', '{"keywords":["a"]}'],
            KEYS,
        );
        assert.equal(r.code, 1);
        assert.equal(
            r.err,
            'parameter keywords must be a string, number or boolean\n',
        );
        const usage = await run(project(), ['search', 'indeed'], KEYS);
        assert.equal(usage.code, 2);
        assert.match(usage.err, /^Usage:/);
    });
});
