import { useEffect, useRef, useState } from 'react';
import { Busy, ErrorNote } from '../../components/ui';
import { Money } from '../../components/Money';
import { api, toApiError } from '../../services/api';
import { useWallet } from '../../context/WalletContext';
import { prefersReducedMotion, uid, useSound } from '../../utils/sound';
import { BetPanel, checkBet, Collapsible, GameHeader, HistoryPanel, useGameHistory } from './shared';
import type { GameInfo } from '../../types';

interface C { rank: string; suit: string }
const SUIT: Record<string, [string, boolean]> = { spades: ['♠', false], hearts: ['♥', true], diamonds: ['♦', true], clubs: ['♣', false] };
const WHEEL_COLORS = ['#176b59', '#423078', '#16706d', '#693d24', '#23643e', '#3c3a78', '#9c4c22', '#9c3046'];

function wheelTarget(rotation: number, slot: number) {
  const desired = (360 - (slot + 0.5) * 45 + 360) % 360;
  const current = ((rotation % 360) + 360) % 360;
  return rotation + 5 * 360 + (desired - current + 360) % 360;
}

function PrizeWheel({ multipliers, rotation, slot, spinning }: { multipliers: number[]; rotation: number; slot?: number; spinning: boolean }) {
  const cx = 120, cy = 120, radius = 112;
  const point = (angle: number) => ({ x: cx + Math.cos((angle * Math.PI) / 180) * radius, y: cy + Math.sin((angle * Math.PI) / 180) * radius });
  return (
    <div className="mx-auto w-full max-w-[17rem] text-center">
      <p className="mb-2 text-sm font-bold">Win prize wheel</p>
      <div className="relative mx-auto aspect-square w-full">
        <div className="absolute left-1/2 top-0 z-10 -translate-x-1/2 border-x-[10px] border-t-[18px] border-x-transparent border-t-amber drop-shadow" />
        <svg viewBox="0 0 240 240" role="img" aria-label="Eight-slot Super Ace prize wheel" className="h-full w-full overflow-visible drop-shadow-lg">
          <g style={{ transform: `rotate(${rotation}deg)`, transformBox: 'view-box', transformOrigin: 'center', transition: spinning ? 'transform 4.5s cubic-bezier(0.12, 0.82, 0.14, 1)' : 'none' }}>
            {multipliers.map((multiplier, index) => {
              const start = -90 + index * 45, end = start + 45;
              const a = point(start), b = point(end), label = point(start + 22.5);
              return <g key={index}>
                <path d={`M ${cx} ${cy} L ${a.x} ${a.y} A ${radius} ${radius} 0 0 1 ${b.x} ${b.y} Z`}
                  fill={WHEEL_COLORS[index % WHEEL_COLORS.length]} stroke={slot === index ? '#fff' : '#f6e5ad'} strokeWidth={slot === index ? 4 : 1.5} />
                <text x={cx + (label.x - cx) * 0.68} y={cy + (label.y - cy) * 0.68} textAnchor="middle" dominantBaseline="middle"
                  fill="#fff" fontSize="15" fontWeight="800">{multiplier}×</text>
              </g>;
            })}
            <circle cx={cx} cy={cy} r="23" fill="#121322" stroke="#f6e5ad" strokeWidth="3" />
            <text x={cx} y={cy + 1} textAnchor="middle" dominantBaseline="middle" fill="#fff" fontSize="8" fontWeight="800">SPIN</text>
          </g>
        </svg>
      </div>
      <p className="mt-2 text-xs text-muted" aria-live="polite">
        {spinning ? 'Spinning…' : slot === undefined ? 'Spins automatically on every win' : `Landed on ${multipliers[slot]}×`}
      </p>
    </div>
  );
}

function PlayingCard({ card, faceUp, delay = 0 }: { card?: C; faceUp: boolean; delay?: number }) {
  const [sym, red] = card ? SUIT[card.suit] : ['', false];
  const tone = red ? 'text-coral' : 'text-ink';
  return (
    <div className="relative h-32 w-[5.25rem] sm:h-40 sm:w-28" style={{ perspective: 600 }} role="img" aria-label={faceUp && card ? `${card.rank} of ${card.suit}` : 'Face-down card'}>
      <div className="absolute inset-0 transition-transform duration-500 [transform-style:preserve-3d] motion-reduce:transition-none" style={{ transform: faceUp ? 'rotateY(0)' : 'rotateY(180deg)', transitionDelay: `${delay}ms` }}>
        <div className={`absolute inset-0 overflow-hidden rounded-xl border-2 border-line bg-fg [backface-visibility:hidden] ${tone}`}>
          <div className="absolute left-1.5 top-1 flex flex-col items-center font-display text-base font-extrabold leading-none sm:left-2 sm:top-1.5 sm:text-lg"><span>{card?.rank}</span><span className="text-sm sm:text-base">{sym}</span></div>
          <div className="absolute inset-0 grid place-items-center text-4xl sm:text-5xl">{sym}</div>
          <div className="absolute bottom-1 right-1.5 flex rotate-180 flex-col items-center font-display text-base font-extrabold leading-none sm:bottom-1.5 sm:right-2 sm:text-lg"><span>{card?.rank}</span><span className="text-sm sm:text-base">{sym}</span></div>
        </div>
        <div className="absolute inset-0 rounded-xl border-2 border-violet bg-violet-soft [backface-visibility:hidden] [transform:rotateY(180deg)]"><div className="m-2 h-[calc(100%-1rem)] rounded-lg border-2 border-dashed border-violet/70" /></div>
      </div>
    </div>
  );
}
const Hand = ({ title, cards, shown, base, note }: { title: string; cards?: C[]; shown: number; base: number; note?: string }) => (
  <div className="text-center"><p className="mb-2 text-sm font-semibold text-muted">{title}{note && <span className="ml-2 rounded-full bg-panel2 px-2 py-0.5 text-xs text-fg">{note}</span>}</p>
    <div className="flex justify-center gap-2 sm:gap-3">{[0, 1, 2].map((i) => <PlayingCard key={i} card={cards?.[i]} faceUp={!!cards && shown > base + i} delay={0} />)}</div></div>
);

