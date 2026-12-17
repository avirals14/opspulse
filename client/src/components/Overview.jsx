import React from 'react';
import { AlertTriangle, ArrowUpRight, Clock3, Gauge, ShieldAlert, Timer, TrendingUp, Activity, Search, ArrowDownUp } from 'lucide-react';
import { fmt } from '../format';
import { SectionHeading, Status } from './Shared';

export function KpiCards({ overview }) {
  const { kpis, totals } = overview;
  const location = totals.worstP95Location;
  const cards = [
    { label: 'Degraded services', value: fmt.number(kpis.degradedServices) + ' / ' + fmt.number(kpis.serviceCount),
      context: 'Services with triggered signals', icon: ShieldAlert, tone: kpis.degradedServices ? 'red' : '' },
    { label: 'Request error rate', value: fmt.percent(kpis.errorRatePct),
      context: fmt.number(totals.errors) + ' failed requests', icon: Gauge },
    { label: 'Worst daily p95', value: fmt.ms(kpis.worstDailyP95Ms),
      context: location ? location.service + ' · ' + location.region : 'No latency observations', icon: Timer },
  ];
  return <section className="kpi-grid" aria-label="Snapshot metrics">
    {cards.map(({ label, value, context, icon: Icon, tone }) => <article className="kpi-card" key={label}>
      <div className="kpi-top"><span>{label}</span><span className={'metric-icon ' + (tone || '')}><Icon size={18} /></span></div>
      <div className={'kpi-value ' + (tone || '')}>{value}</div>
      <div className="kpi-context">{context}</div>
    </article>)}
  </section>;
}

export function AttentionPanel({ overview, investigate }) {
  const insufficient = overview.services.some(s => s.status === 'insufficient_data');
  const rules = overview.detectionPolicy;
  return <section className="panel attention-panel">
    <SectionHeading icon={AlertTriangle} title="Needs attention" subtitle="Ranked by triggered signals and deviation">
      <span className="count-pill">{overview.attention.length} flagged</span>
    </SectionHeading>
    {overview.attention.length ? <div className="alert-list">
      {overview.attention.map(item => item.detections.map(d => <article className="alert-card" key={item.service + d.region}>
        <div className="alert-header">
          <div className="alert-identity"><span className="alert-icon"><Activity size={19} /></span>
            <div><h3>{item.service}</h3><p>{d.region}</p></div>
          </div>
          <div className="episode"><Clock3 size={15} /><span><strong>{fmt.number(d.consecutiveDays)} consecutive {d.consecutiveDays === 1 ? 'day' : 'days'}</strong><small>Since {fmt.date(d.episodeStart)}</small></span></div>
        </div>
        <div className="signal-grid">
          {d.reasons.map(reason => {
            const latency = reason.metric === 'latency';
            const format = latency ? fmt.ms : fmt.percent;
            return <div className="signal" key={reason.metric}>
              <div className="signal-label">{latency ? <Timer size={15} /> : <Gauge size={15} />}{latency ? 'p95 latency' : 'Error rate'}</div>
              <div className="signal-value">{format(reason.actual)} <span className="change"><TrendingUp size={13} />{fmt.change(reason.changePct)}</span></div>
              <p>7-day median <strong>{format(reason.baseline)}</strong></p>
            </div>;
          })}
        </div>
        <div className="impact-strip">
          <strong>Fleet-wide impact</strong>
          <span><b>{fmt.share(item.impact.failedRequestsPct)}</b> of valid failed requests</span>
          <span><b>{fmt.share(item.impact.requestVolumePct)}</b> of valid requests</span>
        </div>
        <div className="alert-footer">
          <div><strong>Suggested checks</strong><ul className="suggestion-list">{item.suggestions.map(action => <li key={action}>{action}</li>)}</ul></div>
          <button className="action-button" onClick={() => investigate(item.service)}>Investigate <ArrowUpRight size={16} /></button>
        </div>
      </article>))}
    </div> : <div className="empty-attention">
      <Status status={insufficient ? 'insufficient_data' : 'no_degradation_detected'} />
      <p>{insufficient ? 'Some services lack enough observations to evaluate both signals.' : 'No signals crossed the degradation thresholds for this snapshot.'}</p>
    </div>}
    {rules && <details className="detection-explainer">
      <summary>How degradation is detected</summary>
      <p>Each service and region is compared with its previous {rules.windowDays} calendar days. At least {rules.minHistory} valid historical observations and {fmt.number(rules.minRequests)} requests per observation are required.</p>
      <p>Error rate must reach {rules.errorRatio}× the median and rise by at least {rules.errorDeltaPp} percentage points. Latency must reach {rules.latencyRatio}× the median and rise by at least {rules.latencyDeltaMs} ms. Either signal can flag a day.</p>
      <p>These thresholds are investigation heuristics, not contractual SLOs. Missing evidence can result in insufficient data.</p>
    </details>}
  </section>;
}

const columns = [
  ['service', 'Service'], ['requests', 'Requests'], ['errorRatePct', 'Error rate'],
  ['worstDailyP95Ms', 'Daily p95'], ['costUsd', 'Cost'], ['status', 'Detection status'],
];
const priority = { degraded: 0, insufficient_data: 1, no_degradation_detected: 2 };
export function ServiceTable({ services, investigate }) {
  const [sort, setSort] = React.useState({ key: 'status', direction: 1 });
  const [search, setSearch] = React.useState('');
  function toggle(key) {
    setSort(s => ({ key, direction: s.key === key ? -s.direction : key === 'service' || key === 'status' ? 1 : -1 }));
  }
  const rows = services.filter(s => s.service.toLowerCase().includes(search.trim().toLowerCase())).sort((a, b) => {
    const { key, direction } = sort;
    const x = key === 'status' ? priority[a.status] : a[key];
    const y = key === 'status' ? priority[b.status] : b[key];
    if (x == null && y != null) return 1;
    if (y == null && x != null) return -1;
    const diff = typeof x === 'string' ? x.localeCompare(y) : (x ?? 0) - (y ?? 0);
    return direction * diff || a.service.localeCompare(b.service);
  });
  return <section className="panel table-panel">
    <SectionHeading icon={Activity} title="Service breakdown" subtitle="Snapshot metrics by service">
      <label className="search-field"><Search size={16} /><input aria-label="Search service table" placeholder="Search services" value={search} onChange={e => setSearch(e.target.value)} /></label>
    </SectionHeading>
    <div className="table-scroll"><table>
      <thead><tr>{columns.map(([key, label]) => <th key={key} aria-sort={sort.key === key ? sort.direction === 1 ? 'ascending' : 'descending' : 'none'}>
        <button onClick={() => toggle(key)}>{label}<ArrowDownUp size={12} className={sort.key === key ? 'sorted' : ''} /></button>
      </th>)}</tr></thead>
      <tbody>{rows.map(s => <tr key={s.service} onClick={() => investigate(s.service)}>
        <td><button className="service-link" onClick={e => { e.stopPropagation(); investigate(s.service); }}>{s.service}</button><small>{s.regions.length ? s.regions.join(', ') : 'Region unavailable'}</small></td>
        <td>{fmt.number(s.requests)}</td><td>{fmt.percent(s.errorRatePct)}</td><td>{fmt.ms(s.worstDailyP95Ms)}</td>
        <td>{fmt.money(s.costUsd)}</td><td><Status status={s.status} /></td>
      </tr>)}</tbody>
    </table></div>
    <p className="table-scroll-hint">Scroll horizontally to see all columns.</p>
    {!rows.length && <p className="table-empty">No services match your search.</p>}
  </section>;
}
