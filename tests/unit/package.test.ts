import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { z } from 'zod';

const ROOT = resolve(import.meta.dirname, '../..');

const Manifest = z.object({
    name: z.string(),
    private: z.unknown().optional(),
    version: z.string(),
    bin: z.record(z.string(), z.string()).optional(),
    exports: z.unknown().optional(),
    main: z.unknown().optional(),
    module: z.unknown().optional(),
    types: z.unknown().optional(),
    files: z.array(z.string()).optional(),
    scripts: z.record(z.string(), z.string()),
    dependencies: z.record(z.string(), z.string()),
    devDependencies: z.record(z.string(), z.string()),
    engines: z.object({ node: z.string() }),
    publishConfig: z.object({ access: z.string() }).optional(),
    license: z.string(),
});

const manifest = Manifest.parse(
    JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')),
);

describe('package.json', () => {
    it('is the public @jakezneal/shield package', () => {
        assert.equal(manifest.name, '@jakezneal/shield');
        assert.equal(manifest.private, undefined);
        assert.deepEqual(manifest.publishConfig, { access: 'public' });
    });

    it('has the version in VERSION', () =>
        assert.equal(
            manifest.version,
            readFileSync(join(ROOT, 'VERSION'), 'utf8').trim(),
        ));

    it('is under the MIT licence', () => assert.equal(manifest.license, 'MIT'));

    it('ships the MIT licence text', () =>
        assert.equal(
            readFileSync(join(ROOT, 'LICENSE'), 'utf8').split('\n')[0],
            'MIT License',
        ));

    it('runs the compiled cli as its shield bin', () =>
        assert.deepEqual(manifest.bin, { shield: './dist/src/cli.js' }));

    it('exports only the catalogue and its manifest', () => {
        assert.deepEqual(manifest.exports, {
            './catalogue': {
                types: './dist/src/public-catalogue.d.ts',
                default: './dist/src/public-catalogue.js',
            },
            './package.json': './package.json',
        });
        assert.equal(manifest.main, undefined);
        assert.equal(manifest.module, undefined);
        assert.equal(manifest.types, undefined);
    });

    it('emits type declarations when built', () =>
        assert.equal(
            z
                .object({
                    compilerOptions: z.object({ declaration: z.boolean() }),
                })
                .parse(
                    JSON.parse(
                        readFileSync(join(ROOT, 'tsconfig.build.json'), 'utf8'),
                    ),
                ).compilerOptions.declaration,
            true,
        ));

    it('needs only zod at run time', () =>
        assert.deepEqual(manifest.dependencies, { zod: '4.6.7' }));

    it('pins every dependency to an exact version', () => {
        for (const [name, version] of Object.entries({
            ...manifest.dependencies,
            ...manifest.devDependencies,
        }))
            assert.match(version, /^\d+\.\d+\.\d+$/, name);
    });

    it('needs Node.js 22.18 or later', () =>
        assert.equal(manifest.engines.node, '>=22.18'));

    it('packs only what installs need, built at pack time', () => {
        assert.deepEqual(manifest.files, [
            '.agents',
            '.claude/agents',
            '.claude/hooks',
            '.claude/skills',
            '.claude/shield-mechanics.md',
            '.codex/shield-mechanics.md',
            '.cursor/shield-mechanics.md',
            '.memory',
            '.skills',
            'templates',
            'dist',
            'VERSION',
            'CHANGELOG.md',
        ]);
        assert.equal(manifest.scripts.prepack, 'pnpm build');
        assert.equal(
            manifest.scripts.build,
            'rm -rf dist && tsc -p tsconfig.build.json',
        );
    });
});
