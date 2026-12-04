import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { refused } from '../helpers/docs.ts';
import { lines, read } from '../helpers/fs.ts';
import { fakeSource, instFrom, project, work } from '../helpers/run.ts';

const NEST = `# Nest test

before
<!-- role: architect -->
outer
<!-- role: !tester -->
inner
<!-- /role -->
after inner
<!-- /role -->
after all
`;

describe('Nested markers', () => {
    const NM = () => join(work(), 'nest-src');
    const doc = () => join(NM(), '.agents/nest-test.md');
    const nestLines = (roles: string) => {
        const dir = project(`nest-${roles.replaceAll(',', '-')}`);
        if (instFrom(NM(), '--project', dir, '--roles', roles).status !== 0)
            return '';
        return lines(read(join(dir, '.agents/nest-test.md')))
            .filter((l) => l !== '')
            .map((l) => `${l} `)
            .join('');
    };

    it('with the outer role and without the inner condition, every line is kept', () => {
        fakeSource(NM());
        writeFileSync(doc(), NEST);
        assert.equal(
            nestLines('architect'),
            '# Nest test before outer inner after inner after all ',
        );
    });
    it('with both roles, the inner block is dropped and the outer lines are kept', () =>
        assert.equal(
            nestLines('architect,tester'),
            '# Nest test before outer after inner after all ',
        ));
    it('without the outer role, the whole block is dropped', () =>
        assert.equal(nestLines('tester'), '# Nest test before after all '));
    refused(
        'an unclosed inner block',
        'nest-test.md',
        'architect,tester',
        NM,
        () => {
            const head = lines(read(doc()))
                .slice(0, 7)
                .map((l) => `${l}\n`)
                .join('');
            writeFileSync(doc(), `${head}inner\n<!-- /role -->\n`);
        },
    );
    refused(
        'an extra closing marker',
        'nest-test.md',
        'architect,tester',
        NM,
        () => writeFileSync(doc(), '# Nest test\n<!-- /role -->\n'),
    );
});
