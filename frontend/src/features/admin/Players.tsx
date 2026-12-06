import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Busy, DataTable, Empty, ErrorNote, Modal, PageTitle, Pagination, Spinner } from '../../components/ui';
import { Money } from '../../components/Money';
import { useApi } from '../../hooks/useApi';
import { api, toApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { fmtDate } from '../../utils/format';
import { FilterBar, qs } from './kit';

function PlayerModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast(); const { data, loading, error, reload } = useApi<any>(`/admin/users/${id}`);
  const [verification, setVerification] = useState(''); const [remarks, setRemarks] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [confirm, setConfirm] = useState<'suspended' | 'active' | null>(null);
  const save = async (body: any) => { setBusy(true); try { await api.patch(`/admin/users/${id}`, body); toast('Player updated', 'success'); setConfirm(null); onChanged(); reload(); } catch (e) { toast(toApiError(e).message, 'error'); } finally { setBusy(false); } };
  const u = data?.user;
  return (
    <Modal title={u ? u.fullName : 'Player'} onClose={onClose}>
      {loading ? <Spinner /> : error || !u ? <ErrorNote>{error || 'Not found'}</ErrorNote> : (
        <div className="space-y-5">
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {[['Username', u.username], ['Email', u.email], ['Mobile', u.mobile], ['Registered', fmtDate(u.createdAt)], ['Game sessions', data.sessions], ['Deposit requests', data.deposits]].map(([k, v]) => <div key={k as string} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}
            <div className="flex justify-between gap-3"><dt className="text-muted">Balance</dt><dd className="font-semibold"><Money minor={data.balance} /></dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Account</dt><dd><Badge value={u.status} /></dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Verification</dt><dd><Badge value={u.verificationStatus} /></dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Last reviewed</dt><dd>{u.reviewedAt ? `${fmtDate(u.reviewedAt)} by ${u.reviewedBy?.username ?? 'admin'}` : '—'}</dd></div>
          </dl>
          {u.reviewRemarks && <p className="rounded-xl bg-panel2 p-3 text-sm"><span className="text-muted">Remarks: </span>{u.reviewRemarks}</p>}
          <div className="grid gap-3 rounded-xl border border-line p-4">
            <h3 className="font-bold">Verification review</h3>
            <label className="label" htmlFor="vs">Verification status</label>
            <select id="vs" className="input" value={verification || u.verificationStatus} onChange={(e) => setVerification(e.target.value)}>{['unverified', 'pending', 'verified', 'rejected'].map((v) => <option key={v}>{v}</option>)}</select>
            <label className="label" htmlFor="rm">Review remarks</label>
            <textarea id="rm" className="input min-h-[80px] py-2" maxLength={1000} value={remarks ?? u.reviewRemarks} onChange={(e) => setRemarks(e.target.value)} />
            <Busy loading={busy} className="btn-primary" onClick={() => save({ verificationStatus: verification || u.verificationStatus, remarks: remarks ?? u.reviewRemarks })}>Save review</Busy>
          </div>
          <div className="flex flex-wrap gap-3"><Link to={`/admin/wallet?userId=${id}&player=${u.username}`} className="btn-ghost">View wallet ledger</Link>
            {u.status === 'active' ? <button className="btn-danger" onClick={() => setConfirm('suspended')}>Suspend account</button> : <button className="btn-ghost" onClick={() => setConfirm('active')}>Reactivate account</button>}</div>
          {confirm && <div role="alertdialog" className="rounded-xl border border-amber/50 bg-amber-soft p-4 text-sm"><p className="font-semibold">{confirm === 'suspended' ? 'Suspend this player?' : 'Reactivate this player?'}</p>
            <p className="mt-1 text-muted">{confirm === 'suspended' ? 'They are logged out immediately and cannot log in or play until reactivated.' : 'They will be able to log in and play again.'}</p>
            <div className="mt-3 flex gap-2"><Busy loading={busy} className={confirm === 'suspended' ? 'btn-danger' : 'btn-primary'} onClick={() => save({ status: confirm })}>Confirm</Busy><button className="btn-ghost" onClick={() => setConfirm(null)}>Cancel</button></div></div>}
        </div>)}
    </Modal>
  );
}
export default function Players() {
  const [page, setPage] = useState(1); const [search, setSearch] = useState(''); const [status, setStatus] = useState(''); const [ver, setVer] = useState(''); const [sel, setSel] = useState<string | null>(null);
  const { data, meta, loading, error, reload } = useApi<any[]>(`/admin/users?${qs({ page, limit: 15, search, status, verification: ver })}`);
  return (
    <div><PageTitle title="Players" />
      <FilterBar>
        <div className="min-w-[200px] flex-1"><label className="label" htmlFor="ps">Search</label><input id="ps" className="input" placeholder="Name, username, email or mobile" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></div>
        <div><label className="label" htmlFor="pst">Account</label><select id="pst" className="input" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All</option><option value="active">Active</option><option value="suspended">Suspended</option></select></div>
        <div><label className="label" htmlFor="pv">Verification</label><select id="pv" className="input" value={ver} onChange={(e) => { setVer(e.target.value); setPage(1); }}><option value="">All</option>{['unverified', 'pending', 'verified', 'rejected'].map((v) => <option key={v}>{v}</option>)}</select></div>
      </FilterBar>
      <div className="card overflow-hidden">{loading && !data ? <Spinner /> : error ? <div className="p-4"><ErrorNote>{error}</ErrorNote></div> : !data?.length ? <Empty title="No players match" /> : (<>
        <DataTable rows={data} rowKey={(u) => u._id} onRow={(u) => setSel(u._id)} cols={[
          { key: 'n', header: 'Player', render: (u) => <span><span className="font-semibold">{u.fullName}</span><br /><span className="text-xs text-muted">@{u.username}</span></span> },
          { key: 'e', header: 'Email', render: (u) => u.email }, { key: 'b', header: 'Balance', render: (u) => <Money minor={u.balance} /> },
          { key: 's', header: 'Account', render: (u) => <Badge value={u.status} /> }, { key: 'v', header: 'Verification', render: (u) => <Badge value={u.verificationStatus} /> }, { key: 'r', header: 'Registered', render: (u) => fmtDate(u.createdAt) }]} />
        <Pagination page={page} total={meta?.total ?? 0} limit={15} onPage={setPage} /></>)}</div>
      {sel && <PlayerModal id={sel} onClose={() => setSel(null)} onChanged={reload} />}
    </div>
  );
}
