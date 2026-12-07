import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, DataTable, Empty, ErrorNote, Pagination, Spinner } from '../../components/ui';
import { Money } from '../../components/Money';
import { useApi } from '../../hooks/useApi';
import { api, toApiError } from '../../services/api';
import { fmtDate } from '../../utils/format';
import { GAME_NAMES, TX_LABELS } from '../../utils/labels';
import type { Deposit, GameSessionView, Tx, Withdrawal } from '../../types';
import { useToast } from '../../context/ToastContext';
import { useWallet } from '../../context/WalletContext';

export function TransactionList({ pageSize = 15, filter = true }: { pageSize?: number; filter?: boolean }) {
  const [page, setPage] = useState(1); const [type, setType] = useState('');
  const { data, meta, loading, error } = useApi<Tx[]>(`/wallet/transactions?page=${page}&limit=${pageSize}${type ? `&type=${type}` : ''}`);
  return (
    <div className="card overflow-hidden">
      {filter && <div className="flex items-center gap-3 border-b border-line p-4"><label htmlFor="txf" className="text-sm text-muted">Show</label>
        <select id="txf" className="input !w-auto" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}><option value="">All entries</option>{Object.entries(TX_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>}
      {loading ? <Spinner /> : error ? <div className="p-4"><ErrorNote>{error}</ErrorNote></div> : !data?.length ? <Empty title="No wallet entries yet">Play a game or submit a deposit request and the entries will show up here.</Empty> : (
        <><DataTable rows={data} rowKey={(t) => t._id} cols={[
          { key: 'd', header: 'Date', render: (t) => fmtDate(t.createdAt) }, { key: 't', header: 'Type', render: (t) => TX_LABELS[t.type] ?? t.type },
          { key: 'a', header: 'Amount', render: (t) => <Money minor={t.amount / 1} signed />, className: 'font-semibold' },
          { key: 'b', header: 'Balance after', render: (t) => <Money minor={t.newBalance} /> }, { key: 'n', header: 'Details', render: (t) => <span className="text-muted">{t.description}</span> }]} />
        <Pagination page={page} total={meta?.total ?? 0} limit={pageSize} onPage={setPage} /></>)}
    </div>
  );
}
export function DepositHistory({ reloadKey = 0 }: { reloadKey?: number }) {
  const [page, setPage] = useState(1); const toast = useToast(); const [n, setN] = useState(0);
  const { data, meta, loading, error, reload } = useApi<Deposit[]>(`/deposits?page=${page}&limit=10`, [reloadKey, n]);
  const cancel = async (id: string) => { try { await api.post(`/deposits/${id}/cancel`); toast('Request cancelled', 'success'); setN((x) => x + 1); reload(); } catch (e) { toast(toApiError(e).message, 'error'); } };
  return (
    <div className="card overflow-hidden">
      {loading ? <Spinner /> : error ? <div className="p-4"><ErrorNote>{error}</ErrorNote></div> : !data?.length ? <Empty title="No deposit requests yet">Requests you submit appear here with their review status.</Empty> : (
        <><DataTable rows={data} rowKey={(d) => d.id} cols={[
          { key: 'i', header: 'Request ID', render: (d) => <span className="font-mono text-xs">{d.depositRequestId}</span> }, { key: 'a', header: 'Amount', render: (d) => <Money minor={d.requestedAmount} /> },
          { key: 's', header: 'Submitted', render: (d) => fmtDate(d.createdAt) }, { key: 'r', header: 'Reference', render: (d) => <span className="font-mono text-xs">{d.referenceNumber}</span> },
          { key: 'st', header: 'Status', render: (d) => <Badge value={d.status} /> }, { key: 'rv', header: 'Reviewed', render: (d) => fmtDate(d.reviewedAt) },
          { key: 'm', header: 'Remarks', render: (d) => <span className="text-muted">{d.adminRemarks || '—'}</span> },
          { key: 'x', header: '', render: (d) => d.status === 'Pending' ? <button className="btn-ghost !min-h-[36px] !px-3 text-sm" onClick={() => cancel(d.id)}>Cancel</button> : null }]} />
        <Pagination page={page} total={meta?.total ?? 0} limit={10} onPage={setPage} /></>)}
    </div>
  );
}
export function WithdrawalHistory({ reloadKey = 0 }: { reloadKey?: number }) {
  const [page, setPage] = useState(1); const [n, setN] = useState(0); const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast(); const { refreshWallet } = useWallet();
  const { data, meta, loading, error, reload } = useApi<Withdrawal[]>(`/withdrawals?page=${page}&limit=10`, [reloadKey, n]);
  const cancel = async (id: string) => {
    setBusy(id);
    try {
      await api.post(`/withdrawals/${id}/cancel`); toast('Withdrawal request cancelled; funds returned to your wallet', 'success');
      setN((x) => x + 1); await refreshWallet(); reload();
    } catch (e) { toast(toApiError(e).message, 'error'); } finally { setBusy(null); }
  };
  return (
    <div className="card overflow-hidden">
      {loading ? <Spinner /> : error ? <div className="p-4"><ErrorNote>{error}</ErrorNote></div> : !data?.length ? <Empty title="No withdrawal requests yet">Your requests and their review messages will appear here.</Empty> : (
        <><DataTable rows={data} rowKey={(w) => w.id} cols={[
          { key: 'id', header: 'Request ID', render: (w) => <span className="font-mono text-xs">{w.withdrawalRequestId}</span> },
          { key: 'amount', header: 'Amount', render: (w) => <Money minor={w.requestedAmount} /> },
          { key: 'destination', header: 'Destination', render: (w) => <span>{w.paymentProvider} · {w.accountName} · {w.accountNumber}</span> },
          { key: 'submitted', header: 'Submitted', render: (w) => fmtDate(w.createdAt) },
          { key: 'status', header: 'Status', render: (w) => <Badge value={w.status} /> },
          { key: 'message', header: 'Admin message', render: (w) => <span className="text-muted">{w.adminRemarks || '—'}</span> },
          { key: 'action', header: '', render: (w) => w.status === 'Pending' ? <button className="btn-ghost !min-h-[36px] !px-3 text-sm" disabled={busy === w.id} onClick={() => cancel(w.id)}>{busy === w.id ? 'Cancelling…' : 'Cancel'}</button> : null },
        ]} />
        <Pagination page={page} total={meta?.total ?? 0} limit={10} onPage={setPage} /></>)}
    </div>
  );
}
export function GameHistoryList() {
  const [page, setPage] = useState(1);
  const { data, meta, loading, error } = useApi<GameSessionView[]>(`/games/history?page=${page}&limit=15`);
  return (
    <div className="card overflow-hidden">
      {loading ? <Spinner /> : error ? <div className="p-4"><ErrorNote>{error}</ErrorNote></div> : !data?.length ? <Empty title="No games played yet" action={<Link to="/games" className="btn-primary mt-2">Browse games</Link>}>Your completed rounds will be listed here.</Empty> : (
        <><DataTable rows={data} rowKey={(s) => s.id} cols={[
          { key: 'd', header: 'Date', render: (s) => fmtDate(s.createdAt) }, { key: 'g', header: 'Game', render: (s) => GAME_NAMES[s.gameId] ?? s.gameId },
          { key: 'b', header: 'Bet', render: (s) => <Money minor={s.bet} /> }, { key: 'p', header: 'Returned', render: (s) => s.status === 'open' ? '—' : <Money minor={s.payout} /> },
          { key: 'n', header: 'Net', render: (s) => s.status === 'open' ? <Badge value="open" /> : <Money minor={s.payout - s.bet} signed className="font-semibold" /> }]} />
        <Pagination page={page} total={meta?.total ?? 0} limit={15} onPage={setPage} /></>)}
    </div>
  );
}
