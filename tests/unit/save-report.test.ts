import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
    linkSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fmValue } from '../../src/agents.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const HOOK = '.claude/hooks/shield-save-report.mjs';
const ID = 'a0123456789abcdef';
const SAVED = `.shield/inbox/${ID}.md`;
const MESSAGE =
    'Status: DONE\r\n\r\nCafé costs £3.   \n$HOME "quoted" \\ end  ';

const HandBack = {
    hook_event_name: 'PostToolUse',
    tool_name: 'SubagentHandback',
    agent_type: 'shield-reviewer',
    agent_id: ID,
    permission_mode: 'auto',
    tool_input: { message: MESSAGE },
} as const;

const Stop = {
    hook_event_name: 'SubagentStop',
    agent_type: 'shield-reviewer',
    agent_id: ID,
    permission_mode: 'default',
    last_assistant_message: MESSAGE,
} as const;

let work: string;
before(() => {
    work = mkdtempSync(join(tmpdir(), 'shield-save-report-'));
});
after(() => rmSync(work, { recursive: true, force: true }));

interface Sandbox {
    root: string;
    project: string;
}

function sandbox(): Sandbox {
    const root = mkdtempSync(join(work, 'case-'));
    const project = join(root, 'project');
    mkdirSync(project);
    return { root, project };
}

/** Every file, folder and symlink below a folder, without following symlinks. */
function tree(dir: string): string[] {
    return readdirSync(dir, { recursive: true, withFileTypes: true })
        .map((e) => relative(dir, join(e.parentPath, e.name)))
        .sort();
}

/** Runs the hook as Claude Code does, and checks that it stays silent and succeeds. */
function hook(
    box: Sandbox,
    stdin: string,
    projectDir: string | null = box.project,
): void {
    const env = { ...process.env };
    delete env.CLAUDE_PROJECT_DIR;
    if (projectDir !== null) env.CLAUDE_PROJECT_DIR = projectDir;
    const r = spawnSync(process.execPath, [join(ROOT, HOOK)], {
        cwd: box.project,
        input: stdin,
        env,
        encoding: 'utf8',
        // A hook stuck on a FIFO must fail the test rather than stall it.
        timeout: 5000,
    });
    assert.deepEqual(
        { status: r.status, stdout: r.stdout, stderr: r.stderr },
        { status: 0, stdout: '', stderr: '' },
    );
}

const send = (box: Sandbox, input: object): void =>
    hook(box, JSON.stringify(input));

const WRITTEN = [
    'project',
    'project/.shield',
    'project/.shield/inbox',
    `project/${SAVED}`,
];

function savedExactly(box: Sandbox, message: string): void {
    assert.deepEqual(tree(box.root), WRITTEN);
    assert.deepEqual(
        readFileSync(join(box.project, SAVED)),
        Buffer.from(message, 'utf8'),
    );
}

const wroteNothing = (box: Sandbox): void =>
    assert.deepEqual(tree(box.root), ['project']);

function withInboxFile(text: string): Sandbox {
    const box = sandbox();
    mkdirSync(join(box.project, '.shield/inbox'), { recursive: true });
    writeFileSync(join(box.project, SAVED), text);
    return box;
}

describe('saving a hand-back', () => {
    it('writes the message byte for byte', () => {
        const box = sandbox();
        send(box, HandBack);
        savedExactly(box, MESSAGE);
    });
    it('replaces an existing file, leaving nothing of the old one', () => {
        const box = withInboxFile(`${MESSAGE}${MESSAGE}`);
        send(box, HandBack);
        savedExactly(box, MESSAGE);
    });
    it('writes into an existing .shield folder', () => {
        const box = sandbox();
        mkdirSync(join(box.project, '.shield'));
        send(box, HandBack);
        savedExactly(box, MESSAGE);
    });
});

describe('saving on SubagentStop', () => {
    it('writes the last message outside auto mode', () => {
        const box = withInboxFile('stale');
        send(box, Stop);
        savedExactly(box, MESSAGE);
    });
    it('writes nothing in auto mode', () => {
        const box = sandbox();
        send(box, { ...Stop, permission_mode: 'auto' });
        wroteNothing(box);
    });
    it('leaves a hand-back alone in auto mode', () => {
        const box = withInboxFile('the hand-back');
        send(box, {
            ...Stop,
            permission_mode: 'auto',
            last_assistant_message: 'closing words',
        });
        savedExactly(box, 'the hand-back');
    });
});

