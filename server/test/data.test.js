import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareData, loadData, isDate } from '../data.js';
import { summarize } from '../overview.js';

const row = (date, extra = {}) => ({ date, service: 'api', region: 'r1', requests: 1000, errors: 10, p95_ms: 100, cost_usd: 2, ...extra });

test('normalizes, deduplicates, quarantines conflicts and preserves missing metrics', () => {
  const a = row('2026-01-01');
  const data = prepareData([a, { ...a, service: ' API ' },
    row('2026-01-02'), row('2026-01-02', { errors: 20 }),
    row('2026-01-04', { p95_ms: null, cost_usd: -2 })]);
  assert.equal(data.records.length, 2);
  assert.equal(data.quality.expectedObservations, 4);
  assert.equal(data.quality.coverage, 0.5);
  assert.equal(data.quality.counts.duplicateRecordsRemoved, 1);
  assert.equal(data.quality.counts.conflictingRecords, 2);
  assert.deepEqual(data.quality.issues.missingObservations.map(x => x.date), ['2026-01-03']);
  assert.equal(data.quality.counts.normalizedIdentifiers, 1);
  assert.equal(data.records[1].p95_ms, null);
  assert.equal(data.records[1].cost_usd, null);
});

test('cost efficiency uses only requests with valid cost', () => {
  const { records } = prepareData([row('2026-01-01'), row('2026-01-02', { requests: 9000, cost_usd: -1 })]);
  const s = summarize(records);
  assert.equal(s.requests, 10000);
  assert.equal(s.errorRatePct, 0.2);
  assert.equal(s.costRequests, 1000);
  assert.equal(s.costPerMillionUsd, 2000);
  assert.equal(s.worstDailyP95Ms, 100);
  assert.equal(summarize([]).errorRatePct, null);
  assert.equal(summarize([]).costPerMillionUsd, null);
});

test('rejects invalid dates and isolates invalid counts', () => {
  assert.equal(isDate('2026-02-30'), false);
  const d = prepareData([row('2026-02-30'), row('2026-02-01', { errors: 1001 })]);
  assert.equal(d.quality.counts.invalidIdentity, 1);
  assert.equal(d.quality.counts.invalidMetrics, 1);
  assert.equal(d.records[0].errors, null);
  assert.equal(summarize(d.records).errorRatePct, null);
  assert.equal(summarize(d.records).costRequests, 1000);
});

test('supplied dataset reconciles without modifying the source', () => {
  const { quality, metadata } = loadData();
  assert.equal(quality.originalRecords, 241);
  assert.equal(quality.usableRecords, 238);
  assert.equal(quality.expectedObservations, 240);
  assert.equal(quality.counts.duplicateRecordsRemoved, 1);
  assert.equal(quality.counts.conflictingRecords, 2);
  assert.equal(quality.counts.missingObservations, 1);
  assert.equal(quality.counts.missingLatency, 2);
  assert.equal(quality.counts.invalidCost, 1);
  assert.equal(metadata.services.length, 8);
  assert.equal(metadata.dateCount, 30);
});
