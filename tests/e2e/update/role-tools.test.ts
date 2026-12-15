import assert from 'node:assert/strict';
import { cpSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
    append,
    dropLines,
    grep,
    has,
    isFile,
    manifestMatches,
    read,
    sameFile,
    sameSnapshot,
    sed,
    snapshot,
} from '../helpers/fs.ts';
import { inst, project, type Run, ROOT, work } from '../helpers/run.ts';
import { bodyOf, frontmatter } from '../helpers/text.ts';

describe('Role tools', () => {
    const RR = project('role-tools-reference');
    const R = project('role-tools');
    const agent = (role: string, dir: string = R) =>
        join(dir, `.claude/agents/shield-${role}.md`);
    const table = join(R, '.skills/tools.md');
    const tmp = (name: string) => join(work(), name);
    const toolsOf = (role: string) => frontmatter(read(agent(role)), 'tools');
    const editTable = (expressions: string[], copy: string) => {
        sed(expressions, table, tmp(copy));
        cpSync(tmp(copy), table);
    };
    let codexBefore: string;
    let out: Run;

    it('seeds .skills/tools.md', () => {
        inst('--project', RR, '--roles', 'all');
        inst('--project', R, '--roles', 'all');
        dropLines(
            join(ROOT, '.skills/tools.md'),
            /^<!-- \/?(table|role)/,
            tmp('tools-source.md'),
        );
        assert.ok(sameFile(table, tmp('tools-source.md')));
    });
    it('update with role tools succeeds', () => {
        editTable(
            [
                's/^| Developer | - |/| Developer | `mcp__storybook__*`, mcp__storybook__docs-list |/',
                's/^| Reviewer | - |/| Reviewer | mcp__storybook__docs-list, Agent, Write, mcp__*, bad;name |/',
                's/^| Product Owner | - |/| Product Owner | mcp__storybook__docs-show |/',
            ],
            'tools.md',
        );
        codexBefore = snapshot(join(R, '.codex'));
        assert.equal(inst('--project', R, '--update').status, 0);
    });
    it('adds a whole server to the Developer', () =>
        assert.ok(
            has(
                toolsOf('developer'),
                /, mcp__storybook__\*, mcp__storybook__docs-list$/,
            ),
        ));
    it('adds an exact tool to the Product Owner', () =>
        assert.equal(
            toolsOf('product-owner'),
            'Read, Grep, Glob, Bash, WebFetch, WebSearch, Skill, mcp__storybook__docs-show',
        ));
    it('skips tools roles must not have', () =>
        assert.equal(
            toolsOf('reviewer'),
            'Read, Grep, Glob, Bash, Skill, mcp__storybook__docs-list',
        ));
    it('leaves roles without extra tools alone', () =>
        assert.ok(sameFile(agent('tester'), agent('tester', RR))));
    it('keeps the agent body unchanged', () =>
        assert.equal(
            bodyOf(read(agent('developer'))),
            bodyOf(read(agent('developer', RR))),
        ));
    it('leaves Codex agents alone', () =>
        assert.ok(sameSnapshot(codexBefore, join(R, '.codex'))));
    it('never overwrites .skills/tools.md', () =>
        assert.ok(sameFile(table, tmp('tools.md'))));
    it('manifest records the merged agents', () =>
        assert.ok(manifestMatches(R)));
    it('warns about skipped tools', () => {
        out = inst('--project', R, '--update');
        assert.ok(has(out.out, 'skipped Agent for reviewer'));
    });
    it('repeating the update reports nothing new', () =>
        assert.ok(has(out.out, 'Already up to date')));
    it('keeps an agent you edited when the table changes', () => {
        append(agent('developer'), '\nMy tweak.\n');
        cpSync(agent('developer'), tmp('developer-agent.edited'));
        editTable(
            ['s/^| Developer | .*/| Developer | mcp__storybook__docs-show |/'],
            'tools2.md',
        );
        inst('--project', R, '--update');
        assert.ok(sameFile(agent('developer'), tmp('developer-agent.edited')));
    });
    it('puts the merged tools in its .shield-new', () =>
        assert.ok(
            grep(
                `${agent('developer')}.shield-new`,
                /^tools: .*, mcp__storybook__docs-show$/,
            ),
        ));
    it('removes tools taken out of the table', () => {
        editTable(
            ['s/^| Product Owner | .*/| Product Owner | - |/'],
            'tools3.md',
        );
        inst('--project', R, '--update');
        assert.ok(sameFile(agent('product-owner'), agent('product-owner', RR)));
    });
    it('uninstall with role tools succeeds', () =>
        assert.equal(inst('--project', R, '--uninstall').status, 0));
    it('uninstall removes merged agents', () =>
        assert.ok(!existsSync(agent('reviewer'))));
    it('uninstall keeps .skills/tools.md', () => assert.ok(isFile(table)));
});
