export const DETECTION = Object.freeze({
  windowDays: 7, minHistory: 5, minRequests: 1000,
  errorRatio: 1.5, errorDeltaPp: 0.5, latencyRatio: 1.3, latencyDeltaMs: 100,
});
const DAY = 86_400_000;
const day = date => Date.parse(date) / DAY;
export function median(values) {
  if (!values.length) return null;
  const a = [...values].sort((x, y) => x - y);
  const mid = Math.floor(a.length / 2);
  return a.length % 2 ? a[mid] : a[mid - 1] / 2 + a[mid] / 2;
}
const groupKey = r => JSON.stringify([r.service, r.region]);
const change = (value, baseline) => {
  const result = baseline === 0 ? null : (value - baseline) / baseline * 100;
  return Number.isFinite(result) ? result : null;
};
// Allow a few floating-point rounding units at inclusive threshold boundaries.
const atLeast = (value, threshold) => Number.isFinite(value) && Number.isFinite(threshold)
  && (value >= threshold || threshold - value <= 4 * Number.EPSILON * Math.max(1, Math.abs(value), Math.abs(threshold)));

export function evaluate(current, history) {
  const t = DETECTION;
  const eligible = history.filter(r => groupKey(r) === groupKey(current)
    && day(r.date) < day(current.date) && day(r.date) >= day(current.date) - t.windowDays
    && r.requests != null && r.requests >= t.minRequests);
  const enoughVolume = current.requests != null && current.requests >= t.minRequests;
  const rateHistory = eligible.filter(r => r.errors != null).map(r => 100 * r.errors / r.requests);
  const latencyHistory = eligible.filter(r => r.p95_ms != null).map(r => r.p95_ms);
  const rate = enoughVolume && current.errors != null ? 100 * current.errors / current.requests : null;
  const latency = current.p95_ms;
  const rateBase = rateHistory.length >= t.minHistory ? median(rateHistory) : null;
  const latencyBase = latencyHistory.length >= t.minHistory ? median(latencyHistory) : null;
  const signals = {
    errorRate: { actual: rate, baseline: rateBase, changePct: rate != null && rateBase != null ? change(rate, rateBase) : null,
      evaluable: rate != null && rateBase != null, triggered: false },
    latency: { actual: latency, baseline: latencyBase, changePct: latency != null && latencyBase != null ? change(latency, latencyBase) : null,
      evaluable: enoughVolume && latency != null && latencyBase != null, triggered: false },
  };
  signals.errorRate.triggered = signals.errorRate.evaluable && atLeast(rate, t.errorRatio * rateBase) && atLeast(rate, rateBase + t.errorDeltaPp);
  signals.latency.triggered = signals.latency.evaluable && atLeast(latency, t.latencyRatio * latencyBase) && atLeast(latency, latencyBase + t.latencyDeltaMs);
  const reasons = [];
  if (signals.errorRate.triggered) reasons.push({ metric: 'errorRate', ...signals.errorRate,
    actions: ['Review error logs and request traces.', 'Check recent deployments and configuration changes.'],
    suggestion: 'Inspect error logs, request traces and recent configuration changes.' });
  if (signals.latency.triggered) reasons.push({ metric: 'latency', ...signals.latency,
    actions: ['Check dependency latency and timeouts.', 'Check recent deployments and configuration changes.'],
    suggestion: 'Inspect dependency latency, timeouts and recent deployments.' });
  const status = reasons.length ? 'degraded' : Object.values(signals).every(s => s.evaluable)
    ? 'no_degradation_detected' : 'insufficient_data';
  return { status, signals, reasons, episodeStart: null, consecutiveDays: 0 };
}

export function detectAll(records) {
  const groups = new Map(), result = new Map();
  for (const r of records) {
    const k = groupKey(r);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  for (const group of groups.values()) {
    const sorted = [...group].sort((a, b) => a.date.localeCompare(b.date));
    let previous = null;
    for (const r of sorted) {
      const detection = evaluate(r, sorted);
      if (detection.status === 'degraded') {
        const continues = previous && day(r.date) - day(previous.date) === 1 && previous.detection.status === 'degraded';
        detection.episodeStart = continues ? previous.detection.episodeStart : r.date;
        detection.consecutiveDays = continues ? previous.detection.consecutiveDays + 1 : 1;
      }
      previous = { date: r.date, detection };
      result.set(JSON.stringify([r.date, r.service, r.region]), detection);
    }
  }
  return result;
}