export default function SuperAce({ game }: { game: GameInfo }) {
  const { balance, setBalance, holdUpdates } = useWallet(); const sound = useSound(); const hist = useGameHistory(game.id);
  const [bet, setBet] = useState('1.00'); const [err, setErr] = useState(''); const [betErr, setBetErr] = useState('');
  const [round, setRound] = useState<any>(null); const [shown, setShown] = useState(0); const [busy, setBusy] = useState(false);
  const [freeDeals, setFreeDeals] = useState(0); const [wheelRotation, setWheelRotation] = useState(0); const [wheelSpinning, setWheelSpinning] = useState(false);
  const timer = useRef<number>(); const finishTimer = useRef<number>(); const wheelFrame = useRef<number>(); const wheelTimer = useRef<number>();
  const refreshState = async () => {
    const state = (await api.get('/games/super-ace/state')).data.data;
    setFreeDeals(state.freeDeals); setBalance(state.balance);
  };
  useEffect(() => {
    let active = true;
    api.get('/games/super-ace/state').then(({ data }) => {
      if (!active) return;
      const state = data.data;
      setFreeDeals(state.freeDeals); setBalance(state.balance);
    }).catch((x) => { if (active) setErr(toApiError(x).message); });
    return () => {
      active = false;
      if (timer.current !== undefined) window.clearInterval(timer.current);
      if (finishTimer.current !== undefined) window.clearTimeout(finishTimer.current);
      if (wheelFrame.current !== undefined) window.cancelAnimationFrame(wheelFrame.current);
      if (wheelTimer.current !== undefined) window.clearTimeout(wheelTimer.current);
    };
  }, [setBalance]);

  useEffect(() => {
    if (!round || shown < 6 || round.outcome?.result !== 'win') { setWheelSpinning(false); return; }
    const slot = round.outcome.rouletteSlot;
    if (!Number.isInteger(slot) || slot < 0 || slot >= game.config.wheelMultipliers.length) return;
    if (prefersReducedMotion()) {
      setWheelRotation((rotation) => wheelTarget(rotation, slot));
      setWheelSpinning(false);
      return;
    }
    setWheelSpinning(true);
    wheelFrame.current = window.requestAnimationFrame(() => setWheelRotation((rotation) => wheelTarget(rotation, slot)));
    wheelTimer.current = window.setTimeout(() => setWheelSpinning(false), 4600);
    return () => {
      if (wheelFrame.current !== undefined) window.cancelAnimationFrame(wheelFrame.current);
      if (wheelTimer.current !== undefined) window.clearTimeout(wheelTimer.current);
    };
  }, [round?.id, shown, game.config.wheelMultipliers.length]);

  const reveal = (session: any, newBalance: number) => {
    setRound(session); setShown(0); setBusy(true);
    holdUpdates(3600); sound.beep(260, 60, 'square', 0.075);
    const done = () => {
      setBalance(newBalance); setBusy(false); hist.reload();
      if (session.payout > 0) sound.win(0.08);
      else sound.beep(160, 160, 'sawtooth', 0.075);
      void refreshState();
    };
    if (prefersReducedMotion()) { setShown(6); done(); return; }
    let n = 0;
    timer.current = window.setInterval(() => {
      n++; setShown(n); sound.beep(400 + n * 40, 50, 'triangle', 0.065);
      if (n >= 6) {
        if (timer.current !== undefined) window.clearInterval(timer.current);
        finishTimer.current = window.setTimeout(done, 650);
      }
    }, 380);
  };

  const deal = async () => {
    const e = checkBet(game, bet, balance); setBetErr(e); setErr(''); if (e) return;
    setBusy(true); setRound(null); setShown(0); setWheelRotation(0);
    try {
      const r = (await api.post(`/games/${game.id}/play`, { bet: Number(bet) }, { headers: { 'Idempotency-Key': uid() } })).data.data;
      reveal(r.session, r.balance);
    } catch (x) { setBusy(false); setErr(toApiError(x).message); holdUpdates(0); }
  };

  const playFreeDeal = async () => {
    setBusy(true); setRound(null); setShown(0); setWheelRotation(0); setErr('');
    try {
      const r = (await api.post('/games/super-ace/free-play', {}, { headers: { 'Idempotency-Key': uid() } })).data.data;
      reveal(r.session, r.balance);
    } catch (x) { setBusy(false); setErr(toApiError(x).message); holdUpdates(0); void refreshState(); }
  };

  const o = round?.outcome; const finished = round && shown >= 6 && !busy && !wheelSpinning;
  const multipliers = game.config.wheelMultipliers as number[];
  return (
    <div>
      <GameHeader game={game} sound={sound} />
      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <div className="card space-y-6 bg-gradient-to-b from-violet-soft/60 to-panel/90 p-5 sm:p-8">
            <Hand title="Dealer" cards={o?.dealerHand} shown={shown} base={3} note={finished ? o.dealerRank : undefined} />
            <div className="min-h-[72px]" aria-live="polite">
              {err ? <ErrorNote>{err}</ErrorNote> : round?.outcome?.result === 'win' && wheelSpinning ? (
                <p className="text-center font-semibold text-amber" aria-live="polite">The prize wheel is spinning…</p>
              ) : finished ? (
                <div className={`mx-auto max-w-md rounded-xl border p-3 text-center ${o.result === 'win' ? 'border-ok/50 bg-ok-soft' : o.result === 'push' ? 'border-amber/50 bg-amber-soft' : 'border-line bg-panel2'}`}>
                  <p className="font-display text-xl font-bold">
                    {o.freeDeal ? (o.result === 'win' ? <>Free deal reward: <Money minor={round.payout} /> · {o.rouletteMultiplier}×</> : o.result === 'push' ? 'Free deal push' : 'No payout from this free deal') :
                      o.result === 'win' ? <>You get <Money minor={round.payout} /> total · {o.rouletteMultiplier}×</> : o.result === 'push' ? 'Push: bet returned' : 'Dealer wins'}
                  </p>
                  <p className="mt-1 text-sm text-muted">{o.playerRank} vs {o.dealerRank}{o.result === 'win' && <> · Wheel: {o.rouletteMultiplier}× bet</>}</p>
                  {o.freeDealAwarded && <p className="mt-2 text-sm font-semibold text-violet">Bonus free deal earned!</p>}
                </div>
              ) : <p className="text-center text-muted">{busy ? 'Dealing…' : 'Place your bet and press Deal.'}</p>}
            </div>
            <Hand title="You" cards={o?.playerHand} shown={shown} base={0} note={finished ? o.playerRank : undefined} />
            <PrizeWheel multipliers={multipliers} rotation={wheelRotation} slot={o?.result === 'win' ? o.rouletteSlot : undefined} spinning={wheelSpinning} />
          </div>
          <div className="card space-y-4 p-4 sm:p-5">
            <div className="grid items-end gap-4 sm:grid-cols-[1fr_auto]">
              <BetPanel game={game} value={bet} onChange={(v) => { setBet(v); setBetErr(''); }} disabled={busy || wheelSpinning} error={betErr} />
              <Busy onClick={deal} loading={busy || wheelSpinning} className="btn-coral !min-h-[56px] w-full px-10 text-lg sm:w-auto">Deal</Busy>
            </div>
            {freeDeals > 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet/40 bg-violet-soft p-3">
              <p className="text-sm font-semibold">{freeDeals} free {freeDeals === 1 ? 'deal' : 'deals'} available</p>
              <Busy onClick={playFreeDeal} loading={busy || wheelSpinning} className="btn-ghost !border-violet/50">Play a free deal</Busy>
            </div>}
          </div>
        </div>
        <div className="space-y-4">
          <HistoryPanel title="Recent games" loading={hist.loading} rows={hist.data} describe={(s) => s.outcome?.playerRank ? `${s.outcome.freeDeal ? 'Free deal · ' : ''}${s.outcome.playerRank} vs ${s.outcome.dealerRank} · ${s.outcome.result}` : 'Game'} />
          <Collapsible title="Rules and payouts" defaultOpen>
            <p className="text-muted">{game.config.rules}</p>
            <ul className="mt-3 space-y-1">
              <li>Every win spins the wheel. Four slots return <strong>1×</strong> your bet; the others return <strong>2×, 3×, 5×</strong> or <strong>10×</strong>, including your stake.</li>
              <li>Push returns <strong>{game.config.pushReturn}×</strong> your bet.</li></ul>
            <p className="mt-3">Winning a paid hand with a straight or better, or at least two aces, earns one free deal. Free deals can win on the same wheel but cannot earn more free deals.</p>
            <p className="mt-3 text-xs text-muted">Cards and the wheel result are selected by the server. The wheel spins automatically after every win.</p>
          </Collapsible>
        </div>
      </div>
    </div>
  );
}
