import { useState } from 'react';
import { Download } from 'lucide-react';
import { Busy, Empty, ErrorNote, PageTitle, Spinner } from '../../components/ui';
import { useApi } from '../../hooks/useApi';
import { useToast } from '../../context/ToastContext';
import { toApiError } from '../../services/api';
import { downloadCsv, FilterBar, qs } from './kit';

const TYPES: [string, string][] = [['players', 'Registered players'], ['deposits', 'Deposit requests'], ['withdrawals', 'Withdrawal requests'], ['wallet', 'Wallet transactions'], ['games', 'Game activity'], ['audit', 'Audit logs']];
const show = (v: any): string => (v === null || v === undefined ? '' : v instanceof Object ? JSON.stringify(v) : String(v));
export default function Reports() {
  const toast = useToast(); const [type, setType] = useState('players'); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [busy, setBusy] = useState(false);
  const { data, loading, error } = useApi<any>(`/admin/reports/${type}?${qs({ from, to })}`);
  const dl = async () => { setBusy(true); try { await downloadCsv(`/admin/reports/${type}?${qs({ from, to, format: 'csv' })}`, `spinora-${type}-report.csv`); } catch (e) { toast(toApiError(e).message, 'error'); } finally { setBusy(false); } };
  const cols = data?.rows?.[0] ? Object.keys(data.rows[0]) : [];
  return (
    <div className="space-y-5"><PageTitle title="Reports" />
      <FilterBar>
        <div><label className="label" htmlFor="rt">Report</label><select id="rt" className="input" value={type} onChange={(e) => setType(e.target.value)}>{TYPES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div><label className="label" htmlFor="rf">From</label><input id="rf" type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><label className="label" htmlFor="rto">To</label><input id="rto" type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <Busy loading={busy} onClick={dl} className="btn-primary"><Download size={16} />Download CSV</Busy>
      </FilterBar>
      {loading ? <Spinner /> : error ? <ErrorNote>{error}</ErrorNote> : (<>
        <div className="card p-5"><h2 className="mb-3 font-bold">Summary</h2>{!Object.keys(data.summary).length ? <p className="text-sm text-muted">Nothing to summarize for this period.</p> : (
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Object.entries<any>(data.summary).map(([k, v]) => <div key={k} className="rounded-xl bg-panel2 p-3"><dt className="text-sm text-muted">{k.replace(/_/g, ' ')}</dt><dd className="mt-0.5 break-words text-sm font-semibold">{v instanceof Object ? Object.entries(v).map(([a, b]) => `${a}: ${b}`).join(' · ') : String(v)}</dd></div>)}</dl>)}</div>
        <div className="card overflow-hidden"><h2 className="border-b border-line px-5 py-3 font-bold">Latest {data.rows.length} rows <span className="text-sm font-normal text-muted">(CSV contains up to 10,000)</span></h2>
          {!data.rows.length ? <Empty title="No rows for this period" /> : <div className="overflow-x-auto"><table className="w-full min-w-[640px]"><thead className="border-b border-line"><tr>{cols.map((c) => <th key={c} className="th whitespace-nowrap">{c}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">{data.rows.map((r: any, i: number) => <tr key={i}>{cols.map((c) => <td key={c} className="td max-w-[260px] truncate" title={show(r[c])}>{show(r[c])}</td>)}</tr>)}</tbody></table></div>}</div></>)}
    </div>
  );
}
