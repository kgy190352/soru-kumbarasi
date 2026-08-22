export function toLocalDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayStr() {
  return toLocalDateStr(new Date());
}

export function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toLocalDateStr(d);
}

export function daysSince(dateStr) {
  if (!dateStr) return null;
  const d1 = new Date(`${dateStr}T00:00:00`);
  const d2 = new Date(`${todayStr()}T00:00:00`);
  return Math.round((d2 - d1) / 86400000);
}

export function daysUntil(dateTimeStr) {
  return Math.max(0, Math.ceil((new Date(dateTimeStr) - new Date()) / 86400000));
}

export function fmtDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr}T00:00:00`);
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}