describe('inputs that are ignored', () => {
    const ignored = (title: string, input: object): void => {
        it(title, () => {
            const box = sandbox();
            send(box, input);
            wroteNothing(box);
        });
    };
    const both = { ...HandBack, last_assistant_message: MESSAGE };

    ignored('PostToolUse for another tool', { ...both, tool_name: 'Bash' });
    ignored('PreToolUse', { ...both, hook_event_name: 'PreToolUse' });
    ignored('SessionStart', { ...both, hook_event_name: 'SessionStart' });
    ignored('no event name', { ...both, hook_event_name: undefined });

    for (const type of [
        'Explore',
        'shield-',
        'shield-Foo',
        'xshield-a',
        'shield-a/../b',
        'shield-a\n',
        7,
        undefined,
    ])
        ignored(`agent type ${JSON.stringify(type)}`, {
            ...HandBack,
            agent_type: type,
        });

    for (const id of ['../x', 'a/b', 'a.b', 'a\n', '', 7, undefined])
        ignored(`agent id ${JSON.stringify(id)}`, {
            ...HandBack,
            agent_id: id,
        });

    for (const message of [undefined, null, '', 7, ['text']]) {
        ignored(`hand-back message ${JSON.stringify(message)}`, {
            ...HandBack,
            tool_input: { message },
        });
        ignored(`last message ${JSON.stringify(message)}`, {
            ...Stop,
            last_assistant_message: message,
        });
    }
    ignored('a hand-back without tool_input', {
        ...HandBack,
        tool_input: undefined,
    });
    ignored('a hand-back whose tool_input is null', {
        ...HandBack,
        tool_input: null,
    });

    for (const stdin of ['', 'not json', '[1]', '"text"', 'null', '7'])
        it(`stdin ${JSON.stringify(stdin)}`, () => {
            const box = sandbox();
            hook(box, stdin);
            wroteNothing(box);
        });
});

describe('the project folder', () => {
    it('unset writes nothing', () => {
        const box = sandbox();
        hook(box, JSON.stringify(HandBack), null);
        wroteNothing(box);
    });
    for (const dir of ['', '.', '../project'])
        it(`${JSON.stringify(dir)} writes nothing`, () => {
            const box = sandbox();
            hook(box, JSON.stringify(HandBack), dir);
            wroteNothing(box);
        });
    it('missing writes nothing', () => {
        const box = sandbox();
        hook(box, JSON.stringify(HandBack), join(box.root, 'absent'));
        wroteNothing(box);
    });
});

