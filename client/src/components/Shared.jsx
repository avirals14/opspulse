import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, CircleHelp, ChevronDown, LoaderCircle, RotateCw } from 'lucide-react';

export function Select({ label, value, onChange, children, icon: Icon, className = '' }) {
  return <label className={'control ' + className}>
    <span className="control-label">{label}</span>
    <span className="select-wrap">
      {Icon && <Icon size={16} aria-hidden="true" className="control-icon" />}
      <select value={value} onChange={e => onChange(e.target.value)} className={Icon ? 'with-icon' : ''}>{children}</select>
      <ChevronDown size={15} className="select-chevron" aria-hidden="true" />
    </span>
  </label>;
}
export function Status({ status }) {
  const info = status === 'degraded' ? ['Degraded', AlertTriangle, 'bad']
    : status === 'no_degradation_detected' ? ['No degradation detected', CheckCircle2, 'good']
      : ['Insufficient data', CircleHelp, 'unknown'];
  const [label, Icon, color] = info;
  return <span className={'status ' + color}><Icon size={14} aria-hidden="true" />{label}</span>;
}
export function LoadState({ resource, label = 'data' }) {
  if (resource.error) return <div className="state-box error" role="alert">
    <AlertCircle size={19} /><span>Could not load {label}. {resource.error}</span>
    <button className="small-button" onClick={resource.retry}><RotateCw size={14} />Retry</button>
  </div>;
  if (resource.loading) return <div className="state-box" role="status"><LoaderCircle size={18} className="spin" />Loading {label}…</div>;
  return null;
}
export function SectionHeading({ icon: Icon, title, subtitle, children }) {
  return <div className="section-heading">
    <div className="section-title"><Icon size={19} aria-hidden="true" /><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div></div>
    {children}
  </div>;
}
