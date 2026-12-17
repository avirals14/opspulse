# OpsPulse

[![CI](https://github.com/avirals14/opspulse/actions/workflows/ci.yml/badge.svg)](https://github.com/avirals14/opspulse/actions/workflows/ci.yml)

[Live demo](https://opspulse-bg53.onrender.com/)

If deployed on Render's free instance, the demo may take a little longer to load after inactivity while the service starts.

OpsPulse helps an operations lead identify which services need investigation during a ten-minute morning review. It uses the supplied historical JSON dataset and does not receive live telemetry.

![OpsPulse desktop dashboard](docs/dashboard-desktop.jpg)

## Quick start

Requires Node.js 22.12 or later in the Node.js 22 release line, and npm.

```sh
npm ci
npm start
```

Open http://localhost:3001. The start command builds the frontend and serves it with the API on one port. For development, run `npm run dev` and open http://127.0.0.1:5173. The optional `PORT` variable changes the API port.

```sh
npm test
npm run build
npm run verify:startup
```

Startup verification uses ports 3001 and 5173 and checks both modes over HTTP. `npm run snapshot:overview` also refreshes the saved API example.

## Stack and architecture

React, Vite, JavaScript, Tailwind CSS, Recharts and Lucide React power the interface. Express serves the API and built assets. Node's built-in test runner covers data processing and HTTP routes.

```text
service-usage.json → validation and normalization → detection and aggregation
                                                    ↓
React dashboard ← /api/overview, /api/history, /api/quality
```

Data is loaded once into memory. The application needs no database, credentials or external runtime services.

## API

| Endpoint | Parameters |
| --- | --- |
| `GET /api/overview` | Optional `date`, `service`; defaults to latest snapshot |
| `GET /api/history` | Optional `from`, `to`, `service`; defaults to full dataset |
| `GET /api/quality` | None, full-dataset quality report and policies |

```text
/api/overview?date=2026-10-30&service=search
/api/history?from=2026-10-01&to=2026-10-21&service=search
/api/quality
```

Dates are inclusive ISO calendar dates within the dataset span. Invalid, duplicate or unknown parameters return 400. Unknown API routes return 404. The dashboard caps chart history at the selected snapshot. The quality report always describes the full dataset.

## Metrics and impact

- Degraded services counts distinct services with at least one flagged region.
- Error rate is 100 × summed valid errors / corresponding requests with valid error counts.
- Worst daily p95 is the maximum observed regional daily p95. Percentiles cannot be combined into a true fleet-wide p95 without the underlying latency distribution.
- Incident impact is 100 × service errors / fleet valid errors and 100 × service requests / fleet valid requests on the snapshot date. Fleet denominators remain unfiltered by service selection.
- Cost per million is 1,000,000 × valid cost / requests from observations with valid cost and known requests. Zero denominators yield null.

On October 30, search contributes 9,911 of 12,884 failed requests and 276,439 of 1,693,167 requests.

## Data quality

The 241 source records yield 238 usable observations out of 240 expected daily service/region keys. One exact duplicate is removed, two conflicting records are quarantined, and one key is missing. Two latency values are missing, one cost is negative, and one identifier needs case normalization.

Identifiers are trimmed and lowercased. Conflicting records have no authoritative revision information, so neither is selected. Missing observations and invalid metrics remain unavailable. No values are imputed. The expected grid assumes each observed service/region pair reports daily. Issue categories can overlap, while the quality report's accounting partitions source records.

## Detection

For each service and region, compare the current observation with the median of the preceding seven calendar days. Each signal requires at least five historical observations and at least 1,000 requests in each observation used.

- Error rate flags at ≥1.5× baseline and ≥0.5 percentage points above baseline.
- Latency flags at ≥1.3× baseline and ≥100 ms above baseline.

Either signal flags the day. Consecutive episodes reset on missing or unflagged days. A zero baseline permits an absolute-threshold flag but makes relative change unavailable. Insufficient evidence is reported explicitly.

These thresholds are heuristics, not contractual SLOs. Rolling baselines can gradually absorb sustained degradation. Suggestions identify investigation areas and do not establish root cause.

## Limitations and next improvement

Daily aggregates cannot identify individual failed requests or root causes. Fleet-wide median overlays are omitted because regional medians cannot be combined correctly. Multi-region services also omit the overlay.

With more time, add a fixed pre-incident reference window alongside the rolling baseline to keep long-running incidents visible after the rolling window adapts.

Use the theme button in the header to switch between dark and light mode. The preference is saved in the browser when storage is available.

## Verification and assistance

Tests cover fixtures, supplied-data scenarios, threshold boundaries, impact denominators, quality handling and HTTP validation. Browser captures include the [light theme](docs/dashboard-light.jpg), [desktop overview](docs/dashboard-desktop.jpg), [service trend](docs/dashboard-trend.jpg) and [mobile layout](docs/dashboard-mobile.jpg).

Codex assisted with analysis, implementation, tests, browser verification and documentation across the three approved phases. The reported verification results come from commands and browser interactions performed during those phases.
