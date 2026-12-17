const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const share = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const present = v => typeof v === 'number' && Number.isFinite(v);
function dateValue(value, formatter) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '—';
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? formatter.format(date) : '—';
}
export const fmt = {
  number: v => present(v) ? number.format(v) : '—',
  decimal: v => present(v) ? decimal.format(v) : '—',
  percent: v => present(v) ? percent.format(v) + '%' : '—',
  share: v => present(v) ? share.format(v) + '%' : '—',
  ms: v => present(v) ? number.format(v) + ' ms' : '—',
  money: v => present(v) ? money.format(v) : '—',
  date: v => dateValue(v, dateFormat),
  shortDate: v => dateValue(v, shortDate),
  change: v => present(v) ? (v > 0 ? '+' : '') + decimal.format(v) + '%' : 'N/A',
};
