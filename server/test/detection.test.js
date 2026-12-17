import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, detectAll, median } from '../detection.js';

const row = (day, extra = {}) => ({ date: '2026-01-' + String(day).padStart(2, '0'), service: 'api', region: 'r',
  requests: 10000, errors: 100, p95_ms: 100, cost_usd: 1, ...extra });
const history = [1, 2, 3, 4, 5, 6, 7].map(d => row(d));

test('compares against prior median and requires both thresholds per signal', () => {
  assert.equal(median([9, 1, 3, 5]), 4);
  const d = evaluate(row(8, { errors: 200, p95_ms: 250 }), history);
  assert.equal(d.status, 'degraded');
  assert.equal(d.signals.errorRate.baseline, 1);
  assert.equal(d.signals.errorRate.changePct, 100);
  assert.equal(d.signals.latency.changePct, 150);
  assert.equal(d.reasons.length, 2);
  const small = evaluate(row(8, { errors: 140, p95_ms: 140 }), history);
  assert.equal(small.status, 'no_degradation_detected');
  const absolute = evaluate(row(8, { errors: 200, p95_ms: 150 }), history);
  assert.equal(absolute.signals.latency.triggered, false);
});

test('missing history, low volume and missing metrics do not imply health', () => {
  assert.equal(evaluate(row(8), history.slice(0, 4)).status, 'insufficient_data');
  assert.equal(evaluate(row(8, { requests: 999 }), history).status, 'insufficient_data');
  assert.equal(evaluate(row(8, { p95_ms: null }), history).status, 'insufficient_data');
  assert.equal(evaluate(row(8), [...history.slice(0, 4), row(8), row(9)]).status, 'insufficient_data');
  const zero = evaluate(row(8, { errors: 100 }), history.map(r => ({ ...r, errors: 0 })));
  assert.equal(zero.signals.errorRate.changePct, null);
  assert.equal(zero.signals.errorRate.triggered, true);
});

test('episodes reset across missing calendar days', () => {
  const rows = [...history, ...[8, 9, 11].map(d => row(d, { errors: 400, p95_ms: 500 }))];
  const d = detectAll(rows);
  const get = date => d.get(JSON.stringify([date, 'api', 'r']));
  assert.equal(get('2026-01-09').episodeStart, '2026-01-08');
  assert.equal(get('2026-01-09').consecutiveDays, 2);
  assert.equal(get('2026-01-11').episodeStart, '2026-01-11');
  assert.equal(get('2026-01-11').consecutiveDays, 1);
});
