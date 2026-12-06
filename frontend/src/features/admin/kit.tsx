import { ReactNode, useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { api } from '../../services/api';
import { Spinner } from '../../components/ui';

export const qs = (o: Record<string, string | number | undefined>) =>
  Object.entries(o).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');

/** Loads an authenticated image (receipt / QR) as a blob so it is never exposed through a public URL. */
export function PrivateImage({ path, alt, className = '' }: { path: string; alt: string; className?: string }) {
  const [src, setSrc] = useState<string | null>(null); const [bad, setBad] = useState(false);
  useEffect(() => { let u = ''; setSrc(null); setBad(false);
    api.get(path, { responseType: 'blob' }).then((r) => { u = URL.createObjectURL(r.data); setSrc(u); }).catch(() => setBad(true)); return () => { if (u) URL.revokeObjectURL(u); }; }, [path]);
  if (bad) return <div className={`grid place-items-center rounded-xl border border-dashed border-line p-6 text-sm text-muted ${className}`}><span className="flex items-center gap-2"><ImageOff size={16} />Image not available</span></div>;
  return src ? <img src={src} alt={alt} className={`rounded-xl bg-white object-contain ${className}`} /> : <Spinner />;
}
export const Stat = ({ label, value, hint, tone = '' }: { label: string; value: ReactNode; hint?: string; tone?: string }) => (
  <div className="card p-5"><p className="text-sm text-muted">{label}</p><p className={`mt-1 font-display text-2xl font-bold ${tone}`}>{value}</p>{hint && <p className="mt-1 text-xs text-muted">{hint}</p>}</div>
);
export const FilterBar = ({ children }: { children: ReactNode }) => <div className="mb-4 flex flex-wrap items-end gap-3">{children}</div>;
export const Pill = ({ children }: { children: ReactNode }) => <span className="rounded-md bg-panel2 px-2 py-0.5 font-mono text-xs">{children}</span>;
export async function downloadCsv(path: string, filename: string) {
  const r = await api.get(path, { responseType: 'blob' }); const u = URL.createObjectURL(r.data);
  const a = document.createElement('a'); a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u);
}
export const dateOnly = (d?: string) => (d ? new Date(d).toISOString().slice(0, 10) : '');
