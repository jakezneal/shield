#!/usr/bin/env node
// The npm package's bin. It runs only as compiled dist/src/cli.js, since Node won't strip types under node_modules.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { supportsNode } from './node-version.ts';

if (!supportsNode(process.versions.node)) {
    process.stderr.write(
        "error: shield's installer needs Node.js 22.18 or later\n",
    );
    process.exit(1);
}

// Imported only after the version check, so an older Node gets the error above.
const { main } = await import('./install.ts');
// Node gives a bin reached through a node_modules/.bin link its real path here.
const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
process.exit(
    await main(process.argv.slice(2), root, {
        program: 'shield',
        catalogue: 'dist/catalogue.js',
    }),
);
