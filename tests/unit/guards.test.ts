import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isErrnoException, isRecord } from '../../src/guards.ts';

describe('isErrnoException', () => {
    it('accepts an error with a code', () => {
        assert.ok(
            isErrnoException(
                Object.assign(new Error('gone'), { code: 'ENOENT' }),
            ),
        );
    });

    it('refuses null, a string and a plain object', () => {
        for (const other of [null, 'ENOENT', { code: 'ENOENT' }])
            assert.equal(isErrnoException(other), false);
    });
});

describe('isRecord', () => {
    it('accepts an object, and a list so that a path can index into it', () => {
        assert.ok(isRecord({ a: 1 }));
        assert.ok(isRecord(['a']));
    });

    it('refuses null, undefined, a string and a number', () => {
        for (const other of [null, undefined, 'a', 1])
            assert.equal(isRecord(other), false);
    });
});
