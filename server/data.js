import { readFileSync } from 'node:fs';

const DAY = 86_400_000;
export function isDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
export function datesBetween(from, to) {
  const dates = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += DAY) dates.push(new Date(t).toISOString().slice(0, 10));
  return dates;
}
const nonnegative = x => typeof x === 'number' && Number.isFinite(x) && x >= 0;
const count = x => nonnegative(x) && Number.isSafeInteger(x);
const identifier = x => typeof x === 'string' && x.trim() ? x.trim().toLowerCase() : null;
const key = r => JSON.stringify([r.date, r.service, r.region]);
const pair = r => JSON.stringify([r.service, r.region]);
// JSON.stringify alone collapses undefined and non-finite numbers into null.
const signature = r => JSON.stringify([r.requests, r.errors, r.p95_ms, r.cost_usd]
  .map(value => [typeof value, typeof value === 'number' && !Number.isFinite(value) ? String(value) : value]));

export const policies = {
  normalization: 'Trim and lowercase service and region identifiers.',
  duplicates: 'Keep one copy of identical observations at the date/service/region grain.',
  conflicts: 'Quarantine every record for a key with differing metric values.',
  invalidMetrics: 'Preserve unavailable or invalid metrics as null; never impute. Invalid request/error pairs cannot contribute to rates.',
  missing: 'Expect each observed service/region pair on each calendar day in the dataset span. Missing keys remain unavailable.',
  cost: 'Exclude invalid costs and their corresponding requests from cost efficiency.',
};

export function prepareData(input) {
  if (!Array.isArray(input)) throw new Error('Dataset must be an array');
  const groups = new Map(), pairs = new Map();
  const normalizedIdentifiers = [], invalidIdentity = [], missingLatency = [], invalidCost = [], invalidMetrics = [];
  input.forEach((raw, index) => {
    const row = index + 1;
    if (!raw || typeof raw !== 'object') { invalidIdentity.push({ row }); return; }
    const service = identifier(raw.service), region = identifier(raw.region);
    if (!isDate(raw.date) || !service || !region) {
      invalidIdentity.push({ row, date: typeof raw.date === 'string' ? raw.date : null,
        service: typeof raw.service === 'string' ? raw.service : null });
      return;
    }
    const ref = { row, date: raw.date, service, region };
    if (service !== raw.service || region !== raw.region) normalizedIdentifiers.push({ ...ref, originalService: raw.service, originalRegion: raw.region });
    const record = { ...ref, requests: raw.requests, errors: raw.errors, p95_ms: raw.p95_ms, cost_usd: raw.cost_usd };
    if (!pairs.has(pair(record))) pairs.set(pair(record), { service, region });
    const k = key(record);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(record);
  });
  const records = [], duplicates = [], conflicts = [];
  for (const group of groups.values()) {
    if (new Set(group.map(signature)).size > 1) {
      const { date, service, region } = group[0];
      conflicts.push({ date, service, region, rows: group.map(r => r.row) });
      continue;
    }
    const r = group[0];
    if (group.length > 1) duplicates.push({ date: r.date, service: r.service, region: r.region, keptRow: r.row, removedRows: group.slice(1).map(x => x.row) });
    const ref = { row: r.row, date: r.date, service: r.service, region: r.region };
    if (r.p95_ms == null) missingLatency.push(ref);
    if (!nonnegative(r.cost_usd)) invalidCost.push({ ...ref, value: r.cost_usd ?? null });
    const validCounts = count(r.requests) && count(r.errors) && r.errors <= r.requests;
    if (!validCounts || (r.p95_ms != null && !nonnegative(r.p95_ms))) invalidMetrics.push(ref);
    records.push({
      date: r.date, service: r.service, region: r.region,
      requests: count(r.requests) ? r.requests : null, errors: validCounts ? r.errors : null,
      p95_ms: nonnegative(r.p95_ms) ? r.p95_ms : null,
      cost_usd: nonnegative(r.cost_usd) ? r.cost_usd : null,
    });
  }
  records.sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service) || a.region.localeCompare(b.region));
  const allDates = [...new Set([...groups.values()].map(g => g[0].date))].sort();
  const dates = allDates.length ? datesBetween(allDates[0], allDates.at(-1)) : [];
  const serviceRegions = [...pairs.values()].sort((a, b) => a.service.localeCompare(b.service) || a.region.localeCompare(b.region));
  const missingObservations = [];
  for (const date of dates) for (const p of serviceRegions) {
    if (!groups.has(key({ date, ...p }))) missingObservations.push({ date, ...p });
  }
  const expected = dates.length * serviceRegions.length;
  const quality = {
    originalRecords: input.length, usableRecords: records.length, expectedObservations: expected,
    coverage: expected ? records.length / expected : null,
    accounting: {
      usable: records.length,
      removedDuplicates: duplicates.reduce((n, d) => n + d.removedRows.length, 0),
      quarantinedConflicts: conflicts.reduce((n, d) => n + d.rows.length, 0),
      invalidIdentity: invalidIdentity.length,
    },
    counts: {
      duplicateRecordsRemoved: duplicates.reduce((n, d) => n + d.removedRows.length, 0),
      conflictingGroups: conflicts.length, conflictingRecords: conflicts.reduce((n, d) => n + d.rows.length, 0),
      missingObservations: missingObservations.length, missingLatency: missingLatency.length,
      invalidCost: invalidCost.length, normalizedIdentifiers: normalizedIdentifiers.length,
      invalidIdentity: invalidIdentity.length, invalidMetrics: invalidMetrics.length,
    },
    issues: { duplicates, conflicts, missingObservations, missingLatency, invalidCost, normalizedIdentifiers, invalidIdentity, invalidMetrics },
    policies,
  };
  const metadata = { from: dates[0] ?? null, to: dates.at(-1) ?? null, dateCount: dates.length, availableDates: allDates,
    services: [...new Set(serviceRegions.map(p => p.service))], regions: [...new Set(serviceRegions.map(p => p.region))].sort(), serviceRegions };
  return { records, quality, metadata };
}

export function loadData(url = new URL('../service-usage.json', import.meta.url)) {
  return prepareData(JSON.parse(readFileSync(url, 'utf8')));
}
