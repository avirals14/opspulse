import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../app.js';
import { loadData } from '../data.js';
import { createAnalytics } from '../overview.js';

test('latest-day analytics match supplied data', () => {
  const analytics = createAnalytics(loadData());
  const overview = analytics.overview();
  assert.equal(overview.date, '2026-10-30');
  assert.equal(overview.totals.requests, 1693167);
  assert.equal(overview.totals.errors, 12884);
  assert.ok(Math.abs(overview.kpis.errorRatePct - 0.7609408877) < 1e-9);
  assert.equal(overview.kpis.worstDailyP95Ms, 1389);
  assert.equal(overview.totals.worstP95Location.service, 'search');
  assert.equal(overview.metadata.availableDates.length, 30);
  assert.equal(overview.kpis.degradedServices, 1);
  assert.equal(overview.attention[0].service, 'search');
  assert.equal(overview.attention[0].detections[0].reasons.length, 2);
  assert.equal(overview.attention[0].detections[0].episodeStart, '2026-10-22');
  assert.equal(overview.attention[0].detections[0].consecutiveDays, 9);
  const history = analytics.history('2026-10-19', '2026-10-19', 'web-gateway');
  assert.equal(history.series[0].status, 'insufficient_data');
  assert.equal(history.series[0].requests, null);
});

test('HTTP endpoints validate inputs and keep history independent of overview', async t => {
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const get = path => fetch(base + path);
  const overview = await get('/api/overview?service=search');
  assert.equal(overview.status, 200);
  const body = await overview.json();
  assert.equal(body.services.length, 1);
  assert.equal(body.attention[0].detections[0].reasons.length, 2);
  const history = await (await get('/api/history?service=search')).json();
  assert.equal(history.series.length, 30);
  assert.equal(history.series.at(-1).status, 'degraded');
  assert.equal(history.daily.at(-1).errorRatePct, body.kpis.errorRatePct);
  assert.equal(history.daily.at(-1).baselines.p95Ms, 1019);
  const fleet = await (await get('/api/history?from=2026-10-30&to=2026-10-30')).json();
  assert.equal(fleet.daily[0].requests, 1693167);
  assert.equal(fleet.daily[0].worstDailyP95Ms, 1389);
  assert.equal(fleet.daily[0].baselines.p95Ms, null);
  assert.equal((await get('/api/quality')).status, 200);
  for (const path of ['/api/overview?date=2026-02-30', '/api/overview?service=unknown',
    '/api/overview?service=search&service=ledger', '/api/history?from=2026-10-20&to=2026-10-10',
    '/api/history?to=2027-01-01', '/api/quality?extra=1', '/api/overview?date=%E0%A4%A',
    '/api/overview?service[]=search', '/api/overview?date=', '/api/history?from=2026-10-02&from=2026-10-03']) {
    assert.equal((await get(path)).status, 400, path);
  }
  assert.equal((await get('/api/missing')).status, 404);
});
