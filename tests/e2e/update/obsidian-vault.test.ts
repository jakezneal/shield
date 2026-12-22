import assert from 'node:assert/strict';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
    dropLines,
    isFile,
    lines,
    manifestMatches,
    read,
} from '../helpers/fs.ts';
import { fakeSource, inst, instFrom, project, work } from '../helpers/run.ts';

const OLD = '.agents/templates/memory-record.md';
const NEW = '.memory/templates/memory-record.md';

const listed = (dir: string, file: string) =>
    lines(read(join(dir, '.agents/shield.manifest'))).some((l) =>
        l.endsWith(`  ${file}`),
    );

/** shield's source as it was before the template moved and the section gained its Obsidian line. */
function oldSource(): string {
    const S = fakeSource(join(work(), 'source-old-layout'));
    mkdirSync(join(S, '.agents/templates'), { recursive: true });
    renameSync(join(S, NEW), join(S, OLD));
    const managed = join(S, 'src/managed.ts');
    writeFileSync(managed, read(managed).replace(`'${NEW}'`, `'${OLD}'`));
    dropLines(join(S, 'templates/gitignore.block'), /^\.memory\/\.obsidian\/$/);
    return S;
}

describe('Updating an install from before the vault', () => {
    const P = project('update-obsidian-vault');
    let before = '';

    it('the old source installs the old layout', () => {
        writeFileSync(join(P, '.gitignore'), 'node_modules\n');
        const r = instFrom(
            oldSource(),
            '--project',
            P,
            '--roles',
            'engineering',
            '--tickets',
            'local',
        );
        assert.equal(r.status, 0, r.out);
        assert.ok(isFile(join(P, OLD)));
        assert.ok(!isFile(join(P, NEW)));
        writeFileSync(
            join(P, '.gitignore'),
            `${read(join(P, '.gitignore'))}dist\n`,
        );
        before = read(join(P, '.gitignore'));
        assert.ok(before.includes('.shield/\n# shield:end\n'), before);
    });
    it('--update succeeds', () => {
        const r = inst('--project', P, '--update');
        assert.equal(r.status, 0, r.out);
    });
    it('removes the old template and keeps the ticket templates', () => {
        assert.ok(!isFile(join(P, OLD)));
        for (const f of ['ticket.md', 'queue.md'])
            assert.ok(isFile(join(P, '.agents/templates', f)), f);
    });
    it('installs the new template and lists it in the manifest', () => {
        assert.ok(isFile(join(P, NEW)));
        assert.ok(listed(P, NEW));
        assert.ok(!listed(P, OLD));
    });
    it('adds the Obsidian line to the section and changes nothing else', () =>
        assert.equal(
            read(join(P, '.gitignore')),
            before.replace(
                '.shield/\n# shield:end\n',
                '.shield/\n.memory/.obsidian/\n# shield:end\n',
            ),
        ));
    it('the manifest matches the files', () => assert.ok(manifestMatches(P)));
});
