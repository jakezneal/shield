import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { loadCatalogue } from '../../src/catalogue.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const catalogue = await loadCatalogue(ROOT);
const REPO = 'https://github.com/jakezneal/shield/blob/main/';

function read(rel: string): string {
    return readFileSync(join(ROOT, rel), 'utf8');
}

const docsDir = join(ROOT, 'docs');
const pages = existsSync(docsDir)
    ? readdirSync(docsDir)
          .filter((f) => f.endsWith('.md'))
          .map((f) => `docs/${f}`)
    : [];
const files = ['README.md', ...pages];

function withoutCode(text: string): string {
    return text.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, '');
}

// GitHub numbers repeated headings -1, -2, so the links must too.
function anchors(text: string): Set<string> {
    const seen = new Map<string, number>();
    const slugs = new Set<string>();
    for (const match of withoutCode(text).matchAll(
        /^#{1,6}[ \t]+(.+?)[ \t]*#*$/gm,
    )) {
        const base = (match[1] ?? '')
            .toLowerCase()
            .replace(/[^\p{L}\p{N} _-]/gu, '')
            .replace(/ /g, '-');
        const count = seen.get(base) ?? 0;
        seen.set(base, count + 1);
        slugs.add(count === 0 ? base : `${base}-${count}`);
    }
    return slugs;
}

function tableNames(text: string): Set<string> {
    return new Set(
        withoutCode(text)
            .split('\n')
            .filter((line) => line.startsWith('|'))
            .flatMap((line) => (line.split('|')[1] ?? '').split(','))
            .map((name) => name.trim()),
    );
}

function links(text: string): string[] {
    return [...withoutCode(text).matchAll(/\]\(([^)\s]+)\)/g)].map(
        (m) => m[1] ?? '',
    );
}

describe('docs', () => {
    it('has a page for every catalogue group', () => {
        for (const group of catalogue.groups)
            assert.ok(
                existsSync(join(ROOT, `docs/${group.id}.md`)),
                `docs/${group.id}.md is missing`,
            );
    });

    it('links every page from the README', () => {
        const readme = read('README.md');
        for (const page of pages)
            assert.ok(
                links(readme).some((l) => l.startsWith(`${REPO}${page}`)),
                `README.md doesn't link ${page}`,
            );
    });

    it("names every role on its group's page", () => {
        for (const role of catalogue.roles) {
            const page = existsSync(join(ROOT, `docs/${role.group}.md`))
                ? read(`docs/${role.group}.md`)
                : '';
            assert.ok(
                page.includes(`\`${role.id}\``),
                `docs/${role.group}.md doesn't name \`${role.id}\``,
            );
        }
    });

    for (const topic of ['models', 'tools-and-permissions']) {
        it(`names every role in docs/${topic}.md`, () => {
            const page = existsSync(join(ROOT, `docs/${topic}.md`))
                ? read(`docs/${topic}.md`)
                : '';
            const names = tableNames(page);
            for (const role of catalogue.roles)
                assert.ok(
                    names.has(role.name),
                    `docs/${topic}.md doesn't name ${role.name}`,
                );
        });
    }

    it('counts only whole role names in a table row, not prose or part of a name', () => {
        const page = read('docs/tools-and-permissions.md')
            .split('\n')
            .filter((l) => !/^\| (Architect|Designer|Writer)/.test(l))
            .join('\n');
        const names = tableNames(page);
        assert.ok(!names.has('Architect'));
        assert.ok(!names.has('Designer'));
        assert.ok(!names.has('Writer'));
        assert.ok(names.has('Information Architect'));
    });

    for (const file of files) {
        it(`has working links in ${file}`, () => {
            const text = read(file);
            for (const link of links(text)) {
                if (/^(https?:|mailto:)/.test(link) && !link.startsWith(REPO))
                    continue;
                const [rawPath = '', anchor] = (
                    link.startsWith(REPO) ? link.slice(REPO.length) : link
                ).split('#');
                const target = link.startsWith(REPO)
                    ? rawPath
                    : rawPath === ''
                      ? file
                      : join(dirname(file), rawPath);
                assert.ok(
                    existsSync(join(ROOT, target)),
                    `${file} links ${link}, which doesn't exist`,
                );
                if (anchor !== undefined && target.endsWith('.md'))
                    assert.ok(
                        anchors(read(target)).has(anchor),
                        `${file} links ${link}, which has no such heading`,
                    );
            }
        });
    }
});
