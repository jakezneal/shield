import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runBench } from '../../scripts/memory-bench.ts';

describe('memory retrieval benchmark', () => {
    const report = runBench();
    it('runs every case', () => {
        assert.equal(report.cases.length, 14);
    });
    for (const result of report.cases) {
        it(`${result.name} prints every mandatory record in full`, () => {
            assert.deepEqual(result.missingMandatory, []);
        });
        it(`${result.name} shows or names every expected record`, () => {
            assert.deepEqual(result.missingExpected, []);
        });
    }
    it('has a full-length plan with more matches than the limit', () => {
        const long = report.cases.find((r) => r.name === 'developer-long-plan');
        assert.ok(long !== undefined);
        assert.ok(long.planBytes >= 10_000 && long.planBytes <= 30_000);
        assert.ok(long.cut > 0, String(long.cut));
    });
    // Within 10, not exactly row 8: the case's 7 high-priority matches rank first by design, and fixtures added later may add more.
    it('puts the key record for a long plan and migrated records in the first 10 rows', () => {
        const migrated = report.cases.find(
            (r) => r.name === 'developer-long-plan-migrated',
        );
        assert.ok(migrated !== undefined);
        assert.ok(
            migrated.planBytes >= 20_000 && migrated.planBytes <= 45_000,
            String(migrated.planBytes),
        );
        assert.deepEqual(migrated.missingTop, []);
    });
    it('recall costs no more tokens than listing and getting', () => {
        assert.ok(
            report.recall.tokens <= report.recall.baselineTokens,
            `${report.recall.tokens} of ${report.recall.baselineTokens}`,
        );
    });
});
