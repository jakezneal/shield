import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fixture, refused } from '../helpers/docs.ts';
import { grep, isFile, read } from '../helpers/fs.ts';
import { frontmatter } from '../helpers/text.ts';

const CAREER = ['job-scout', 'job-matcher'];
const SCRIPT = '.agents/scripts/shield-jobs.mjs';

describe('Career roles', () => {
    const C = () => fixture('career');
    const at = (file: string) => join(C(), file);

    it('the career group installs its two agents for every tool', () =>
        assert.ok(
            CAREER.every(
                (id) =>
                    isFile(at(`.claude/agents/shield-${id}.md`)) &&
                    isFile(at(`.codex/agents/shield-${id}.toml`)) &&
                    isFile(at(`.cursor/agents/shield-${id}.md`)),
            ),
        ));
    it('it installs the job command, its procedure, the sources and the script', () => {
        for (const file of [
            '.claude/skills/shield-jobs/SKILL.md',
            '.agents/skills/shield-jobs/SKILL.md',
            '.agents/jobs.md',
            '.agents/job-sources.md',
            SCRIPT,
        ])
            assert.ok(isFile(at(file)), file);
        assert.equal(
            read(at(SCRIPT)),
            read(join(import.meta.dirname, '../../..', SCRIPT)),
        );
        assert.ok(read(at('.agents/shield.manifest')).includes(SCRIPT));
    });
    it('the Job Scout runs the script but edits nothing, and the Job Matcher only reads', () => {
        const tools = (id: string) =>
            frontmatter(read(at(`.claude/agents/shield-${id}.md`)), 'tools');
        assert.match(tools('job-scout'), /\bBash\b/);
        assert.doesNotMatch(tools('job-scout'), /\b(Write|Edit|Web\w*)\b/);
        assert.doesNotMatch(tools('job-matcher'), /\b(Bash|Write|Edit)\b/);
        assert.match(tools('job-matcher'), /\bWebFetch\b/);
        assert.equal(
            frontmatter(
                read(at('.cursor/agents/shield-job-matcher.md')),
                'readonly',
            ),
            'true',
        );
    });
    it('setup asks for no ticket source and points to the job command', () => {
        const dispatcher = at('.agents/dispatcher.md');
        assert.ok(
            grep(dispatcher, 'Only roles outside software are installed'),
        );
        assert.ok(
            grep(
                dispatcher,
                /^5\. Tell the user how to start with each installed command:$/,
            ),
        );
        assert.ok(
            grep(
                dispatcher,
                /^ {3}- Set up their job profile with the job command/,
            ),
        );
        assert.ok(!grep(dispatcher, 'Where does work come from'));
        assert.ok(!grep(dispatcher, '/shield-idea'));
    });
    it('the job procedure keeps a profile, searches and matches', () => {
        const jobs = read(at('.agents/jobs.md'));
        for (const heading of ['## Profile', '## Search', '## Match'])
            assert.ok(jobs.includes(heading), heading);
        assert.ok(jobs.includes('4. Continue with **Match**.'));
        assert.ok(
            read(at('.agents/job-sources.md')).includes(
                '## LinkedIn (`browser`)',
            ),
        );
    });

    it('the Job Scout alone leaves adverts unreviewed', () => {
        const jobs = read(join(fixture('job-scout'), '.agents/jobs.md'));
        assert.ok(jobs.includes('No matching role is installed'));
        assert.ok(!jobs.includes('## Match'));
    });
    it('with ideas as well, setup names both commands in order', () => {
        const dispatcher = read(
            join(fixture('venture,career'), '.agents/dispatcher.md'),
        );
        assert.match(
            dispatcher,
            /^5\. Tell the user how to start with each installed command:\n {3}- Start an idea with the idea command.*\n {3}- Set up their job profile with the job command/m,
        );
    });
    it('without career roles the job command says how to add them, and there is no script', () => {
        const dir = fixture('engineering');
        assert.ok(
            grep(
                join(dir, '.agents/jobs.md'),
                'No job search role is installed',
            ),
        );
        assert.ok(!isFile(join(dir, SCRIPT)));
        assert.ok(!grep(join(dir, '.agents/dispatcher.md'), '### Jobs'));
    });

    refused(
        'the Job Matcher without the Job Scout',
        'Missing roles: job-matcher needs job-scout',
        'job-matcher',
    );
});