describe('links and files in the way', () => {
    function withOutside(): Sandbox & { outside: string } {
        const box = sandbox();
        const outside = join(box.root, 'outside');
        mkdirSync(outside);
        return { ...box, outside };
    }

    function withInbox(): Sandbox & { outside: string; target: string } {
        const box = withOutside();
        mkdirSync(join(box.project, '.shield/inbox'), { recursive: true });
        return { ...box, target: join(box.outside, 'target') };
    }

    function makeFifo(path: string): void {
        assert.equal(spawnSync('mkfifo', [path]).status, 0);
    }

    function savedAlone(box: Sandbox): void {
        assert.deepEqual(tree(join(box.project, '.shield/inbox')), [
            `${ID}.md`,
        ]);
        assert.ok(lstatSync(join(box.project, SAVED)).isFile());
        assert.deepEqual(
            readFileSync(join(box.project, SAVED)),
            Buffer.from(MESSAGE, 'utf8'),
        );
    }

    it('a symlinked .shield is not followed', () => {
        const box = withOutside();
        symlinkSync(box.outside, join(box.project, '.shield'));
        send(box, HandBack);
        assert.deepEqual(tree(box.outside), []);
    });
    it('a symlinked inbox is not followed', () => {
        const box = withOutside();
        mkdirSync(join(box.project, '.shield'));
        symlinkSync(box.outside, join(box.project, '.shield/inbox'));
        send(box, HandBack);
        assert.deepEqual(tree(box.outside), []);
    });
    for (const [title, content] of [
        ['to a file is replaced, leaving the target unchanged', 'keep me'],
        ['to nothing is replaced, creating no target', undefined],
    ] satisfies [string, string | undefined][])
        it(`a symlinked inbox file ${title}`, () => {
            const box = withInbox();
            if (content !== undefined) writeFileSync(box.target, content);
            symlinkSync(box.target, join(box.project, SAVED));
            send(box, HandBack);
            savedAlone(box);
            if (content === undefined) assert.deepEqual(tree(box.outside), []);
            else assert.equal(readFileSync(box.target, 'utf8'), content);
        });
    it('a hard link at the inbox file is not written through', () => {
        const box = withInbox();
        writeFileSync(box.target, 'keep me');
        linkSync(box.target, join(box.project, SAVED));
        send(box, HandBack);
        savedAlone(box);
        assert.equal(readFileSync(box.target, 'utf8'), 'keep me');
    });
    it('a FIFO at the inbox file is replaced without hanging', () => {
        const box = withInbox();
        makeFifo(join(box.project, SAVED));
        send(box, HandBack);
        savedAlone(box);
    });
    for (const [title, leave] of [
        ['file', (path: string) => writeFileSync(path, 'half a report')],
        [
            'symlink',
            (path: string, target: string) => symlinkSync(target, path),
        ],
        ['FIFO', makeFifo],
    ] satisfies [string, (path: string, target: string) => void][])
        it(`an old temporary ${title} does not block or mislead a save`, () => {
            const box = withInbox();
            writeFileSync(box.target, 'keep me');
            leave(join(box.project, `${SAVED}.tmp`), box.target);
            send(box, HandBack);
            savedAlone(box);
            assert.equal(readFileSync(box.target, 'utf8'), 'keep me');
        });
    it('a folder at the inbox file is left alone, with no temporary file', () => {
        const box = sandbox();
        mkdirSync(join(box.project, SAVED), { recursive: true });
        writeFileSync(join(box.project, SAVED, 'mine'), 'mine');
        const before = tree(box.root);
        send(box, HandBack);
        assert.deepEqual(tree(box.root), before);
        assert.equal(
            readFileSync(join(box.project, SAVED, 'mine'), 'utf8'),
            'mine',
        );
    });
    for (const path of ['.shield', '.shield/inbox'])
        it(`a file at ${path} is left alone`, () => {
            const box = sandbox();
            mkdirSync(join(box.project, path, '..'), { recursive: true });
            writeFileSync(join(box.project, path), 'mine');
            const before = tree(box.root);
            send(box, HandBack);
            assert.deepEqual(tree(box.root), before);
            assert.equal(readFileSync(join(box.project, path), 'utf8'), 'mine');
        });
});

describe('the message is only data', () => {
    for (const input of [HandBack, Stop])
        it(`${input.hook_event_name} writes shell syntax literally`, () => {
            const box = sandbox();
            const message = '$(touch pwned) `touch pwned` ; touch pwned';
            send(box, {
                ...input,
                tool_input: { message },
                last_assistant_message: message,
            });
            savedExactly(box, message);
        });
});

describe('the agent sources', () => {
    const command = {
        type: 'command',
        command: 'node',
        args: [`\${CLAUDE_PROJECT_DIR}/${HOOK}`],
        timeout: 10,
    } as const;
    const expected = {
        PostToolUse: [{ matcher: 'SubagentHandback', hooks: [command] }],
        Stop: [{ hooks: [command] }],
    } as const;
    const sources = readdirSync(join(ROOT, '.claude/agents'), {
        encoding: 'utf8',
        recursive: true,
    }).filter((f) => /(^|\/)shield-[^/]*\.md$/.test(f));
    const hooksOf = (file: string): string =>
        fmValue(
            readFileSync(join(ROOT, '.claude/agents', file), 'utf8'),
            'hooks',
        );

    it('there are agent sources', () => assert.ok(sources.length > 0));
    for (const file of sources)
        it(`${file} runs the hook`, () => {
            const value: unknown = JSON.parse(hooksOf(file));
            assert.deepEqual(value, expected);
        });
    it('every agent source has the identical line', () =>
        assert.equal(new Set(sources.map(hooksOf)).size, 1));
});
