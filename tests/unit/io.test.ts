import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createLineReader } from '../../src/io.ts';

function reader(chunks: string[]) {
    let i = 0;
    return createLineReader(() =>
        i < chunks.length ? Buffer.from(chunks[i++]!) : null,
    );
}

describe('reading lines from standard input', () => {
    it('returns one line at a time without its newline', () => {
        const r = reader(['one\ntwo\n']);
        assert.equal(r(), 'one');
        assert.equal(r(), 'two');
        assert.equal(r(), null);
    });

    it('joins a line split across chunks', () => {
        const r = reader(['on', 'e\nt', 'wo\n']);
        assert.equal(r(), 'one');
        assert.equal(r(), 'two');
    });

    it('returns an empty line as an empty string, and end of input as null', () => {
        const r = reader(['\n\nx\n']);
        assert.deepEqual([r(), r(), r(), r()], ['', '', 'x', null]);
    });

    it('returns a last line that has no newline, then null', () => {
        const r = reader(['a\nb']);
        assert.deepEqual([r(), r(), r()], ['a', 'b', null]);
    });

    it('keeps carriage returns and backslashes, like read -r', () => {
        assert.equal(reader(['a\\b\r\n'])(), 'a\\b\r');
    });

    it('decodes multi-byte characters split across chunks', () => {
        const bytes = Buffer.from('é\n');
        let i = 0;
        const parts = [bytes.subarray(0, 1), bytes.subarray(1)];
        const r = createLineReader(() =>
            i < parts.length ? parts[i++]! : null,
        );
        assert.equal(r(), 'é');
    });
});
