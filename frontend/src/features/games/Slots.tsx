import { useEffect, useMemo, useRef, useState } from 'react';
import { Busy, ErrorNote } from '../../components/ui';
import { Money } from '../../components/Money';
import { api, toApiError } from '../../services/api';
import { useWallet } from '../../context/WalletContext';
import { prefersReducedMotion, uid, useSound } from '../../utils/sound';
import { BetPanel, checkBet, Collapsible, GameHeader, HistoryPanel, useGameHistory, useSessionWinnings } from './shared';
import { SlotSymbol, SYMBOLS, SYMBOL_NAMES } from './SlotSymbols';
import type { GameInfo } from '../../types';

const START: string[][] = [['crown', 'moon', 'lantern'], ['gem', 'comet', 'orbit'], ['lantern', 'crown', 'moon'], ['orbit', 'gem', 'comet'], ['moon', 'lantern', 'crown']];
const rand = () => SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)]; // cosmetic only: the result always comes from the server

export default function Slots({ game }: { game: GameInfo }) {
  const { balance, setBalance, holdUpdates } = useWallet(); const sound = useSound(true); const hist = useGameHistory(game.id);
  const { winnings, addWinnings } = useSessionWinnings();
  const [bet, setBet] = useState('1.00'); const [err, setErr] = useState(''); const [betErr, setBetErr] = useState('');
  const [grid, setGrid] = useState<string[][]>(START); const [spinning, setSpinning] = useState<boolean[]>([false, false, false, false, false]);
  const [result, setResult] = useState<any>(null); const [busy, setBusy] = useState(false); const [flash, setFlash] = useState<string[][]>(START);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    if (!spinning.some(Boolean)) return;
    const t = setInterval(() => setFlash((f) => f.map((col, r) => (spinning[r] ? col.map(rand) : col))), 90);
    return () => clearInterval(t);
  }, [spinning]);

  const lines: number[][] = game.config.lines;
  const winCells = useMemo(() => {
    const s = new Set<string>(); (result?.outcome.lineWins ?? []).forEach((w: any) => lines[w.line - 1].slice(0, w.count).forEach((row, reel) => s.add(`${reel}-${row}`)));
    if (result?.outcome.scatterMultiplier) result.outcome.grid.forEach((col: string[], r: number) => col.forEach((sy, row) => sy === 'scatter' && s.add(`${r}-${row}`)));
    return s;
  }, [result, lines]);

  const spin = async () => {
    const e = checkBet(game, bet, balance); setBetErr(e); setErr(''); if (e) return;
    sound.activate();
    setBusy(true); setResult(null); holdUpdates(3200); setSpinning([true, true, true, true, true]);
    try {
      const r = (await api.post(`/games/${game.id}/play`, { bet: Number(bet) }, { headers: { 'Idempotency-Key': uid() } })).data.data;
      const quick = prefersReducedMotion(); const g: string[][] = r.session.outcome.grid;
      sound.beep(220, 60, 'square');
      g.forEach((col, i) => timers.current.push(window.setTimeout(() => {
        setFlash((f) => f.map((c, k) => (k === i ? col : c))); setSpinning((s) => s.map((v, k) => (k === i ? false : v))); sound.beep(300 + i * 60, 70, 'triangle');
        if (i === 4) {
          setGrid(g); setResult(r.session); setBalance(r.balance); setBusy(false); hist.reload();
          if (r.session.payout > 0) { addWinnings(r.session.payout); sound.win(); } else sound.lose();
        }
      }, quick ? 0 : 500 + i * 330)));
    } catch (x) {
      timers.current.forEach(clearTimeout); setSpinning([false, false, false, false, false]); setBusy(false); setErr(toApiError(x).message); holdUpdates(0);
    }
  };
  const shown = flash;
  const won = result?.payout > 0;
  return (
    <div>
      <GameHeader game={game} sound={sound} sessionWinnings={winnings} />
      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <div className="card overflow-hidden p-3 sm:p-5">
            <div className="grid grid-cols-5 gap-1.5 rounded-2xl bg-ink p-2 sm:gap-3 sm:p-4" role="group" aria-label="Slot reels">
              {shown.map((col, r) => (
                <div key={r} className="flex flex-col gap-1.5 sm:gap-3">{col.map((s, row) => {
                  const hit = !spinning[r] && winCells.has(`${r}-${row}`);
                  return <div key={row} className={`grid aspect-square place-items-center rounded-xl border bg-panel transition ${hit ? 'border-amber shadow-[0_0_0_2px_rgba(255,194,71,.35)]' : 'border-line'} ${spinning[r] ? 'opacity-70 blur-[1px]' : ''}`}>
                    <div className="w-[70%]"><SlotSymbol id={s} size={100} /></div></div>; })}
                </div>))}
            </div>
            <div className="mt-4 min-h-[64px]" aria-live="polite">
              {err ? <ErrorNote>{err}</ErrorNote> : busy ? <p className="text-center text-muted">Spinning…</p> : result ? (
                <div className={`rounded-xl border p-3 text-center ${won ? 'border-ok/50 bg-ok-soft' : 'border-line bg-panel2'}`}>
                  <p className="font-display text-xl font-bold">{won ? <>You won <Money minor={result.payout} /></> : 'No win this time'}</p>
                  {won && <p className="mt-1 text-sm text-muted">{[...result.outcome.lineWins.map((w: any) => `Line ${w.line}: ${w.count}× ${SYMBOL_NAMES[w.symbol]}`), result.outcome.scatterMultiplier ? `${result.outcome.scatters} scatters` : ''].filter(Boolean).join(' · ')}</p>}
                </div>) : <p className="text-center text-muted">Set your bet and press Spin.</p>}
            </div>
          </div>
          <div className="card grid items-end gap-4 p-4 sm:grid-cols-[1fr_auto] sm:p-5">
            <BetPanel game={game} value={bet} onChange={(v) => { setBet(v); setBetErr(''); }} disabled={busy} error={betErr} />
            <Busy onClick={spin} loading={busy} className="btn-coral !min-h-[56px] w-full px-10 text-lg sm:w-auto">Spin</Busy>
          </div>
        </div>
        <div className="space-y-4">
          <HistoryPanel title="Spin history" loading={hist.loading} rows={hist.data} describe={(s) => s.outcome?.lineWins?.length ? `${s.outcome.lineWins.length} winning line${s.outcome.lineWins.length > 1 ? 's' : ''}${s.outcome.scatterMultiplier ? ' + scatter' : ''}` : s.outcome?.scatterMultiplier ? `${s.outcome.scatters} scatters` : 'No win'} />
          <Collapsible title="Paytable" defaultOpen>
            <p className="mb-3 text-muted">Multiples of your line bet (bet ÷ {lines.length} lines). Wilds substitute for every symbol except scatter. Scatters pay anywhere on the reels as multiples of your total bet.</p>
            <table className="w-full"><thead><tr className="text-left text-muted"><th className="py-1 font-medium">Symbol</th><th>3</th><th>4</th><th>5</th></tr></thead><tbody>
              {Object.entries<any>(game.config.paytable).map(([s, p]) => <tr key={s} className="border-t border-line"><td className="flex items-center gap-2 py-1.5"><SlotSymbol id={s} size={26} />{SYMBOL_NAMES[s]}</td><td>{p[3]}×</td><td>{p[4]}×</td><td>{p[5]}×</td></tr>)}
              <tr className="border-t border-line"><td className="flex items-center gap-2 py-1.5"><SlotSymbol id="scatter" size={26} />Scatter (total bet)</td>{[3, 4, 5].map((n) => <td key={n}>{game.config.scatterPay[n]}×</td>)}</tr></tbody></table>
            <p className="mt-3 text-xs text-muted">Results are generated on the server.</p>
          </Collapsible>
        </div>
      </div>
    </div>
  );
}
