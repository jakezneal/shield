import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { project, work } from './run.ts';

/** Makes the project; original(file) is a copy of one of its files as it was. */
export function existingProject(name: string): {
    dir: string;
    original: (file: string) => string;
} {
    const dir = project(name);
    const original = (file: string) =>
        join(work(), `${name}-${basename(file)}.orig`);
    mkdirSync(join(dir, '.memory'), { recursive: true });
    mkdirSync(join(dir, '.claude/agents'), { recursive: true });
    mkdirSync(join(dir, '.claude/skills/other'), { recursive: true });
    writeFileSync(join(dir, 'AGENTS.md'), '# Project rules\n\nUse tabs.\n');
    writeFileSync(join(dir, 'CLAUDE.md'), '# Claude notes\n\nBe concise.\n');
    writeFileSync(join(dir, '.gitignore'), 'node_modules/\n.env\n');
    writeFileSync(join(dir, '.memory/project.md'), 'Real project knowledge.\n');
    writeFileSync(
        join(dir, '.claude/agents/other.md'),
        '---\nname: other\ndescription: x\n---\n',
    );
    writeFileSync(join(dir, '.claude/skills/other/SKILL.md'), 'other skill\n');
    for (const f of [
        'AGENTS.md',
        'CLAUDE.md',
        '.gitignore',
        '.memory/project.md',
    ])
        cpSync(join(dir, f), original(f));
    return { dir, original };
}
