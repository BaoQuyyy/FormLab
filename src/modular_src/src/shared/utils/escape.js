export function escHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function csvCell(v) {
  const s = String(v == null ? '' : v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function csvNum(v) {
  return (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)))
    ? String(Number(v))
    : '';
}

export function isFlaggedLogRow(r) {
  const hasScore = r.score !== null && r.score !== undefined && r.score !== '' && Number.isFinite(Number(r.score));
  const hasPain = Boolean(r.pain && String(r.pain).trim() && r.pain !== 'Không');
  return (hasScore && Number(r.score) < 75) || hasPain;
}
