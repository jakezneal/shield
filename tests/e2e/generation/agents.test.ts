import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { agentSource, models, roleFiles, ROLES } from '../helpers/catalogue.ts';
import { agentsAgree, fixture, noOldPaths, refused } from '../helpers/docs.ts';
import {
    append,
    count,
    files,
    grep,
    isFile,
    lines,
    read,
    sed,
} from '../helpers/fs.ts';
import { fakeSource, ROOT, run, work } from '../helpers/run.ts';
import { frontmatter, tomlValue } from '../helpers/text.ts';

const P = () => fixture('all');
const Z = () => fixture('architect,developer,reviewer,tester');
const inP = (file: string) => join(P(), file);
const KEYS = ['name', 'description', 'tools', 'model', 'effort', 'color'];
const hasTomllib = spawnSync('python3', ['-c', 'import tomllib']).status === 0;

describe('One file per role', () => {
    for (const r of ROLES) {
        it(`${r} has one agent file in each tool`, () =>
            assert.ok(roleFiles(r).every((f) => isFile(inP(f)))));
        it(`${r} has no separate role file`, () =>
            assert.ok(!existsSync(inP(`.agents/${r}.md`))));
    }
    const architect = () => inP('.claude/agents/shield-architect.md');
    it('the Architect agent holds the whole role', () =>
        assert.ok(
            grep(architect(), /^## 1. Investigate before asking/) &&
                grep(architect(), /^## Ticket mode/),
        ));
    it('the Architect agent opens with the shield preamble', () =>
        assert.ok(
            grep(architect(), /^You are the \*\*Architect\*\* in shield/),
        ));
    it("every role's instructions agree across tools", () =>
        assert.ok(agentsAgree(P())));
    it('no role file or mechanics file is installed or mentioned', () =>
        assert.ok(noOldPaths(P())));
    it("the catalogue says where each role's instructions live", () =>
        assert.ok(grep(inP('.agents/roles.md'), 'shield-<id>')));

    for (const r of ROLES) {
        const [a, x, c] = roleFiles(r).map((f) => () => read(inP(f)));
        const m = models(r);
        const values = (text: string) => KEYS.map((k) => frontmatter(text, k));
        const same = (
            title: string,
            actual: () => string,
            expected: () => string,
        ) =>
            it(`shield-${r} ${title}`, () =>
                assert.equal(actual(), expected()));
        it(`shield-${r} Claude Code frontmatter drops the Cursor-only key`, () =>
            assert.equal(count(a(), /^cursor-readonly:/), 0));
        it(`shield-${r} Claude Code name, description, tools, model and effort match the source`, () => {
            assert.deepEqual(
                values(a()),
                values(read(join(ROOT, agentSource(r)))),
            );
        });
        same(
            'Codex name matches its file',
            () => tomlValue(x(), 'name'),
            () => `shield-${r}`,
        );
        same(
            "Codex description matches Claude Code's",
            () => tomlValue(x(), 'description'),
            () => frontmatter(a(), 'description'),
        );
        same(
            'Codex model matches the catalogue',
            () => tomlValue(x(), 'model'),
            () => m.codexModel,
        );
        same(
            'Codex effort matches the catalogue',
            () => tomlValue(x(), 'model_reasoning_effort'),
            () => m.codexEffort,
        );
        it(`shield-${r} Codex instructions are a literal string`, () => {
            assert.equal(count(x(), /^developer_instructions = '''$/), 1);
            assert.equal(lines(x()).at(-1), "'''");
        });
        same(
            'Cursor name matches its file',
            () => frontmatter(c(), 'name'),
            () => `shield-${r}`,
        );
        same(
            "Cursor description matches Claude Code's",
            () => frontmatter(c(), 'description'),
            () => frontmatter(a(), 'description'),
        );
        same(
            'Cursor model matches the catalogue',
            () => frontmatter(c(), 'model'),
            () => m.cursorModel,
        );
        same(
            'Cursor readonly matches the catalogue',
            () => frontmatter(c(), 'readonly'),
            () => m.cursorReadonly,
        );
    }

    for (const r of ROLES) {
        const [claude, codex, cursor] = roleFiles(r);
        it(`shield-${r} Claude Code agent keeps the source's hooks line`, () => {
            const source = frontmatter(
                read(join(ROOT, agentSource(r))),
                'hooks',
            );
            assert.notEqual(source, '');
            assert.equal(frontmatter(read(inP(claude!)), 'hooks'), source);
        });
        it(`shield-${r} Codex and Cursor agents have no hook`, () =>
            assert.ok(
                !grep([codex!, cursor!].map(inP), /hooks|shield-save-report/),
            ));
    }

    it('every Codex agent parses as TOML', { skip: !hasTomllib }, () => {
        const dir = inP('.codex/agents');
        const script = `import sys, tomllib
for p in sys.argv[1:]:
    with open(p, "rb") as f:
        d = tomllib.load(f)
    assert d["name"] and d["description"] and d["developer_instructions"].startswith("You are the **")`;
        const r = run('python3', [
            '-c',
            script,
            ...readdirSync(dir)
                .filter((f) => f.endsWith('.toml'))
                .map((f) => join(dir, f)),
        ]);
        assert.equal(r.status, 0, r.out);
    });
    it('a filtered install filters the agent text', () =>
        assert.ok(
            grep(
                join(Z(), '.claude/agents/shield-architect.md'),
                'put the design decisions in the plan',
            ),
        ));
    it('a filtered install keeps no marker in an agent', () =>
        assert.ok(
            !grep(
                roleFiles('architect').map((f) => join(Z(), f)),
                '<!-- role',
            ),
        ));
    it('no installed file holds a table marker', () => {
        const all = [P(), Z()].flatMap((d) => files(d).map((f) => join(d, f)));
        assert.ok(!grep(all, /<!-- \/?table/));
    });
    it("the Developer's full-suite line is there exactly without a Tester", () => {
        const developer = '.claude/agents/shield-developer.md';
        assert.ok(
            grep(
                join(fixture('architect,developer'), developer),
                'full test suite',
            ),
        );
        assert.ok(!grep(join(Z(), developer), 'full test suite'));
    });

    const QS = () => join(work(), 'quote-src');
    const source = agentSource('developer');
    refused(
        'a role text with three single quotes',
        'three single quotes',
        'architect,developer',
        QS,
        () => {
            fakeSource(QS());
            append(join(QS(), source), "\nA stray ''' here.\n");
        },
    );
    it('the catalogue copy has an empty model', () => {
        sed(
            [
                '/^      id: "developer",/,/^    },/s/cursor: { model: "[^"]*" }/cursor: { model: "" }/',
            ],
            join(ROOT, 'catalogue.ts'),
            join(QS(), 'catalogue.ts'),
        );
        assert.ok(grep(join(QS(), 'catalogue.ts'), 'cursor: { model: "" }'));
    });
    refused(
        'an empty model',
        'roles[2].models.cursor.model',
        'architect,developer',
        QS,
        () => cpSync(join(ROOT, source), join(QS(), source)),
    );
});
