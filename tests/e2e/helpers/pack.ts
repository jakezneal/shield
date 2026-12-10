import {
    cpSync,
    mkdirSync,
    readdirSync,
    realpathSync,
    symlinkSync,
} from 'node:fs';
import { join } from 'node:path';
import { fakeSource, ROOT, run } from './run.ts';

export interface Packed {
    tarball: string;
    /** The package as a project's node_modules holds it. */
    pkg: string;
    /** node_modules/.bin/shield, linked to the package's bin. */
    bin: string;
}

/** Packs a copy of shield's source and installs the tarball by hand into a consumer's node_modules. */
export function pack(dir: string): Packed {
    const src = fakeSource(join(dir, 'source'));
    for (const f of [
        'tsconfig.json',
        'tsconfig.build.json',
        'README.md',
        'CHANGELOG.md',
        'LICENSE',
    ])
        cpSync(join(ROOT, f), join(src, f));
    const out = join(dir, 'tarball');
    mkdirSync(out);
    const packed = run('pnpm', [
        '--dir',
        src,
        'pack',
        '--pack-destination',
        out,
    ]);
    if (packed.status !== 0)
        throw new Error(`pnpm pack failed:\n${packed.out}`);
    const [name] = readdirSync(out);
    if (name === undefined) throw new Error('pnpm pack wrote no tarball');
    const tarball = join(out, name);

    const modules = join(dir, 'consumer/node_modules');
    const pkg = join(modules, '@jakezneal/shield');
    mkdirSync(pkg, { recursive: true });
    const extracted = run('tar', [
        '-xzf',
        tarball,
        '-C',
        pkg,
        '--strip-components=1',
    ]);
    if (extracted.status !== 0)
        throw new Error(`tar failed:\n${extracted.out}`);
    symlinkSync(
        realpathSync(join(ROOT, 'node_modules/zod')),
        join(modules, 'zod'),
    );
    mkdirSync(join(modules, '.bin'));
    const bin = join(modules, '.bin/shield');
    symlinkSync('../@jakezneal/shield/dist/src/cli.js', bin);
    return { tarball, pkg, bin };
}
