import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runBench } from '../../scripts/memory-bench.ts';

describe('memory retrieval benchmark', () => {
    const report = runBench();
    it('runs every case', () => {
        assert.equal(report.cases.length, 13);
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
    it('recall costs no more tokens than listing and getting', () => {
        assert.ok(
            report.recall.tokens <= report.recall.baselineTokens,
            `${report.recall.tokens} of ${report.recall.baselineTokens}`,
        );
    });
});
