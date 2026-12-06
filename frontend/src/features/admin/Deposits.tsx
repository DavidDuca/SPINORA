import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, Busy, DataTable, Empty, ErrorNote, Modal, Notice, PageTitle, Pagination, Spinner } from '../../components/ui';
import { Money } from '../../components/Money';
import { useApi } from '../../hooks/useApi';
import { api, toApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { fmtDate } from '../../utils/format';
import { FilterBar, PrivateImage, qs } from './kit';

type Action = 'Under Review' | 'Approved' | 'Rejected';
function DepositModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast(); const { data, loading, error, reload } = useApi<any>(`/admin/deposits/${id}`);
  const [remarks, setRemarks] = useState(''); const [reason, setReason] = useState(''); const [pending, setPending] = useState<Action | null>(null); const [reconciled, setReconciled] = useState(false);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const d = data?.deposit; const open = d && ['Pending', 'Under Review'].includes(d.status);
  const run = async () => {
    if (!pending) return; setBusy(true); setErr('');
    try { await api.patch(`/admin/deposits/${id}/status`, { status: pending, remarks: remarks || undefined, rejectionReason: pending === 'Rejected' ? reason : undefined, confirm: true });
      toast(`Request ${pending === 'Under Review' ? 'marked under review' : pending.toLowerCase()}`, 'success'); setPending(null); onChanged(); reload(); }
    catch (e) { const a = toApiError(e); setErr(a.fields ? Object.values(a.fields).join(' ') : a.message); } finally { setBusy(false); }
  };
  const start = (a: Action) => { setErr(''); if (a === 'Rejected' && reason.trim().length < 3) { setErr('Enter a rejection reason first.'); return; } setReconciled(false); setPending(a); };
  return (
    <Modal title={d ? `Request ${d.depositRequestId}` : 'Deposit request'} onClose={onClose}>
      {loading ? <Spinner /> : error || !d ? <ErrorNote>{error || 'Not found'}</ErrorNote> : (
        <div className="space-y-5">
          <Notice tone="warn">{data.verificationNotice} This build is sandbox only: approval adds <strong>virtual credits</strong>.</Notice>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {[['Player', `${d.userId?.fullName} (@${d.userId?.username})`], ['Player mobile', d.userId?.mobile], ['Amount', <Money key="a" minor={d.requestedAmount} />], ['Reference number', <span key="r" className="font-mono">{d.referenceNumber}</span>],
              ['Payment mobile', d.mobileNumber], ['Payment date and time', `${d.paymentDate} ${d.paymentTime}`], ['Submitted', fmtDate(d.createdAt)], ['Reviewed', d.reviewedAt ? fmtDate(d.reviewedAt) : '—']].map(([k, v]) => <div key={k as string} className="flex justify-between gap-3"><dt className="shrink-0 text-muted">{k}</dt><dd className="text-right">{v}</dd></div>)}
            <div className="flex justify-between gap-3"><dt className="text-muted">Status</dt><dd><Badge value={d.status} /></dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Player verification</dt><dd><Badge value={d.userId?.verificationStatus ?? 'unverified'} /></dd></div>
          </dl>
          <div><h3 className="mb-2 font-bold">Receipt screenshot</h3>{data.hasReceipt ? <PrivateImage path={`/admin/deposits/${id}/receipt`} alt="Receipt submitted by the player" className="max-h-80 w-full" /> : <p className="text-sm text-muted">No receipt was uploaded.</p>}</div>
          <div><h3 className="mb-2 font-bold">Request history</h3><ol className="space-y-2 border-l border-line pl-4 text-sm">{d.history.map((h: any, i: number) => (
            <li key={i}><Badge value={h.status} /> <span className="text-muted">{fmtDate(h.at)} · {h.by?.username ?? 'system'}</span>{h.remarks && <p className="mt-0.5">{h.remarks}</p>}</li>))}</ol></div>
          {d.adminRemarks && !open && <p className="rounded-xl bg-panel2 p-3 text-sm"><span className="text-muted">Remarks: </span>{d.adminRemarks}</p>}
          {open && (
            <div className="space-y-3 rounded-xl border border-line p-4"><h3 className="font-bold">Review</h3>
              <div><label className="label" htmlFor="rem">Administrator remarks (optional)</label><textarea id="rem" className="input min-h-[70px] py-2" maxLength={1000} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></div>
              <div><label className="label" htmlFor="rej">Rejection reason (required to reject)</label><input id="rej" className="input" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
              {err && <ErrorNote>{err}</ErrorNote>}
              <div className="flex flex-wrap gap-2">
                {d.status === 'Pending' && <button className="btn-ghost" onClick={() => start('Under Review')}>Mark as under review</button>}
                <button className="btn-primary" onClick={() => start('Approved')}>Approve</button><button className="btn-danger" onClick={() => start('Rejected')}>Reject</button></div>
            </div>)}
          {pending && (
            <div role="alertdialog" aria-label="Confirm action" className="space-y-3 rounded-xl border border-amber/50 bg-amber-soft p-4 text-sm">
              <p className="font-semibold">{pending === 'Approved' ? `Approve ${d.depositRequestId} and add ` : pending === 'Rejected' ? `Reject ${d.depositRequestId}?` : `Mark ${d.depositRequestId} as under review?`}{pending === 'Approved' && <Money minor={d.requestedAmount} />}{pending === 'Approved' && ' virtual credits?'}</p>
              {pending === 'Approved' && <><p className="text-muted">This credits the wallet exactly once and cannot be undone.</p>
                <label className="flex items-start gap-3"><input type="checkbox" className="mt-0.5 h-5 w-5 accent-violet" checked={reconciled} onChange={(e) => setReconciled(e.target.checked)} /><span>I have checked this payment against the authorized payment provider's records (or, in this sandbox, I am demonstrating the workflow).</span></label></>}
              {pending === 'Rejected' && <p className="text-muted">Reason sent to the player: “{reason}”. Their wallet will not change.</p>}
              <div className="flex gap-2"><Busy loading={busy} disabled={pending === 'Approved' && !reconciled} className={pending === 'Rejected' ? 'btn-danger' : 'btn-primary'} onClick={run}>Confirm</Busy><button className="btn-ghost" onClick={() => setPending(null)} disabled={busy}>Cancel</button></div>
            </div>)}
        </div>)}
    </Modal>
  );
}
export default function Deposits() {
  const [sp] = useSearchParams(); const [page, setPage] = useState(1); const [status, setStatus] = useState(sp.get('status') ?? ''); const [player, setPlayer] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [sel, setSel] = useState<string | null>(null);
  const { data, meta, loading, error, reload } = useApi<any[]>(`/admin/deposits?${qs({ page, limit: 15, status, player, from, to })}`);
  return (
    <div><PageTitle title="Deposit management" />
      <FilterBar>
        <div><label className="label" htmlFor="ds">Status</label><select id="ds" className="input" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All</option>{['Pending', 'Under Review', 'Approved', 'Rejected', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}</select></div>
        <div className="min-w-[180px] flex-1"><label className="label" htmlFor="dp">Player</label><input id="dp" className="input" placeholder="Name, username or email" value={player} onChange={(e) => { setPlayer(e.target.value); setPage(1); }} /></div>
        <div><label className="label" htmlFor="df">From</label><input id="df" type="date" className="input" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></div>
        <div><label className="label" htmlFor="dt">To</label><input id="dt" type="date" className="input" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></div>
      </FilterBar>
      <div className="card overflow-hidden">{loading && !data ? <Spinner /> : error ? <div className="p-4"><ErrorNote>{error}</ErrorNote></div> : !data?.length ? <Empty title="No deposit requests match" /> : (<>
        <DataTable rows={data} rowKey={(d) => d._id} onRow={(d) => setSel(d._id)} cols={[
          { key: 'i', header: 'Request ID', render: (d) => <span className="font-mono text-xs">{d.depositRequestId}</span> }, { key: 'p', header: 'Player', render: (d) => d.userId?.fullName ?? '—' },
          { key: 'a', header: 'Amount', render: (d) => <Money minor={d.requestedAmount} /> }, { key: 'r', header: 'Reference', render: (d) => <span className="font-mono text-xs">{d.referenceNumber}</span> },
          { key: 'm', header: 'Mobile', render: (d) => d.mobileNumber }, { key: 'd', header: 'Submitted', render: (d) => fmtDate(d.createdAt) },
          { key: 's', header: 'Status', render: (d) => <Badge value={d.status} /> }, { key: 'x', header: 'Action', render: () => <span className="text-aqua">Review</span> }]} />
        <Pagination page={page} total={meta?.total ?? 0} limit={15} onPage={setPage} /></>)}</div>
      {sel && <DepositModal id={sel} onClose={() => setSel(null)} onChanged={reload} />}
    </div>
  );
}
