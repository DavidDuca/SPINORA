import { Badge, DataTable, ErrorNote, PageTitle, Spinner } from '../../components/ui';
import { Money } from '../../components/Money';
import { useApi } from '../../hooks/useApi';
import { fmtDate } from '../../utils/format';
import { GAME_NAMES, TX_LABELS } from '../../utils/labels';
import { Stat } from './kit';
import { Link } from 'react-router-dom';

export default function Overview() {
  const { data: d, loading, error } = useApi<any>('/admin/dashboard');
  if (loading) return <Spinner />; if (error || !d) return <ErrorNote>{error || 'Could not load the dashboard.'}</ErrorNote>;
  const net = d.activity.wagered - d.activity.paidOut;
  return (
    <div className="space-y-6"><PageTitle title="Overview" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Registered players" value={d.players} hint={`${d.suspended} suspended`} />
        <Link to="/admin/deposits?status=Pending"><Stat label="Deposit requests to review" value={d.pendingDeposits} tone={d.pendingDeposits ? 'text-amber' : ''} hint="Pending + under review" /></Link>
        <Link to="/admin/withdrawals?status=Pending"><Stat label="Withdrawal requests to review" value={d.pendingWithdrawals} tone={d.pendingWithdrawals ? 'text-amber' : ''} hint="Pending + under review" /></Link>
        <Stat label="Credits in player wallets" value={<Money minor={d.creditsInWallets} />} hint="Account balances" />
        <Stat label="Net game result" value={<Money minor={net} signed />} hint="Wagered minus paid out" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total wagered" value={<Money minor={d.activity.wagered} />} /><Stat label="Total paid out" value={<Money minor={d.activity.paidOut} />} />
        <Stat label="Deposit credits" value={<Money minor={d.activity.depositsCredited} />} /><Stat label="Admin adjustments" value={<Money minor={d.activity.adjustments} signed />} />
      </div>
      <div className="card overflow-hidden"><h2 className="border-b border-line px-5 py-3 font-bold">Games</h2>
        <DataTable rows={d.byGame} rowKey={(g: any) => g._id} cols={[{ key: 'g', header: 'Game', render: (g: any) => GAME_NAMES[g._id] }, { key: 's', header: 'Sessions', render: (g: any) => g.sessions },
          { key: 'w', header: 'Wagered', render: (g: any) => <Money minor={g.wagered} /> }, { key: 'p', header: 'Paid out', render: (g: any) => <Money minor={g.paidOut} /> },
          { key: 'r', header: 'Realized return', render: (g: any) => (g.wagered ? `${((g.paidOut / g.wagered) * 100).toFixed(1)}%` : '—') }]} /></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card overflow-hidden"><h2 className="border-b border-line px-5 py-3 font-bold">Recent transactions</h2>
          <ul className="divide-y divide-line">{d.recentTransactions.map((t: any) => <li key={t._id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><div><p>{t.userId?.username} · {TX_LABELS[t.type]}</p><p className="text-xs text-muted">{fmtDate(t.createdAt)}</p></div><Money minor={t.amount} signed className="font-semibold" /></li>)}</ul></div>
        <div className="card overflow-hidden"><h2 className="border-b border-line px-5 py-3 font-bold">Recent game sessions</h2>
          <ul className="divide-y divide-line">{d.recentSessions.map((s: any) => <li key={s._id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><div><p>{s.userId?.username} · {GAME_NAMES[s.gameId]}</p><p className="text-xs text-muted">{fmtDate(s.createdAt)} · bet <Money minor={s.bet} /></p></div>
            {s.status === 'open' ? <Badge value="open" /> : <Money minor={s.payout - s.bet} signed className="font-semibold" />}</li>)}</ul></div>
      </div>
    </div>
  );
}
