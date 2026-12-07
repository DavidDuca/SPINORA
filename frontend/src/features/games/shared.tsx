import { ReactNode, useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, Volume2, VolumeX } from 'lucide-react';
import { Badge, Empty, Spinner } from '../../components/ui';
import { Money } from '../../components/Money';
import { useApi } from '../../hooks/useApi';
import { useWallet } from '../../context/WalletContext';
import { fmtDate } from '../../utils/format';
import type { GameInfo, GameSessionView } from '../../types';

export function GameHeader({ game, sound, sessionWinnings }: { game: GameInfo; sound?: { on: boolean; toggle: () => void }; sessionWinnings: number }) {
  const { balance } = useWallet();
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3"><Link to="/games" aria-label="Back to lobby" className="btn-ghost !min-h-[40px] !px-3"><ChevronLeft size={18} /></Link>
        <div><h1 className="text-2xl font-bold sm:text-3xl">{game.name}</h1><p className="text-sm text-muted">Account wallet</p></div></div>
      <div className="flex items-center gap-2">
        {sound && <button onClick={sound.toggle} aria-pressed={sound.on} aria-label={sound.on ? 'Turn sound off' : 'Turn sound on'} className="btn-ghost !min-h-[44px] !px-3">{sound.on ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>}
        <div className="rounded-xl border border-amber/40 bg-amber/10 px-3 py-2 text-right" aria-label="Winnings in this game session">
          <p className="text-xs text-muted">Session won</p><p className="font-bold text-amber" aria-live="polite"><Money minor={sessionWinnings} /></p>
        </div>
        <div className="rounded-xl border border-line bg-panel px-4 py-2 text-right"><p className="text-xs text-muted">Balance</p><p className="font-bold" aria-live="polite">{balance === null ? '—' : <Money minor={balance} />}</p></div>
      </div>
    </div>
  );
}
export function useSessionWinnings() {
  const [winnings, setWinnings] = useState(0);
  const addWinnings = useCallback((payout: number) => {
    if (payout > 0) setWinnings((current) => current + payout);
  }, []);
  return { winnings, addWinnings };
}
export function BetPanel({ game, value, onChange, disabled, error }: { game: GameInfo; value: string; onChange: (v: string) => void; disabled?: boolean; error?: string }) {
  const { balance } = useWallet();
  const clamp = (minor: number) => Math.min(game.maxBet, Math.max(game.minBet, minor));
  const set = (minor: number) => onChange((clamp(Math.round(minor)) / 100).toFixed(2));
  const cur = Math.round((Number(value) || 0) * 100);
  return (
    <div>
      <label htmlFor="bet" className="label">Bet (credits)</label>
      <div className="flex gap-2">
        <input id="bet" inputMode="decimal" className="input text-lg font-semibold" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} aria-describedby="bet-d" />
      </div>
      <div className="mt-2 grid grid-cols-4 gap-2">
        {[['Min', () => set(game.minBet)], ['½', () => set(cur / 2)], ['2×', () => set(cur * 2)], ['Max', () => set(Math.min(game.maxBet, balance ?? game.maxBet))]].map(([l, f]: any) => (
          <button key={l} type="button" disabled={disabled} onClick={f} className="btn-ghost !min-h-[44px] !px-2 text-sm">{l}</button>))}
      </div>
      <p id="bet-d" className={`mt-1.5 text-sm ${error ? 'text-coral' : 'text-muted'}`} role={error ? 'alert' : undefined}>{error || <>Limits: <Money minor={game.minBet} /> to <Money minor={game.maxBet} /></>}</p>
    </div>
  );
}
/** Returns an error message, or '' when the bet looks valid. The server re-validates everything. */
export function checkBet(game: GameInfo, value: string, balance: number | null) {
  const n = Number(value); if (!value.trim() || !Number.isFinite(n) || n <= 0) return 'Enter a bet greater than zero';
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return 'Use at most 2 decimal places';
  const m = Math.round(n * 100);
  if (m < game.minBet || m > game.maxBet) return `Bet must be between ${game.minBet / 100} and ${game.maxBet / 100} credits`;
  if (balance !== null && m > balance) return 'Not enough credits for this bet';
  return '';
}

export function useGameHistory(gameId: string) {
  const r = useApi<GameSessionView[]>(`/games/history?gameId=${gameId}&limit=10`);
  return r;
}
export function HistoryPanel({ title = 'Recent games', loading, rows, describe }: { title?: string; loading: boolean; rows: GameSessionView[] | null; describe: (s: GameSessionView) => ReactNode }) {
  return (
    <section className="card overflow-hidden" aria-label={title}><h2 className="border-b border-line px-5 py-3 font-bold">{title}</h2>
      {loading && !rows ? <Spinner /> : !rows?.length ? <Empty title="No rounds yet">Your results will be listed here.</Empty> : (
        <ul className="divide-y divide-line">{rows.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
            <div className="min-w-0"><p className="truncate">{describe(s)}</p><p className="text-xs text-muted">{fmtDate(s.createdAt)} · {s.outcome?.freeDeal ? 'Free deal' : <>bet <Money minor={s.bet} /></>}</p></div>
            {s.status === 'open' ? <Badge value="open" /> : <Money minor={s.payout - s.bet} signed className="shrink-0 font-semibold" />}</li>))}</ul>)}
    </section>
  );
}
export function Collapsible({ title, children, defaultOpen = false }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="card"><button onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-[48px] w-full items-center justify-between px-5 text-left font-bold">{title}<span className="text-muted">{open ? '−' : '+'}</span></button>
      {open && <div className="border-t border-line p-5 text-sm">{children}</div>}</section>
  );
}
