import { Link } from 'react-router-dom';
import { ShieldCheck, WalletCards, Scale } from 'lucide-react';
import { LogoMark } from '../components/Logo';
import { GAME_ART, GAME_ACCENT } from '../components/GameArt';
import { useAuth } from '../context/AuthContext';

const GAMES = [
  { id: 'color-game', name: 'Color Game', text: 'Pick a colour before the timer ends. Three dice decide the round.' },
  { id: 'super-ace', name: 'Super Ace', text: 'A three-card showdown with the dealer. Aces earn a bonus.' },
  { id: 'scatter-slots', name: 'Scatter Slots', text: 'Five reels, ten paylines, wilds and scatters.' },
] as const;

export default function Home() {
  const { user } = useAuth();
  return (
    <>
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-10 pt-12 md:grid-cols-[1.15fr_.85fr] md:pt-20">
        <div>
          <h1 className="text-4xl font-extrabold leading-[1.05] sm:text-5xl lg:text-6xl">Three original games. One wallet.</h1>
          <p className="mt-5 max-w-xl text-lg text-muted">Spin, roll and deal with virtual credits. Every result is drawn on the server and every credit movement is written to a ledger you can read.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {user ? <Link to="/games" className="btn-coral">Go to the games</Link> : (<><Link to="/register" className="btn-coral">Create your account</Link><Link to="/login" className="btn-ghost">Log in</Link></>)}
          </div>
          <p className="mt-4 text-sm text-muted">You start with free virtual credits. They have no cash value and cannot be withdrawn.</p>
        </div>
        <div className="relative mx-auto grid aspect-square w-full max-w-sm place-items-center" aria-hidden="true">
          <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-violet/30 via-coral/20 to-amber/20 blur-3xl" />
          <div className="relative"><LogoMark size={260} spin /></div>
        </div>
      </section>

      <section aria-labelledby="games-h" className="mx-auto max-w-6xl px-4 py-10">
        <h2 id="games-h" className="mb-6 text-2xl font-bold">Featured games</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {GAMES.map((g) => { const Art = GAME_ART[g.id]; return (
            <Link key={g.id} to={user ? `/games/${g.id}` : '/register'} className="card group overflow-hidden transition hover:border-violet">
              <div className={`bg-gradient-to-b ${GAME_ACCENT[g.id]} to-transparent p-4`}><Art className="mx-auto h-36 w-full" /></div>
              <div className="p-5"><h3 className="text-lg font-bold">{g.name}</h3><p className="mt-1 text-sm text-muted">{g.text}</p></div>
            </Link>); })}
        </div>
      </section>

      <section aria-labelledby="how-h" className="mx-auto max-w-6xl px-4 py-10">
        <h2 id="how-h" className="mb-6 text-2xl font-bold">How the platform works</h2>
        <div className="grid gap-6 md:grid-cols-3">
          {[[Scale, 'Results come from the server', 'Outcomes use a cryptographically secure random generator on the backend. The browser only displays what the server decided.'],
            [WalletCards, 'One wallet for every game', 'Each bet and win is a ledger entry with the balance before and after. Entries are never edited or deleted.'],
            [ShieldCheck, 'Deposits are checked by staff', 'A submitted deposit stays pending until an administrator reviews it. Submitting is not the same as being credited. This build runs in sandbox mode.']].map(([I, t, d]: any) => (
            <div key={t} className="flex gap-4"><div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-violet-soft text-violet"><I size={22} /></div>
              <div><h3 className="font-bold">{t}</h3><p className="mt-1 text-sm text-muted">{d}</p></div></div>))}
        </div>
      </section>
    </>
  );
}
