import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { supportsNode } from '../../src/node-version.ts';

describe('the Node.js version check', () => {
    for (const version of ['20.19.0', '22.17.1'])
        it(`refuses ${version}`, () =>
            assert.equal(supportsNode(version), false));
    for (const version of ['22.18.0', '24.0.0', '26.13.1'])
        it(`accepts ${version}`, () =>
            assert.equal(supportsNode(version), true));
});
