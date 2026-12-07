import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, Busy, DataTable, Empty, ErrorNote, Modal, Notice, PageTitle, Pagination, Spinner } from '../../components/ui';
import { Money } from '../../components/Money';
import { useApi } from '../../hooks/useApi';
import { api, toApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { fmtDate } from '../../utils/format';
import { FilterBar, qs } from './kit';

type Action = 'Under Review' | 'Approved' | 'Rejected';
function WithdrawalModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast(); const { data, loading, error, reload } = useApi<any>(`/admin/withdrawals/${id}`);
  const [remarks, setRemarks] = useState(''); const [reason, setReason] = useState('');
  const [pending, setPending] = useState<Action | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const r = data?.withdrawal; const open = r && ['Pending', 'Under Review'].includes(r.status);
  const run = async () => {
    if (!pending) return; setBusy(true); setErr('');
    try {
      await api.patch(`/admin/withdrawals/${id}/status`, {
        status: pending, remarks: remarks || undefined, rejectionReason: pending === 'Rejected' ? reason : undefined, confirm: true,
      });
      toast(`Withdrawal ${pending === 'Under Review' ? 'marked under review' : pending.toLowerCase()}`, 'success');
      setPending(null); onChanged(); reload();
    } catch (e) {
      const a = toApiError(e); setErr(a.fields ? Object.values(a.fields).join(' ') : a.message);
    } finally { setBusy(false); }
  };
  const start = (action: Action) => {
    setErr('');
    if (action === 'Rejected' && reason.trim().length < 3) { setErr('Enter a rejection reason first.'); return; }
    setPending(action);
  };
  return (
    <Modal title={r ? `Request ${r.withdrawalRequestId}` : 'Withdrawal request'} onClose={onClose}>
      {loading ? <Spinner /> : error || !r ? <ErrorNote>{error || 'Not found'}</ErrorNote> : (
        <div className="space-y-5">
          <Notice tone="warn">{data.prototypeNotice} The requested amount is already reserved from the player's wallet.</Notice>
          <dl className="grid gap-x-6 gap-y-2 break-words text-sm sm:grid-cols-2">
            {[
              ['Player', `${r.userId?.fullName} (@${r.userId?.username})`],
              ['Amount', <Money key="amount" minor={r.requestedAmount} />],
              ['Bank or e-wallet', r.paymentProvider],
              ['Account holder', r.accountName],
              ['Account number', <span key="account" className="font-mono">{r.accountNumber}</span>],
              ['Submitted', fmtDate(r.createdAt)],
              ['Reviewed', r.reviewedAt ? fmtDate(r.reviewedAt) : '—'],
            ].map(([label, value]) => <div key={label as string} className="flex min-w-0 justify-between gap-3"><dt className="shrink-0 text-muted">{label}</dt><dd className="min-w-0 break-all text-right">{value}</dd></div>)}
            <div className="flex justify-between gap-3"><dt className="text-muted">Status</dt><dd><Badge value={r.status} /></dd></div>
          </dl>
          {r.history?.length > 0 && <div><h3 className="mb-2 font-bold">Request history</h3><ol className="space-y-2 border-l border-line pl-4 text-sm">
            {r.history.map((h: any, i: number) => <li key={i}><Badge value={h.status} /> <span className="text-muted">{fmtDate(h.at)} · {h.by?.username ?? 'system'}</span>{h.remarks && <p className="mt-0.5 break-words">{h.remarks}</p>}</li>)}
          </ol></div>}
          {r.adminRemarks && !open && <p className="break-words rounded-xl bg-panel2 p-3 text-sm"><span className="text-muted">Admin message: </span>{r.adminRemarks}</p>}
          {open && <div className="space-y-3 rounded-xl border border-line p-4">
            <h3 className="font-bold">Review request</h3>
            <div><label className="label" htmlFor="withdrawal-remarks">Administrator message (optional)</label><textarea id="withdrawal-remarks" className="input min-h-[70px] py-2" maxLength={1000} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></div>
            <div><label className="label" htmlFor="withdrawal-reason">Reason (required to reject)</label><input id="withdrawal-reason" className="input" maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
            {err && <ErrorNote>{err}</ErrorNote>}
            <div className="flex flex-wrap gap-2">
              {r.status === 'Pending' && <button className="btn-ghost" onClick={() => start('Under Review')}>Mark under review</button>}
              <button className="btn-primary" onClick={() => start('Approved')}>Approve for manual payout</button>
              <button className="btn-danger" onClick={() => start('Rejected')}>Reject</button>
            </div>
          </div>}
          {pending && <div role="alertdialog" aria-label="Confirm withdrawal review" className="space-y-3 rounded-xl border border-amber/50 bg-amber-soft p-4 text-sm">
            <p className="font-semibold">{pending === 'Approved' ? 'Approve this request for manual payout?' : pending === 'Rejected' ? 'Reject this request?' : 'Mark this request under review?'}</p>
            {pending === 'Approved' && <p className="text-muted">The amount stays deducted from the wallet. No payout is sent by this prototype; arrange payout separately.</p>}
            {pending === 'Rejected' && <p className="text-muted">The reserved amount will be returned to the player's wallet.</p>}
            <div className="flex gap-2"><Busy loading={busy} className={pending === 'Rejected' ? 'btn-danger' : 'btn-primary'} onClick={run}>Confirm</Busy>
              <button className="btn-ghost" onClick={() => setPending(null)} disabled={busy}>Cancel</button></div>
          </div>}
        </div>
      )}
    </Modal>
  );
}

export default function Withdrawals() {
  const [sp] = useSearchParams(); const [page, setPage] = useState(1);
  const [status, setStatus] = useState(sp.get('status') ?? ''); const [player, setPlayer] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const { data, meta, loading, error, reload } = useApi<any[]>(`/admin/withdrawals?${qs({ page, limit: 15, status, player })}`);
  return (
    <div><PageTitle title="Withdrawal requests" />
      <Notice tone="warn">Review payout details carefully. This prototype does not send money; approved requests require manual payout outside the app.</Notice>
      <FilterBar>
        <div><label className="label" htmlFor="withdrawal-status">Status</label><select id="withdrawal-status" className="input" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All</option>{['Pending', 'Under Review', 'Approved', 'Rejected', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}
        </select></div>
        <div className="min-w-[180px] flex-1"><label className="label" htmlFor="withdrawal-player">Player</label><input id="withdrawal-player" className="input" placeholder="Name, username or email" value={player} onChange={(e) => { setPlayer(e.target.value); setPage(1); }} /></div>
      </FilterBar>
      <div className="card overflow-hidden">{loading && !data ? <Spinner /> : error ? <div className="p-4"><ErrorNote>{error}</ErrorNote></div> : !data?.length ? <Empty title="No withdrawal requests match" /> : <>
        <DataTable rows={data} rowKey={(w) => w._id} onRow={(w) => setSel(w._id)} cols={[
          { key: 'id', header: 'Request ID', render: (w) => <span className="font-mono text-xs">{w.withdrawalRequestId}</span> },
          { key: 'player', header: 'Player', render: (w) => w.userId?.fullName ?? '—' },
          { key: 'amount', header: 'Amount', render: (w) => <Money minor={w.requestedAmount} /> },
          { key: 'provider', header: 'Bank / e-wallet', render: (w) => w.paymentProvider },
          { key: 'account', header: 'Account name', render: (w) => w.accountName },
          { key: 'date', header: 'Submitted', render: (w) => fmtDate(w.createdAt) },
          { key: 'status', header: 'Status', render: (w) => <Badge value={w.status} /> },
          { key: 'action', header: 'Action', render: () => <span className="text-aqua">Review</span> },
        ]} />
        <Pagination page={page} total={meta?.total ?? 0} limit={15} onPage={setPage} />
      </>}</div>
      {sel && <WithdrawalModal id={sel} onClose={() => setSel(null)} onChanged={reload} />}
    </div>
  );
}
