import React from 'react';
import { AlertTriangle, ChevronDown, Database } from 'lucide-react';
import { fmt } from '../format';
import { useApi } from '../useApi';
import { LoadState } from './Shared';

const categories = [
  ['duplicates', 'duplicateRecordsRemoved', 'Duplicates removed'],
  ['conflicts', 'conflictingRecords', 'Conflicting records quarantined'],
  ['missingObservations', 'missingObservations', 'Missing observations'],
  ['missingLatency', 'missingLatency', 'Missing latency values'],
  ['invalidCost', 'invalidCost', 'Invalid cost values'],
  ['normalizedIdentifiers', 'normalizedIdentifiers', 'Normalized identifiers'],
  ['invalidIdentity', 'invalidIdentity', 'Invalid identities'],
  ['invalidMetrics', 'invalidMetrics', 'Other invalid metrics'],
];
const policyNames = { normalization: 'Identifiers', duplicates: 'Duplicates', conflicts: 'Conflicts',
  invalidMetrics: 'Invalid metrics', missing: 'Missing observations', cost: 'Cost efficiency' };
function IssueList({ issues }) {
  if (!issues.length) return null;
  return <ul className="issue-list">{issues.map((i, index) => <li key={index}>
    <span>{i.service ?? 'Unknown service'}{i.region ? ' · ' + i.region : ''}</span>
    <span>{i.date ? fmt.date(i.date) : 'Unknown date'}{i.rows ? ' · rows ' + i.rows.join(', ')
      : i.removedRows ? ' · removed rows ' + i.removedRows.join(', ') : i.row ? ' · row ' + i.row : ''}</span>
    {i.originalService && i.originalService !== i.service && <small>Original: {i.originalService}</small>}
    {i.value != null && <small>Value: {String(i.value)}</small>}
  </li>)}</ul>;
}
export function QualityPanel() {
  const [open, setOpen] = React.useState(false);
  const resource = useApi(open ? '/api/quality' : null);
  const q = resource.data;
  return <details className="panel quality-panel" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>
      <span className="quality-title"><AlertTriangle size={18} /><span><strong>Data quality</strong><small>Full dataset · cleaning decisions and affected records</small></span></span>
      <ChevronDown size={18} className="quality-chevron" />
    </summary>
    <div className="quality-body">
      <LoadState resource={resource} label="quality report" />
      {q && <>
        <div className="quality-stats">
          <div><span>Observation coverage</span><strong>{fmt.percent(q.coverage == null ? null : q.coverage * 100)}</strong></div>
          <div><span>Original records</span><strong>{fmt.number(q.originalRecords)}</strong></div>
          <div><span>Usable records</span><strong>{fmt.number(q.usableRecords)} / {fmt.number(q.expectedObservations)} expected</strong></div>
        </div>
        <p className="quality-note"><Database size={15} />Issue categories can overlap. Record accounting is shown separately.</p>
        <div className="issue-groups">{categories.map(([key, count, label]) => <details key={key} className="issue-group">
          <summary><span>{label}</span><strong>{fmt.number(q.counts[count])}</strong><ChevronDown size={14} /></summary>
          <IssueList issues={q.issues[key] ?? []} />
        </details>)}</div>
        <h3>Cleaning policies</h3>
        <dl className="policies">{Object.entries(q.policies).map(([key, text]) => <div key={key}><dt>{policyNames[key] ?? key}</dt><dd>{text}</dd></div>)}</dl>
        <p className="quality-note">Record accounting · {fmt.number(q.accounting.removedDuplicates)} duplicates removed, {fmt.number(q.accounting.quarantinedConflicts)} conflicts quarantined, {fmt.number(q.accounting.invalidIdentity)} invalid identities.</p>
      </>}
    </div>
  </details>;
}
