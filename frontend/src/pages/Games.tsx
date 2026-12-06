import { Link, useParams } from 'react-router-dom';
import { Badge, ErrorNote, PageTitle, Spinner } from '../components/ui';
import { Money } from '../components/Money';
import { GAME_ART, GAME_ACCENT } from '../components/GameArt';
import { useApi } from '../hooks/useApi';
import type { GameInfo } from '../types';
import NotFound from './NotFound';
import { PLAY_SCREENS } from '../features/games/registry';

export function Lobby() {
  const { data, loading, error } = useApi<GameInfo[]>('/games');
  return (
    <div><PageTitle title="Game lobby" />
      {loading ? <Spinner /> : error ? <ErrorNote>{error}</ErrorNote> : (
        <div className="grid gap-5 md:grid-cols-3">{data!.map((g) => { const Art = (GAME_ART as any)[g.id]; const off = g.status !== 'available'; return (
          <article key={g.id} className="card flex flex-col overflow-hidden"><div className={`bg-gradient-to-b ${GAME_ACCENT[g.id]} to-transparent p-4`}><Art className="mx-auto h-36 w-full" /></div>
            <div className="flex flex-1 flex-col gap-3 p-5"><div className="flex items-start justify-between gap-2"><h2 className="text-lg font-bold">{g.name}</h2><Badge value={g.status} /></div>
              <p className="flex-1 text-sm text-muted">{g.description}</p><p className="text-xs text-muted">Bets <Money minor={g.minBet} /> to <Money minor={g.maxBet} /> credits</p>
              {off ? <button className="btn-ghost" disabled>Unavailable</button> : <Link to={`/games/${g.id}`} className="btn-primary">Play {g.name}</Link>}</div></article>); })}</div>)}
    </div>
  );
}
export function GamePage() {
  const { gameId = '' } = useParams(); const { data, loading, error } = useApi<GameInfo>(`/games/${gameId}`);
  if (loading) return <Spinner />;
  if (error) return error.includes('not found') ? <NotFound /> : <ErrorNote>{error}</ErrorNote>;
  const Screen = PLAY_SCREENS[gameId];
  if (data!.status !== 'available') return <div className="space-y-4"><PageTitle title={data!.name} /><ErrorNote>This game is currently unavailable.</ErrorNote><Link to="/games" className="btn-ghost">Back to lobby</Link></div>;
  return Screen ? <Screen game={data!} /> : <div className="space-y-4"><PageTitle title={data!.name} /><p className="text-muted">The play screen for this game is not available yet.</p></div>;
}
