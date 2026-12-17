import test from 'node:test';
import assert from 'node:assert/strict';
import { loadData, prepareData } from '../data.js';
import { createAnalytics, summarize } from '../overview.js';
import { evaluate } from '../detection.js';

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' != ' + expected);
const row = (date, extra = {}) => ({ date, service: 'api', region: 'r', requests: 10000, errors: 100, p95_ms: 1000, cost_usd: 2, ...extra });

test('impact uses unfiltered fleet denominators on the selected date', () => {
  const analytics = createAnalytics(loadData());
  const all = analytics.overview('2026-10-30');
  const filtered = analytics.overview('2026-10-30', 'search');
  assert.equal(filtered.totals.requests, 276439);
  assert.equal(filtered.fleetTotals.requests, 1693167);
  assert.equal(filtered.fleetTotals.errors, 12884);
  close(filtered.attention[0].impact.failedRequestsPct, 991100 / 12884);
  close(filtered.attention[0].impact.requestVolumePct, 27643900 / 1693167);
  assert.deepEqual(filtered.attention[0].impact, all.attention[0].impact);
  assert.equal(new Set(filtered.attention[0].suggestions).size, filtered.attention[0].suggestions.length);
});

test('zero denominators are unavailable and invalid errors do not erase valid volume', () => {
  const { records } = prepareData([row('2026-01-01', { requests: 50, errors: null }),
    row('2026-01-02', { requests: 0, errors: 0, cost_usd: 0 })]);
  const s = summarize(records);
  assert.equal(s.requests, 50);
  assert.equal(s.rateRequests, 0);
  assert.equal(s.errorRatePct, null);
  assert.equal(s.costRequests, 50);
  const zero = createAnalytics(prepareData([row('2026-01-01', { requests: 0, errors: 0, cost_usd: 0 })])).overview();
  assert.equal(zero.kpis.errorRatePct, null);
  assert.equal(zero.totals.costPerMillionUsd, null);
  assert.equal(summarize([{ requests: 1, errors: 0, cost_usd: Number.MAX_VALUE },
    { requests: 1, errors: 0, cost_usd: Number.MAX_VALUE }]).costUsd, null);
});

test('input is immutable and non-finite metrics are quarantined or null', () => {
  const original = Object.freeze([Object.freeze(row('2026-01-01', { service: ' API ', p95_ms: Infinity, cost_usd: NaN }))]);
  const data = prepareData(original);
  assert.equal(original[0].service, ' API ');
  assert.equal(data.records[0].service, 'api');
  assert.equal(data.records[0].p95_ms, null);
  assert.equal(data.records[0].cost_usd, null);
  const conflict = prepareData([row('2026-01-01', { p95_ms: null }), row('2026-01-01', { p95_ms: Infinity })]);
  assert.equal(conflict.records.length, 0);
  assert.equal(conflict.quality.counts.conflictingRecords, 2);
});

test('threshold boundaries are inclusive and require both conditions', () => {
  const history = [1, 2, 3, 4, 5].map(d => row('2026-01-0' + d));
  const at = evaluate(row('2026-01-06', { errors: 150, p95_ms: 1300 }), history);
  assert.equal(at.signals.errorRate.triggered, true);
  assert.equal(at.signals.latency.triggered, true);
  const below = evaluate(row('2026-01-06', { errors: 149, p95_ms: 1299 }), history);
  assert.equal(below.status, 'no_degradation_detected');
  const decimalBoundary = evaluate(row('2026-01-06', { errors: 140 }), history.map(r => ({ ...r, errors: 90 })));
  assert.equal(decimalBoundary.signals.errorRate.triggered, true);
  const zero = evaluate(row('2026-01-06', { errors: 50, p95_ms: 100 }), history.map(r => ({ ...r, errors: 0, p95_ms: 0 })));
  assert.equal(zero.reasons.length, 2);
  assert.equal(zero.signals.latency.changePct, null);
});

test('historical scenarios preserve gaps, quarantines and incident boundaries', () => {
  const a = createAnalytics(loadData());
  const service = (date, name) => a.overview(date, name).services[0];
  assert.equal(service('2026-10-01', 'search').status, 'insufficient_data');
  assert.equal(service('2026-10-21', 'search').status, 'no_degradation_detected');
  const start = service('2026-10-22', 'search').detections[0];
  assert.equal(start.episodeStart, '2026-10-22');
  assert.equal(start.consecutiveDays, 1);
  assert.equal(service('2026-10-05', 'media-resize').worstDailyP95Ms, null);
  assert.equal(service('2026-10-09', 'search').costUsd, null);
  assert.equal(service('2026-10-15', 'auth-api').worstDailyP95Ms, null);
  assert.equal(service('2026-10-19', 'payments-api').requests, null);
  assert.equal(service('2026-10-19', 'web-gateway').status, 'insufficient_data');
  assert.equal(a.overview('2026-10-19').totals.requests, 953777);
  assert.equal(a.overview('2026-10-19').totals.errors, 3404);
  const history = a.history('2026-10-01', '2026-10-21', 'search');
  assert.equal(history.daily.at(-1).date, '2026-10-21');
  assert.ok(history.daily.every(d => d.date <= '2026-10-21'));
});
