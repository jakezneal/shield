import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { SKILLS } from '../helpers/catalogue.ts';
import { fixture } from '../helpers/docs.ts';
import { count, files, grep, lines, read } from '../helpers/fs.ts';
import { inst, project } from '../helpers/run.ts';

const claudeSkill = (dir: string, s: string) =>
    join(dir, `.claude/skills/${s}/SKILL.md`);
const sharedSkill = (dir: string, s: string) =>
    join(dir, `.agents/skills/${s}/SKILL.md`);

describe('One file per skill', () => {
    const P = () => fixture('all', undefined, 'local');
    for (const s of SKILLS) {
        const f = () => claudeSkill(P(), s);
        it(`${s} is one file in Claude Code`, () =>
            assert.equal(files(join(P(), `.claude/skills/${s}`)).length, 1));
        it(`${s} is one file for Codex and Cursor`, () =>
            assert.equal(files(join(P(), `.agents/skills/${s}`)).length, 1));
        it(`${s} has a section for each installed tool`, () => {
            assert.ok(
                [
                    /^## In Claude Code$/,
                    /^## In Codex$/,
                    /^## In Cursor$/,
                ].every((h) => grep(f(), h)),
            );
        });
        it(`${s} doesn't point at a mechanics file`, () =>
            assert.ok(!grep(f(), 'mechanics')));
        it(`the shared ${s} matches the Claude Code skill`, () => {
            const kept = lines(read(f()))
                .filter((l) => !l.startsWith('argument-hint: '))
                .map((l) => `${l}\n`)
                .join('');
            assert.equal(read(sharedSkill(P(), s)), kept);
        });
    }
    it('the Claude Code section tells the Dispatcher to use the Agent tool', () =>
        assert.ok(grep(claudeSkill(P(), 'shield'), 'Agent tool')));

    const onlySection = (
        path: (s: string) => string,
        own: RegExp,
        others: RegExp[],
    ) =>
        SKILLS.every(
            (s) => grep(path(s), own) && others.every((o) => !grep(path(s), o)),
        );
    const CL = project('count-claude');
    const CX = project('count-codex');
    it('a Claude Code only install succeeds', () =>
        assert.equal(
            inst(
                '--project',
                CL,
                '--roles',
                'all',
                '--tools',
                'claude',
                '--tickets',
                'local',
            ).status,
            0,
        ));
    it('Claude Code only has just its own section', () => {
        assert.ok(
            onlySection((s) => claudeSkill(CL, s), /^## In Claude Code$/, [
                /^## In Codex/,
                /^## In Cursor/,
            ]),
        );
    });
    it('a Codex only install succeeds', () =>
        assert.equal(
            inst(
                '--project',
                CX,
                '--roles',
                'all',
                '--tools',
                'codex',
                '--tickets',
                'local',
            ).status,
            0,
        ));
    it('Codex only has just its own section', () =>
        assert.ok(
            onlySection((s) => sharedSkill(CX, s), /^## In Codex$/, [
                /^## In Claude/,
                /^## In Cursor/,
            ]),
        ));
    it('Codex only installs nothing for the other tools', () =>
        assert.ok(
            !existsSync(join(CX, '.claude')) &&
                !existsSync(join(CX, '.cursor')),
        ));

    const fileCount = (dir: string) => files(dir).length;
    const markdownCount = (dir: string) =>
        files(dir).filter((f) => f.endsWith('.md')).length;
    const manifestCount = (dir: string) =>
        lines(read(join(dir, '.agents/shield.manifest'))).length -
        count(read(join(dir, '.agents/shield.manifest')), /^#/);
    const CLAUDE_OFF = () => fixture('all', 'claude');
    const ALL_OFF = () => fixture('all');
    const counts = [
        ['Claude Code only: 74 files', () => CL, fileCount, 74],
        ['Claude Code only: 64 manifest entries', () => CL, manifestCount, 64],
        ['Claude Code only: 66 Markdown files', () => CL, markdownCount, 66],
        ['all tools: 141 files', P, fileCount, 141],
        ['all tools: 131 manifest entries', P, manifestCount, 131],
        ['all tools: 105 Markdown files', P, markdownCount, 105],
        ['Claude Code only, no tickets: 70 files', CLAUDE_OFF, fileCount, 70],
        [
            'Claude Code only, no tickets: 60 manifest entries',
            CLAUDE_OFF,
            manifestCount,
            60,
        ],
        [
            'Claude Code only, no tickets: 62 Markdown files',
            CLAUDE_OFF,
            markdownCount,
            62,
        ],
        ['all tools, no tickets: 136 files', ALL_OFF, fileCount, 136],
        [
            'all tools, no tickets: 126 manifest entries',
            ALL_OFF,
            manifestCount,
            126,
        ],
        [
            'all tools, no tickets: 100 Markdown files',
            ALL_OFF,
            markdownCount,
            100,
        ],
    ] satisfies [string, () => string, (dir: string) => number, number][];
    for (const [title, dir, measure, expected] of counts)
        it(title, () => assert.equal(measure(dir()), expected));
});
