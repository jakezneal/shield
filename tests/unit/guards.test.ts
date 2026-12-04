import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isErrnoException, isObject } from '../../src/guards.ts';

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

describe('isObject', () => {
    it('accepts an object, and a list so that a path can index into it', () => {
        assert.ok(isObject({ a: 1 }));
        assert.ok(isObject(['a']));
    });

    it('refuses null, undefined, a string and a number', () => {
        for (const other of [null, undefined, 'a', 1])
            assert.equal(isObject(other), false);
    });
});
