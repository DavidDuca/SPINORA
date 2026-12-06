import { useState } from 'react';
import { Empty, ErrorNote, PageTitle, Pagination, Spinner } from '../../components/ui';
import { useApi } from '../../hooks/useApi';
import { fmtDate } from '../../utils/format';
import { FilterBar, Pill, qs } from './kit';

const GROUPS = ['', 'deposit.', 'wallet.', 'user.', 'game.', 'settings.', 'announcement.', 'report.'];
export default function Audit() {
  const [page, setPage] = useState(1); const [action, setAction] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const { data, meta, loading, error } = useApi<any[]>(`/admin/audit-logs?${qs({ page, limit: 20, action, from, to })}`);
  return (
    <div><PageTitle title="Audit logs" />
      <p className="mb-4 text-sm text-muted">Read-only. Entries are written automatically and cannot be edited or deleted from the interface.</p>
      <FilterBar>
        <div><label className="label" htmlFor="aa">Action</label><select id="aa" className="input" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}>{GROUPS.map((g) => <option key={g} value={g}>{g ? `${g}*` : 'All actions'}</option>)}</select></div>
        <div><label className="label" htmlFor="af">From</label><input id="af" type="date" className="input" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></div>
        <div><label className="label" htmlFor="at">To</label><input id="at" type="date" className="input" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></div>
      </FilterBar>
      <div className="card overflow-hidden">{loading && !data ? <Spinner /> : error ? <div className="p-4"><ErrorNote>{error}</ErrorNote></div> : !data?.length ? <Empty title="No audit entries match" /> : (<>
        <ul className="divide-y divide-line">{data.map((a) => (
          <li key={a._id} className="px-5 py-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><span><Pill>{a.action}</Pill> <span className="ml-1">{a.targetType} {a.targetId && <span className="text-muted">{String(a.targetId).slice(-12)}</span>}</span></span>
            <span className="text-xs text-muted">{fmtDate(a.createdAt)} · {a.adminId?.username ?? 'admin'}</span></div>
            {a.details && <details className="mt-1"><summary className="cursor-pointer text-xs text-aqua">Details</summary><pre className="mt-1 overflow-x-auto rounded-lg bg-ink p-3 text-xs text-muted">{JSON.stringify(a.details, null, 2)}</pre></details>}</li>))}</ul>
        <Pagination page={page} total={meta?.total ?? 0} limit={20} onPage={setPage} /></>)}</div>
    </div>
  );
}
