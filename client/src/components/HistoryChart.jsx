import React from 'react';
import { CalendarDays, ChartNoAxesCombined, Layers3, SlidersHorizontal } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmt } from '../format';
import { apiPath, useApi } from '../useApi';
import { LoadState, SectionHeading, Select } from './Shared';

const metrics = {
  errorRatePct: { label: 'Error rate', format: fmt.percent, baseline: 'errorRatePct', unit: '%' },
  worstDailyP95Ms: { label: 'Daily p95 latency', format: fmt.ms, baseline: 'p95Ms', unit: ' ms' },
  requests: { label: 'Requests', format: fmt.number, unit: '' },
  costUsd: { label: 'Cost', format: fmt.money, unit: '$' },
  costPerMillionUsd: { label: 'Cost / million requests', format: fmt.money, unit: '$' },
};
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const axisPercent = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
function tick(value, metric) {
  if (metric === 'errorRatePct') return axisPercent.format(value) + '%';
  if (metric === 'worstDailyP95Ms') return compact.format(value) + ' ms';
  if (metric === 'costUsd' || metric === 'costPerMillionUsd') return '$' + compact.format(value);
  return compact.format(value);
}
function ChartTip({ active, payload, metric }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return <div className="chart-tooltip">
    <strong>{fmt.date(p.date)}</strong>
    <div><span><i className="legend-dot violet" />Actual</span><b>{metrics[metric].format(p.actual)}</b></div>
    {metrics[metric].baseline && <div><span><i className="legend-dot muted" />7-day median</span><b>{metrics[metric].format(p.baseline)}</b></div>}
    {p.flagged && <small className="red-text">Degradation detected</small>}
  </div>;
}
function FlagDot({ cx, cy, payload, single }) {
  if (cx == null || cy == null || (!payload?.flagged && !single)) return null;
  return <circle cx={cx} cy={cy} r={4} fill={payload?.flagged ? 'var(--chart-flag)' : 'var(--chart-line)'} stroke="var(--surface-raised)" strokeWidth={1.5} />;
}
function DateField({ label, value, min, max, onChange }) {
  const [draft, setDraft] = React.useState(value);
  React.useEffect(() => setDraft(value), [value]);
  return <label className="control"><span className="control-label">{label}</span>
    <input type="date" min={min} max={max} value={draft} onChange={e => {
      const next = e.target.value;
      setDraft(next);
      if (/^\d{4}-\d{2}-\d{2}$/.test(next) && next >= min && next <= max) onChange(next);
    }} onBlur={() => setDraft(value)} />
  </label>;
}
export function HistoryChart({ metadata, snapshot, service, setService, chartRef }) {
  const [metric, setMetric] = React.useState('errorRatePct');
  const [from, setFrom] = React.useState(metadata.from);
  const [to, setTo] = React.useState(snapshot);
  const resource = useApi(apiPath('history', { from, to, service }));
  const config = metrics[metric];
  const points = (resource.data?.daily ?? []).map(d => ({
    date: d.date, actual: d[metric], baseline: config.baseline ? d.baselines[config.baseline] : null,
    flagged: d.status === 'degraded',
  }));
  const hasBaseline = Boolean(service && config.baseline);
  function changeFrom(value) {
    if (!value || value < metadata.from || value > snapshot) return;
    setFrom(value);
    if (value > to) setTo(value);
  }
  function changeTo(value) {
    if (!value || value < metadata.from || value > snapshot) return;
    setTo(value);
    if (value < from) setFrom(value);
  }
  return <section className="panel chart-panel" ref={chartRef} tabIndex={-1} aria-label="Historical performance">
    <SectionHeading icon={ChartNoAxesCombined} title="Historical performance" subtitle="Daily trends through the selected snapshot" />
    <div className="chart-controls">
      <Select label="Chart service" icon={Layers3} value={service} onChange={setService}>
        <option value="">All Services</option>
        {metadata.services.map(s => <option key={s} value={s}>{s}</option>)}
      </Select>
      <Select label="Metric" icon={SlidersHorizontal} value={metric} onChange={setMetric}>
        {Object.entries(metrics).map(([key, m]) => <option key={key} value={key}>{m.label}</option>)}
      </Select>
      <div className="date-range">
        <DateField label="From" min={metadata.from} max={snapshot} value={from} onChange={changeFrom} />
        <span className="range-separator">–</span>
        <DateField label="To" min={metadata.from} max={snapshot} value={to} onChange={changeTo} />
      </div>
    </div>
    <div className="chart-legend">
      <span><i className="legend-line" />{config.label}{!service && metric === 'worstDailyP95Ms' ? ' · worst across services' : ''}</span>
      {hasBaseline && <span><i className="legend-line dashed" />7-day median</span>}
      <span><i className="legend-dot red" />Flagged day</span>
    </div>
    <LoadState resource={resource} label="history" />
    {resource.data && (points.some(p => p.actual != null) ? <div className="chart-area" role="img" aria-label={config.label + ' historical chart'}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} accessibilityLayer margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
          <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 4" vertical={false} />
          <XAxis dataKey="date" tickFormatter={fmt.shortDate} stroke="var(--chart-grid)" tick={{ fill: 'var(--chart-label)', fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={30} />
          <YAxis tickFormatter={v => tick(v, metric)} stroke="var(--chart-grid)" tick={{ fill: 'var(--chart-label)', fontSize: 11 }} tickLine={false} axisLine={false} width={70} />
          <Tooltip content={<ChartTip metric={metric} />} cursor={{ stroke: 'var(--chart-cursor)', strokeDasharray: '4 4' }} />
          {hasBaseline && <Line type="linear" dataKey="baseline" stroke="var(--chart-baseline)" strokeWidth={1.5} strokeDasharray="5 5" dot={false} connectNulls={false} isAnimationActive={false} />}
          <Line type="linear" dataKey="actual" stroke="var(--chart-line)" strokeWidth={2.5} dot={p => <FlagDot {...p} single={points.length === 1} />} activeDot={{ r: 5, fill: 'var(--chart-line)', stroke: 'var(--surface)' }} connectNulls={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div> : <div className="state-box">No observations available for this selection.</div>)}
    {service && config.baseline && resource.data && !points.some(p => p.baseline != null) &&
      <p className="chart-note"><CalendarDays size={14} />Baseline unavailable for this selection.</p>}
    {!service && config.baseline && <p className="chart-note">Select a service to view its regional baseline.</p>}
  </section>;
}
