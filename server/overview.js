import { datesBetween } from './data.js';
import { detectAll, DETECTION } from './detection.js';

const recordKey = r => JSON.stringify([r.date, r.service, r.region]);
const ratio = (n, d, scale = 1) => {
  if (n == null || d == null || d <= 0) return null;
  const result = n / d * scale;
  return Number.isFinite(result) ? result : null;
};
const sum = values => {
  if (!values.length) return null;
  const total = values.reduce((a, b) => a + b, 0);
  return Number.isFinite(total) ? total : null;
};
const valid = n => typeof n === 'number' && Number.isFinite(n);

export function summarize(records) {
  const counts = records.filter(r => valid(r.requests) && valid(r.errors));
  const allCosts = records.filter(r => valid(r.cost_usd));
  const costs = allCosts.filter(r => valid(r.requests));
  const latencies = records.map(r => r.p95_ms).filter(valid);
  const requests = sum(records.filter(r => valid(r.requests)).map(r => r.requests));
  const rateRequests = sum(counts.map(r => r.requests)), errors = sum(counts.map(r => r.errors));
  const costUsd = sum(allCosts.map(r => r.cost_usd)), costEligibleUsd = sum(costs.map(r => r.cost_usd));
  const costRequests = sum(costs.map(r => r.requests));
  const worst = records.filter(r => valid(r.p95_ms)).reduce((best, r) => !best || r.p95_ms > best.p95_ms ? r : best, null);
  return { requests, errors, rateRequests, errorRatePct: ratio(errors, rateRequests, 100),
    worstDailyP95Ms: latencies.length ? Math.max(...latencies) : null,
    worstP95Location: worst ? { service: worst.service, region: worst.region, date: worst.date } : null,
    costUsd, costEligibleUsd, costRequests, costPerMillionUsd: costEligibleUsd == null ? null : ratio(costEligibleUsd, costRequests, 1_000_000),
    observations: records.length, latencyObservations: latencies.length, costObservations: allCosts.length };
}

export function createAnalytics(data) {
  const { records, metadata, quality } = data;
  const detections = detectAll(records);
  const enriched = records.map(r => ({ ...r, detection: detections.get(recordKey(r)) }));
  function serviceDay(date, service) {
    const rows = enriched.filter(r => r.date === date && r.service === service);
    const expectedRegions = metadata.serviceRegions.filter(p => p.service === service).length;
    const degraded = rows.filter(r => r.detection.status === 'degraded');
    const status = degraded.length ? 'degraded' : rows.length < expectedRegions || rows.some(r => r.detection.status === 'insufficient_data')
      ? 'insufficient_data' : 'no_degradation_detected';
    return { date, service, regions: rows.map(r => r.region), ...summarize(rows), status,
      detections: rows.map(r => ({ region: r.region, ...r.detection })) };
  }
  function overview(date = metadata.to, service = null) {
    const services = (service ? [service] : metadata.services).map(s => serviceDay(date, s));
    const fleet = enriched.filter(r => r.date === date);
    const fleetTotals = summarize(fleet);
    const selected = fleet.filter(r => !service || r.service === service);
    const totals = summarize(selected);
    const attention = services.filter(s => s.status === 'degraded').map(s => ({
      service: s.service, detections: s.detections.filter(d => d.status === 'degraded'),
      impact: {
        failedRequestsPct: ratio(s.errors, fleetTotals.errors, 100),
        requestVolumePct: ratio(s.requests, fleetTotals.requests, 100),
      },
      suggestions: [...new Set(s.detections.flatMap(d => d.reasons.flatMap(r => r.actions)))],
    }));
    const strength = item => item.detections.reduce((n, d) => n + d.reasons.length, 0);
    const errorDelta = item => Math.max(0, ...item.detections.map(d => d.signals.errorRate.changePct ?? 0));
    const latencyDelta = item => Math.max(0, ...item.detections.map(d => d.signals.latency.changePct ?? 0));
    attention.sort((a, b) => strength(b) - strength(a) || errorDelta(b) - errorDelta(a) || latencyDelta(b) - latencyDelta(a) || a.service.localeCompare(b.service));
    return { metadata, date, service, kpis: { degradedServices: attention.length, serviceCount: services.length,
      errorRatePct: totals.errorRatePct, worstDailyP95Ms: totals.worstDailyP95Ms }, totals, fleetTotals, services, attention, detectionPolicy: DETECTION,
      quality: { coverage: quality.coverage, counts: quality.counts } };
  }
  function history(from = metadata.from, to = metadata.to, service = null) {
    const names = service ? [service] : metadata.services;
    const dates = datesBetween(from, to);
    const series = dates.flatMap(date => names.map(s => serviceDay(date, s)));
    const daily = dates.map(date => {
      const rows = enriched.filter(r => r.date === date && (!service || r.service === service));
      const singleRegion = service && metadata.serviceRegions.filter(p => p.service === service).length === 1;
      const detection = singleRegion && rows.length === 1 ? rows[0].detection : null;
      const summaries = series.filter(s => s.date === date);
      const status = summaries.some(s => s.status === 'degraded') ? 'degraded'
        : summaries.some(s => s.status === 'insufficient_data') ? 'insufficient_data' : 'no_degradation_detected';
      return { date, ...summarize(rows), status, baselines: {
        errorRatePct: detection?.signals.errorRate.baseline ?? null,
        p95Ms: detection?.signals.latency.baseline ?? null,
      } };
    });
    return { from, to, service, series, daily };
  }
  return { overview, history, quality, metadata };
}
