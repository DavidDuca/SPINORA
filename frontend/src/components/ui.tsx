import { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, useEffect, useId } from 'react';
import { Loader2, Inbox, X } from 'lucide-react';

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return <div role="status" className="flex items-center justify-center gap-2 p-8 text-muted"><Loader2 className="animate-spin" size={18} />{label}…</div>;
}
export function Busy({ loading, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return <button {...p} disabled={p.disabled || loading}>{loading && <Loader2 size={16} className="animate-spin" />}{children}</button>;
}
export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: (id: string, describedBy?: string) => ReactNode }) {
  const id = useId(); const dId = error || hint ? `${id}-d` : undefined;
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      {children(id, dId)}
      {error ? <p id={dId} role="alert" className="mt-1.5 text-sm text-coral">{error}</p> : hint ? <p id={dId} className="mt-1.5 text-sm text-muted">{hint}</p> : null}
    </div>
  );
}
export const TextInput = ({ label, error, hint, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }) => (
  <Field label={label} error={error} hint={hint}>{(id, d) => <input id={id} aria-describedby={d} aria-invalid={!!error} className="input" {...p} />}</Field>
);
export const SelectInput = ({ label, children, ...p }: SelectInputProps) => (
  <Field label={label}>{(id) => <select id={id} className="input" {...p}>{children}</select>}</Field>
);
type SelectInputProps = SelectHTMLAttributes<HTMLSelectElement> & { label: string };

const STATUS: Record<string, string> = {
  Pending: 'bg-amber-soft text-amber', 'Under Review': 'bg-violet-soft text-violet', Approved: 'bg-ok-soft text-ok', Rejected: 'bg-coral-soft text-coral', Cancelled: 'bg-panel2 text-muted',
  active: 'bg-ok-soft text-ok', suspended: 'bg-coral-soft text-coral', verified: 'bg-ok-soft text-ok', unverified: 'bg-panel2 text-muted', pending: 'bg-amber-soft text-amber', rejected: 'bg-coral-soft text-coral',
  available: 'bg-ok-soft text-ok', unavailable: 'bg-panel2 text-muted', completed: 'bg-ok-soft text-ok', open: 'bg-violet-soft text-violet', 'Pending payout': 'bg-amber-soft text-amber',
};
export const Badge = ({ value, className = '' }: { value: string; className?: string }) => (
  <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${STATUS[value] ?? 'bg-panel2 text-muted'} ${className}`}>{value}</span>
);
export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <Inbox className="text-muted" size={28} /><p className="font-semibold">{title}</p>
      {children && <p className="max-w-sm text-sm text-muted">{children}</p>}{action}
    </div>
  );
}
export const ErrorNote = ({ children }: { children: ReactNode }) => <div role="alert" className="rounded-xl border border-coral/40 bg-coral-soft px-4 py-3 text-sm text-coral">{children}</div>;
export const Notice = ({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' }) => (
  <div className={`rounded-xl border px-4 py-3 text-sm ${tone === 'warn' ? 'border-amber/40 bg-amber-soft text-amber' : 'border-violet/40 bg-violet-soft text-fg'}`}>{children}</div>
);
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); document.addEventListener('keydown', k); document.body.style.overflow = 'hidden'; return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; }; }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="modal-content animate-pop max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-xl2 border border-line bg-panel p-4 sm:rounded-xl2 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="btn-ghost !min-h-[40px] !px-3"><X size={18} /></button></div>
        {children}
      </div>
    </div>
  );
}
export function Pagination({ page, total, limit, onPage }: { page: number; total: number; limit: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / limit)); if (pages <= 1) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-3 text-sm text-muted sm:px-4">
      <span className="basis-full sm:basis-auto">Page {page} of {pages} · {total} total</span>
      <div className="flex w-full gap-2 sm:w-auto"><button className="btn-ghost !min-h-[40px] flex-1 !px-2 sm:flex-none sm:!px-4" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
        <button className="btn-ghost !min-h-[40px] flex-1 !px-2 sm:flex-none sm:!px-4" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button></div>
    </div>
  );
}
export interface Col<T> { key: string; header: string; render: (row: T) => ReactNode; className?: string }
/** Table on wide screens, stacked labelled cards on phones. */
export function DataTable<T>({ cols, rows, rowKey, onRow }: { cols: Col<T>[]; rows: T[]; rowKey: (r: T) => string; onRow?: (r: T) => void }) {
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full"><thead className="border-b border-line"><tr>{cols.map((c) => <th key={c.key} className="th">{c.header}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">{rows.map((r) => (
            <tr key={rowKey(r)} onClick={onRow && (() => onRow(r))} className={onRow ? 'cursor-pointer hover:bg-panel2/60' : ''}>{cols.map((c) => <td key={c.key} className={`td ${c.className ?? ''}`}>{c.render(r)}</td>)}</tr>))}</tbody></table>
      </div>
      <ul className="divide-y divide-line md:hidden">{rows.map((r) => (
        <li key={rowKey(r)} onClick={onRow && (() => onRow(r))} className="space-y-1.5 px-4 py-3">{cols.map((c) => (
          <div key={c.key} className="flex items-start justify-between gap-4 text-sm"><span className="text-muted">{c.header}</span><span className="text-right">{c.render(r)}</span></div>))}</li>))}</ul>
    </>
  );
}
export const PageTitle = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>{children}</div>
);
