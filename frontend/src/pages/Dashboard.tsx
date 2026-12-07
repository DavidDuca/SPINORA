import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Clock3, Dices } from 'lucide-react';
import { Badge, Empty, ErrorNote, PageTitle, Spinner } from '../components/ui';
import { Money } from '../components/Money';
import { GAME_ART, GAME_ACCENT } from '../components/GameArt';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { useWallet } from '../context/WalletContext';
import { fmtDate } from '../utils/format';
import { GAME_NAMES, TX_LABELS } from '../utils/labels';

export default function Dashboard() {
  const { user } = useAuth(); const { balance } = useWallet();
  const { data: d, loading, error } = useApi<any>('/users/dashboard');
  const { data: games } = useApi<any[]>('/games');
  if (loading) return <Spinner />; if (error || !d) return <ErrorNote>{error || 'Could not load your dashboard.'}</ErrorNote>;
  return (
    <div className="space-y-6">
      <PageTitle title={`Welcome back, ${user?.fullName.split(' ')[0]}`} />
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card relative overflow-hidden p-6 md:col-span-1">
          <div className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-violet/30 blur-2xl" />
          <p className="text-sm text-muted">Account balance</p>
          <p className="mt-1 font-display text-3xl font-bold"><Money minor={balance ?? d.balance} /></p>
          <div className="mt-4 flex gap-2"><Link to="/games" className="btn-primary !min-h-[40px]">Play</Link><Link to="/deposit" className="btn-ghost !min-h-[40px]">Deposit</Link></div>
        </div>
        <div className="card p-6"><div className="flex items-center gap-2 text-sm text-muted"><Dices size={16} />Game sessions</div><p className="mt-1 font-display text-3xl font-bold">{d.totalSessions}</p>
          <p className="mt-2 text-sm text-muted">Rounds you have played across all games.</p></div>
        <div className="card space-y-3 p-6">
          <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm text-muted"><BadgeCheck size={16} />Account verification</span><Badge value={d.verificationStatus} /></div>
          <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm text-muted"><Clock3 size={16} />Deposit requests</span>
            {d.latestDeposit ? <Badge value={d.latestDeposit.status} /> : <span className="text-sm text-muted">None yet</span>}</div>
          {d.pendingDeposits > 0 && <p className="text-sm text-amber">{d.pendingDeposits} awaiting review. Wallet credit follows external payment verification.</p>}
        </div>
      </div>

      <section aria-labelledby="av-h"><div className="mb-3 flex items-center justify-between"><h2 id="av-h" className="text-xl font-bold">Available games</h2><Link to="/games" className="flex items-center gap-1 text-sm text-aqua hover:underline">All games<ArrowRight size={14} /></Link></div>
        <div className="grid gap-4 sm:grid-cols-3">{(games ?? []).map((g) => { const Art = (GAME_ART as any)[g.id]; return (
          <Link key={g.id} to={`/games/${g.id}`} className="card overflow-hidden transition hover:border-violet"><div className={`bg-gradient-to-b ${GAME_ACCENT[g.id]} to-transparent p-3`}><Art className="mx-auto h-24 w-full" /></div>
            <div className="flex items-center justify-between p-4"><span className="font-bold">{g.name}</span><Badge value={g.status} /></div></Link>); })}</div></section>

      <section aria-labelledby="ra-h" className="grid gap-4 lg:grid-cols-2">
        <div className="card overflow-hidden"><h2 id="ra-h" className="border-b border-line px-5 py-4 font-bold">Recent wallet activity</h2>
          {!d.recentTransactions.length ? <Empty title="Nothing yet" /> : <ul className="divide-y divide-line">{d.recentTransactions.map((t: any) => (
            <li key={t._id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><div><p>{TX_LABELS[t.type] ?? t.type}</p><p className="text-xs text-muted">{fmtDate(t.createdAt)}</p></div><Money minor={t.amount} signed className="font-semibold" /></li>))}</ul>}
          <Link to="/wallet" className="block border-t border-line px-5 py-3 text-sm text-aqua hover:underline">View full history</Link></div>
        <div className="card overflow-hidden"><h2 className="border-b border-line px-5 py-4 font-bold">Recent games</h2>
          {!d.recentSessions.length ? <Empty title="No games played yet" /> : <ul className="divide-y divide-line">{d.recentSessions.map((s: any) => (
            <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm"><div><p>{GAME_NAMES[s.gameId]}</p><p className="text-xs text-muted">{fmtDate(s.createdAt)}</p></div>
              {s.status === 'open' ? <Badge value="open" /> : <Money minor={s.payout - s.bet} signed className="font-semibold" />}</li>))}</ul>}</div>
      </section>
    </div>
  );
}
