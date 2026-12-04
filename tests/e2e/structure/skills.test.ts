import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { roleName, ROLES, SKILLS } from '../helpers/catalogue.ts';
import { count, files, grep, isFile, lines, read } from '../helpers/fs.ts';
import { ROOT } from '../helpers/run.ts';
import { frontmatter } from '../helpers/text.ts';

const at = (file: string) => join(ROOT, file);
const skill = (s: string) => at(`.claude/skills/${s}/SKILL.md`);

function mechanicsFiles(text: string): string[] {
    let on = false;
    const block = lines(text).filter((line) => {
        if (!on) return (on = line === '<!-- mechanics -->');
        on = line !== '<!-- /mechanics -->';
        return true;
    });
    return block
        .flatMap((l) => l.match(/`[^`]*`/g) ?? [])
        .flatMap((m) => m.replaceAll('`', '').split(/\s+/))
        .filter(Boolean);
}

describe('Structure', () => {
    for (const s of SKILLS) {
        it(`skill ${s} name matches its folder`, () =>
            assert.equal(frontmatter(read(skill(s)), 'name'), s));
        it(`skill ${s} is one file`, () =>
            assert.equal(files(at(`.claude/skills/${s}`)).length, 1));
        it(`skill ${s} has exactly one mechanics block`, () => {
            assert.equal(count(read(skill(s)), /^<!-- mechanics -->$/), 1);
            assert.equal(count(read(skill(s)), /^<!-- \/mechanics -->$/), 1);
        });
        it(`skill ${s} names mechanics files that exist`, () => {
            const named = mechanicsFiles(read(skill(s)));
            assert.ok(named.length > 0 && named.every((m) => isFile(at(m))));
        });
        it(`skill ${s} says to use the tool's own section`, () =>
            assert.ok(grep(skill(s), "your tool's section")));
    }
    for (const [tool, folder] of [
        ['Claude Code', '.claude'],
        ['Codex', '.codex'],
        ['Cursor', '.cursor'],
    ] as const) {
        it(`the ${tool} mechanics start with their section heading`, () =>
            assert.equal(
                lines(read(at(`${folder}/shield-mechanics.md`)))[0],
                `## In ${tool}`,
            ));
    }
    for (const s of SKILLS) {
        for (const r of ROLES) {
            it(`skill ${s} description doesn't name ${r}`, () => {
                const named = new RegExp(
                    `(^|[^\\p{L}\\p{N}_])${roleName(r)}s?([^\\p{L}\\p{N}_]|$)`,
                    'iu',
                );
                assert.ok(
                    !lines(read(skill(s))).some(
                        (l) => l.startsWith('description:') && named.test(l),
                    ),
                );
            });
        }
    }
});
