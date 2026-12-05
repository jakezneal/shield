// Development helper for shield's own source; it is not installed.
//
//   node scripts/catalogue.ts write   rewrites the table blocks (pnpm catalogue)
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadCatalogue } from '../src/catalogue.ts';
import { Die } from '../src/die.ts';
import { writeErr, writeOut } from '../src/io.ts';
import { refreshSource, SOURCE_TABLES } from '../src/tables.ts';

const root = resolve(import.meta.dirname, '..');

async function main(command: string | undefined): Promise<void> {
    if (command !== 'write')
        throw new Die('usage: node scripts/catalogue.ts write');
    const catalogue = await loadCatalogue(root);
    // every file is checked before any is written
    const fresh = SOURCE_TABLES.map(([file, names]) => {
        const text = readFileSync(join(root, file), 'utf8');
        const result = refreshSource(file, names, text, catalogue);
        if (!result.ok) throw new Die(result.error);
        return { file, old: text, text: result.text };
    });
    for (const { file, old, text } of fresh) {
        if (old === text) continue;
        writeFileSync(join(root, file), text);
        writeOut(`rewrote ${file}\n`);
    }
}

try {
    await main(process.argv[2]);
} catch (e) {
    if (!(e instanceof Die)) throw e;
    writeErr(`error: ${e.message}\n`);
    process.exitCode = e.code;
}
