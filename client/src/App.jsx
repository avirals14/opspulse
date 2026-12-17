import React from 'react';
import { Activity, CalendarDays, Database, Moon, RotateCcw, SlidersHorizontal, Sun } from 'lucide-react';
import { apiPath, useApi } from './useApi';
import { fmt } from './format';
import { LoadState, Select } from './components/Shared';
import { AttentionPanel, KpiCards, ServiceTable } from './components/Overview';
import { QualityPanel } from './components/QualityPanel';

const HistoryChart = React.lazy(() => import('./components/HistoryChart').then(m => ({ default: m.HistoryChart })));
const themeKey = 'opspulse-theme';
function savedTheme() {
  try { return localStorage.getItem(themeKey) === 'light' ? 'light' : 'dark'; }
  catch { return 'dark'; }
}

export default function App() {
  const [theme, setTheme] = React.useState(savedTheme);
  React.useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(themeKey, theme); } catch { /* Storage may be unavailable. */ }
  }, [theme]);
  React.useEffect(() => {
    function syncTheme(event) { if (event.key === themeKey || event.key === null) setTheme(savedTheme()); }
    window.addEventListener('storage', syncTheme);
    return () => window.removeEventListener('storage', syncTheme);
  }, []);
  const [date, setDate] = React.useState('');
  const [service, setService] = React.useState('');
  const [chartService, setChartService] = React.useState('');
  const [chartVersion, setChartVersion] = React.useState(0);
  const [metadata, setMetadata] = React.useState(null);
  const chartRef = React.useRef(null);
  const overview = useApi(apiPath('overview', { date, service }));
  React.useEffect(() => { if (overview.data) setMetadata(overview.data.metadata); }, [overview.data]);
  const snapshot = date || metadata?.to;
  function reset() {
    setDate(''); setService(''); setChartService(''); setChartVersion(v => v + 1);
  }
  function investigate(name) {
    setChartService(name);
    requestAnimationFrame(() => {
      chartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      chartRef.current?.focus({ preventScroll: true });
    });
  }
  return <div className="app-shell">
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand"><span className="brand-icon"><Activity size={20} strokeWidth={2.5} /></span><span>OpsPulse</span></div>
        <span className="brand-divider" /><span className="product-label">Service observability</span>
        <span className="archive-badge"><Database size={14} />Historical dataset</span>
        <button className="theme-toggle" type="button" onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>
    </header>
    <main className="main-content">
      <div className="page-heading">
        <div><div className="eyebrow"><span className="eyebrow-line" />Operations workspace</div>
          <h1>Operations overview</h1>
          <p className="page-subtitle">{snapshot ? 'Snapshot · ' + fmt.date(snapshot) : 'Loading snapshot…'}
            {metadata && <><span className="subtitle-divider">/</span>Dataset {fmt.shortDate(metadata.from)} – {fmt.date(metadata.to)}</>}
          </p>
        </div>
        {metadata && <div className="overview-controls">
          <Select label="Service" icon={SlidersHorizontal} value={service} onChange={setService}>
            <option value="">All Services</option>
            {metadata.services.map(s => <option key={s} value={s}>{s}</option>)}
          </Select>
          <Select label="Snapshot date" icon={CalendarDays} value={snapshot || ''} onChange={setDate}>
            {[...metadata.availableDates].reverse().map(d => <option key={d} value={d}>{fmt.date(d)}</option>)}
          </Select>
          {(date && date !== metadata.to || service) && <button className="reset-button" onClick={reset}><RotateCcw size={15} />Reset</button>}
        </div>}
      </div>
      <LoadState resource={overview} label="overview" />
      {overview.data && <><KpiCards overview={overview.data} /><AttentionPanel overview={overview.data} investigate={investigate} /></>}
      {metadata && snapshot && <React.Suspense fallback={<div className="state-box" role="status">Loading chart…</div>}>
        <HistoryChart key={snapshot + ':' + chartVersion} metadata={metadata} snapshot={snapshot}
          service={chartService} setService={setChartService} chartRef={chartRef} />
      </React.Suspense>}
      {overview.data && <ServiceTable services={overview.data.services} investigate={investigate} />}
      {metadata && <QualityPanel />}
      <footer className="page-footer"><Activity size={14} />OpsPulse <span>·</span> Historical operations review</footer>
    </main>
  </div>;
}
