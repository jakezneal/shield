import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Die } from './die.ts';
import { type Catalogue, validateCatalogue } from './schema.ts';

export type { Catalogue, Group, Role } from './schema.ts';

export async function loadCatalogue(
    srcDir: string,
    file = 'catalogue.ts',
): Promise<Catalogue> {
    const path = join(srcDir, file);
    if (!existsSync(path))
        throw new Die(
            `shield's role catalogue wasn't found (${file} in ${srcDir})`,
        );
    let module: { catalogue?: unknown };
    try {
        module = await import(pathToFileURL(path).href);
    } catch (e) {
        const reason = (e instanceof Error ? e.message : String(e))
            .split('\n')
            .find((l) => l.trim() !== '');
        throw new Die(
            `${file} couldn't be loaded (${reason?.trim() ?? 'no reason given'})`,
        );
    }
    if (module.catalogue === undefined)
        throw new Die(`${file} doesn't export a catalogue`);
    return validateCatalogue(module.catalogue);
}

/** "" if there is no such role. */
export function roleName(catalogue: Catalogue, id: string): string {
    return catalogue.roles.find((r) => r.id === id)?.name ?? '';
}
