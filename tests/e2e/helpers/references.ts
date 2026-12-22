import { join } from 'node:path';
import { shieldFiles } from './docs.ts';
import { isFile, read } from './fs.ts';

// A path or command inside another path (clients/.memory/…, .agents/scripts/shield-jobs.mjs,
// .claude/skills/shield*/) or written as a pattern (shield-<id>) isn't a reference to check.
const PATH =
    /(?<![\w.\-/])\.(?:agents\/[\w./-]+\.(?:md|mjs)|skills\/[\w./-]+\.md|memory\/templates\/[\w./-]+\.md)(?![\w-])/g;
const COMMAND = /(?<![\w./-])[/$](shield(?:-[a-z]+)?)(?![-./*a-z])/g;

/** Every shield file or command an installed file names, the AGENTS.md block aside, is installed. */
export function namesOnlyInstalled(dir: string): boolean {
    const missing: string[] = [];
    const command = (name: string) =>
        isFile(join(dir, `.claude/skills/${name}/SKILL.md`)) ||
        isFile(join(dir, `.agents/skills/${name}/SKILL.md`));
    for (const file of shieldFiles(dir)) {
        if (file === 'AGENTS.md' || !isFile(join(dir, file))) continue;
        const text = read(join(dir, file));
        for (const [path] of text.matchAll(PATH))
            if (!isFile(join(dir, path))) missing.push(`${file}: ${path}`);
        for (const [, name = ''] of text.matchAll(COMMAND))
            if (!command(name)) missing.push(`${file}: /${name}`);
    }
    if (missing.length > 0) console.error([...new Set(missing)].join('\n'));
    return missing.length === 0;
}

export const ENTRY = /install\.sh|@jakezneal\/shield/;
const GUIDE = '.agents/README.md';

/** Only the guide's team paragraph names the installer's entry points, install.sh or the package. */
export function namesInstallerOnce(dir: string): boolean {
    const names = [
        ...shieldFiles(dir),
        '.agents/shield.manifest',
        'CLAUDE.md',
        '.gitignore',
    ];
    const hits = [...new Set(names)].flatMap((file) =>
        isFile(join(dir, file))
            ? read(join(dir, file))
                  .split('\n')
                  .filter((line) => ENTRY.test(line))
                  .map((line) => ({ file, line }))
            : [],
    );
    const ok =
        hits.length === 1 &&
        hits[0]?.file === GUIDE &&
        hits[0].line.startsWith('The roles installed in this project');
    if (!ok) console.error(hits.map((h) => `${h.file}: ${h.line}`).join('\n'));
    return ok;
}
