export const paging = (q: any, max = 100) => ({ page: Math.max(1, Number(q.page) || 1), limit: Math.min(max, Math.max(1, Number(q.limit) || 20)) });
export const dateRange = (q: any, field = 'createdAt') => {
  const f: any = {};
  const from = q.from ? new Date(q.from) : null, to = q.to ? new Date(q.to) : null;
  if (from && !isNaN(+from)) f.$gte = from;
  if (to && !isNaN(+to)) { if (/^\d{4}-\d{2}-\d{2}$/.test(String(q.to))) to.setUTCHours(23, 59, 59, 999); f.$lte = to; }
  return Object.keys(f).length ? { [field]: f } : {};
};
export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** CSV with spreadsheet-formula injection protection. */
export function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    let s = v instanceof Date ? v.toISOString() : v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n');
}
