import { FormEvent, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Busy, DataTable, Empty, ErrorNote, Modal, PageTitle, Pagination, Spinner, TextInput } from '../../components/ui';
import { Money } from '../../components/Money';
import { useApi } from '../../hooks/useApi';
import { api, toApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { uid } from '../../utils/sound';
import { fmtDate } from '../../utils/format';
import { TX_LABELS } from '../../utils/labels';
import { FilterBar, qs } from './kit';

function AdjustModal({ onClose, onDone, presetId, presetName }: { onClose: () => void; onDone: () => void; presetId?: string; presetName?: string }) {
  const toast = useToast(); const [q, setQ] = useState(presetName ?? ''); const [picked, setPicked] = useState<any>(presetId ? { _id: presetId, username: presetName } : null);
  const { data: found } = useApi<any[]>(!picked && q.length >= 2 ? `/admin/users?search=${encodeURIComponent(q)}&limit=5` : null, [q, picked]);
  const [amount, setAmount] = useState(''); const [reason, setReason] = useState(''); const [errs, setErrs] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false); const [key] = useState(uid); const [sure, setSure] = useState(false);
  const submit = async (e: FormEvent) => { e.preventDefault(); setErrs({});
    const n = Number(amount); if (!picked) return setErrs({ userId: 'Choose a player' }); if (!n || !Number.isFinite(n)) return setErrs({ amount: 'Enter a non-zero amount (negative to deduct)' }); if (reason.trim().length < 5) return setErrs({ reason: 'A reason of at least 5 characters is required' });
    if (!sure) return setSure(true); setBusy(true);
    try { await api.post('/admin/wallet/adjustments', { userId: picked._id, amount: n, reason }, { headers: { 'Idempotency-Key': key } }); toast('Adjustment recorded', 'success'); onDone(); onClose(); }
    catch (x) { const a = toApiError(x); setErrs(a.fields ?? { _: a.message }); setSure(false); } finally { setBusy(false); } };
  return (
    <Modal title="Adjust virtual credits" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {errs._ && <ErrorNote>{errs._}</ErrorNote>}
        <div><label className="label" htmlFor="pl">Player</label>
          {picked ? <div className="flex items-center justify-between rounded-xl border border-line px-4 py-2.5"><span>@{picked.username}</span><button type="button" className="text-sm text-aqua" onClick={() => { setPicked(null); setQ(''); setSure(false); }}>Change</button></div> : (<>
            <input id="pl" className="input" placeholder="Search username, name or email" value={q} onChange={(e) => setQ(e.target.value)} />
            {found?.length ? <ul className="mt-2 divide-y divide-line rounded-xl border border-line">{found.map((u) => <li key={u._id}><button type="button" className="flex min-h-[44px] w-full items-center justify-between px-4 text-left hover:bg-panel2" onClick={() => setPicked(u)}><span>{u.fullName} <span className="text-muted">@{u.username}</span></span><Money minor={u.balance} /></button></li>)}</ul> : null}</>)}
          {errs.userId && <p role="alert" className="mt-1.5 text-sm text-coral">{errs.userId}</p>}</div>
        <TextInput label="Amount (credits, negative to deduct)" inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setSure(false); }} error={errs.amount} placeholder="e.g. 100 or -25.50" />
        <TextInput label="Reason (recorded in the audit log and shown to the player)" value={reason} onChange={(e) => { setReason(e.target.value); setSure(false); }} error={errs.reason} maxLength={500} />
        {sure && <div role="alertdialog" className="rounded-xl border border-amber/50 bg-amber-soft p-3 text-sm">Adjust <strong>@{picked?.username}</strong> by <strong>{Number(amount) > 0 ? '+' : ''}{amount}</strong> credits? This creates a permanent ledger entry.</div>}
        <Busy type="submit" loading={busy} className="btn-primary w-full">{sure ? 'Confirm adjustment' : 'Review adjustment'}</Busy>
      </form>
    </Modal>
  );
}
export default function AdminWallet() {
  const [sp] = useSearchParams(); const userId = sp.get('userId') ?? ''; const [page, setPage] = useState(1); const [type, setType] = useState(''); const [player, setPlayer] = useState(sp.get('player') ?? ''); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [adj, setAdj] = useState(false);
  useEffect(() => setPage(1), [type, player, from, to]);
  const { data, meta, loading, error, reload } = useApi<any[]>(`/admin/wallet/transactions?${qs({ page, limit: 20, type, player: userId ? undefined : player, userId, from, to })}`);
  return (
    <div><PageTitle title="Wallet ledger"><button className="btn-primary" onClick={() => setAdj(true)}>Adjust credits</button></PageTitle>
      <FilterBar>
        <div className="min-w-[180px] flex-1"><label className="label" htmlFor="wp">Player</label><input id="wp" className="input" placeholder="Username, name or email" value={player} onChange={(e) => setPlayer(e.target.value)} disabled={!!userId} /></div>
        <div><label className="label" htmlFor="wt">Type</label><select id="wt" className="input" value={type} onChange={(e) => setType(e.target.value)}><option value="">All</option>{Object.entries(TX_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div><label className="label" htmlFor="wf">From</label><input id="wf" type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><label className="label" htmlFor="wto">To</label><input id="wto" type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        {userId && <a href="/admin/wallet" className="btn-ghost">Clear player filter</a>}
      </FilterBar>
      <div className="card overflow-hidden">{loading && !data ? <Spinner /> : error ? <div className="p-4"><ErrorNote>{error}</ErrorNote></div> : !data?.length ? <Empty title="No ledger entries match" /> : (<>
        <DataTable rows={data} rowKey={(t) => t._id} cols={[{ key: 'd', header: 'Date', render: (t) => fmtDate(t.createdAt) }, { key: 'p', header: 'Player', render: (t) => `@${t.userId?.username}` }, { key: 't', header: 'Type', render: (t) => TX_LABELS[t.type] },
          { key: 'a', header: 'Amount', render: (t) => <Money minor={t.amount} signed className="font-semibold" /> }, { key: 'pb', header: 'Before', render: (t) => <Money minor={t.previousBalance} /> }, { key: 'nb', header: 'After', render: (t) => <Money minor={t.newBalance} /> },
          { key: 'n', header: 'Description', render: (t) => <span className="text-muted">{t.description}</span> }]} />
        <Pagination page={page} total={meta?.total ?? 0} limit={20} onPage={setPage} /></>)}</div>
      {adj && <AdjustModal onClose={() => setAdj(false)} onDone={reload} presetId={userId || undefined} presetName={userId ? player : undefined} />}
    </div>
  );
}
