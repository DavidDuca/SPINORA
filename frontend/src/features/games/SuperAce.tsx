import { useEffect, useRef, useState } from 'react';
import { Crown, Play, Sparkles, X } from 'lucide-react';
import { Busy, ErrorNote } from '../../components/ui';
import { Money } from '../../components/Money';
import { api, toApiError } from '../../services/api';
import { useWallet } from '../../context/WalletContext';
import { prefersReducedMotion, uid, useSound } from '../../utils/sound';
import { BetPanel, checkBet, Collapsible, GameHeader, HistoryPanel, useGameHistory, useSessionWinnings } from './shared';
import type { GameInfo } from '../../types';

interface C { rank: string; suit: string }
const SUIT: Record<string, [string, boolean]> = { spades: ['♠', false], hearts: ['♥', true], diamonds: ['♦', true], clubs: ['♣', false] };
const WHEEL_COLORS = ['#176b59', '#423078', '#16706d', '#693d24', '#23643e', '#3c3a78', '#9c4c22', '#9c3046'];
const CONFETTI_COLORS = ['#35e0d0', '#ffc247', '#ff5c7a', '#8b5cf6', '#f2f0ff'];

function wheelTarget(rotation: number, slot: number) {
  const desired = (360 - (slot + 0.5) * 45 + 360) % 360;
  const current = ((rotation % 360) + 360) % 360;
  return rotation + 5 * 360 + (desired - current + 360) % 360;
}

function PrizeWheel({ multipliers, rotation, slot, spinning }: { multipliers: number[]; rotation: number; slot?: number; spinning: boolean }) {
  const cx = 120, cy = 120, radius = 112;
  const point = (angle: number) => ({ x: cx + Math.cos((angle * Math.PI) / 180) * radius, y: cy + Math.sin((angle * Math.PI) / 180) * radius });
  return (
    <div className="mx-auto w-full max-w-[15rem] text-center">
      <div className="relative mx-auto aspect-square w-full">
        <div className={`ace-wheel-shell absolute inset-1 rounded-full ${spinning ? 'is-spinning' : ''}`} />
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

type AceRound = {
  id?: string;
  bet: number;
  payout: number;
  outcome: {
    result: 'win' | 'lose' | 'push';
    playerHand: C[];
    dealerHand: C[];
    playerRank: string;
    dealerRank: string;
    rouletteSlot?: number;
    rouletteMultiplier?: number;
    freeDeal?: boolean;
    freeDealAwarded?: boolean;
  };
};

type WinPhase = 'intro' | 'wheel' | 'prize' | null;

function RoundResultOverlay({ round, open, phase, rotation, multipliers, onClose }: {
  round: AceRound | null;
  open: boolean;
  phase: WinPhase;
  rotation: number;
  multipliers: number[];
  onClose: () => void;
}) {
  if (!open || !round) return null;
  const { outcome } = round;
  const won = outcome.result === 'win';
  const lost = outcome.result === 'lose';
  const spinning = phase === 'wheel';
  const settled = phase === 'prize';
  const hasWheelResult = Number.isInteger(outcome.rouletteSlot) && Number.isInteger(outcome.rouletteMultiplier);
  const canClose = !won || settled;

  return (
    <div className="ace-result-backdrop fixed inset-0 z-[60] grid place-items-center overflow-y-auto p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="ace-result-title"
        className={`ace-result-card relative w-full max-w-sm overflow-hidden rounded-2xl border p-5 text-center shadow-2xl sm:p-6 ${won ? 'border-amber/60 bg-panel' : lost ? 'border-coral/50 bg-panel' : 'border-violet/50 bg-panel'}`}>
        {canClose && <button onClick={onClose} aria-label="Close result" className="absolute right-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-full border border-line bg-ink/70 text-muted transition hover:text-fg">
          <X size={18} />
        </button>}
        {won && (phase === 'intro' || settled) && <div key={phase} className="ace-confetti pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {Array.from({ length: 18 }, (_, i) => <span key={i} style={{ left: `${(i * 37) % 100}%`, background: CONFETTI_COLORS[i % CONFETTI_COLORS.length], animationDelay: `${(i % 6) * 70}ms` }} />)}
        </div>}
        <div className={`relative mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full ${won ? 'bg-amber/15 text-amber' : lost ? 'bg-coral/15 text-coral' : 'bg-violet/15 text-violet'}`}>
          {won ? <Sparkles size={25} /> : <Crown size={24} />}
        </div>
        <p className={`relative text-xs font-extrabold uppercase tracking-[0.22em] ${won ? 'text-amber' : lost ? 'text-coral' : 'text-violet'}`}>
          {won ? (outcome.freeDeal ? 'Free deal win' : 'You won') : lost ? 'Dealer wins' : 'Push'}
        </p>
        <h2 id="ace-result-title" className="relative mt-1 font-display text-2xl font-extrabold">
          {won ? phase === 'intro' ? 'You won!' : spinning ? 'Your prize is spinning' : 'Prize unlocked!' : lost ? 'Better luck next deal' : 'Bet returned'}
        </h2>
        <p className="relative mt-1 text-sm text-muted">{outcome.playerRank} vs {outcome.dealerRank}</p>
        {won && phase === 'intro' ? (
          <div className="ace-prize-reveal relative mt-5 rounded-xl border border-amber/40 bg-amber/10 px-4 py-5">
            <p className="text-lg font-bold text-amber">Congratulations!</p>
            <p className="mt-1 text-sm text-muted">Your winning hand is in. Get ready to spin for your multiplier!</p>
          </div>
        ) : won && (phase === 'wheel' || settled) && hasWheelResult ? (
          <>
            <div className="relative mt-3">
              <PrizeWheel multipliers={multipliers} rotation={rotation} slot={settled ? outcome.rouletteSlot : undefined} spinning={spinning} />
            </div>
            {spinning ? <p className="relative mt-2 animate-pulse text-sm font-semibold text-amber">The wheel is slowing down…</p> : (
              <div className="ace-prize-reveal relative mt-3 rounded-xl border border-amber/40 bg-amber/10 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber">Prize · {outcome.rouletteMultiplier}× bet</p>
                <p className="mt-1 font-display text-3xl font-extrabold text-fg"><Money minor={round.payout} /></p>
                {outcome.freeDealAwarded && <p className="mt-1 text-sm font-semibold text-violet">You earned a bonus free deal!</p>}
              </div>
            )}
          </>
        ) : won ? (
          <div className="relative mt-5 rounded-xl border border-amber/40 bg-amber/10 px-4 py-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber">Prize payout</p>
            <p className="mt-1 font-display text-3xl font-extrabold"><Money minor={round.payout} /></p>
            <p className="mt-1 text-xs text-muted">{phase === 'intro' ? 'Your winning hand is in. Your prize is being prepared.' : 'The wheel result could not be displayed.'}</p>
          </div>
        ) : (
          <div className="relative mt-5 rounded-xl border border-line bg-ink/60 px-4 py-4">
            <p className={`font-display text-xl font-bold ${lost ? 'text-coral' : 'text-amber'}`}>{lost ? 'The dealer takes this hand' : <>Push payout <Money minor={round.payout} /></>}</p>
            {outcome.freeDealAwarded && <p className="mt-2 text-sm font-semibold text-violet">You earned a bonus free deal!</p>}
          </div>
        )}
        {(!won || settled) && <button autoFocus onClick={onClose} className="btn-primary relative mt-5 w-full !min-h-[48px]">
          {won ? 'Continue' : 'Deal again'}
        </button>}
      </section>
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
  const { balance, setBalance, holdUpdates } = useWallet(); const sound = useSound(true); const hist = useGameHistory(game.id);
  const { winnings, addWinnings } = useSessionWinnings();
  const [bet, setBet] = useState('1.00'); const [err, setErr] = useState(''); const [betErr, setBetErr] = useState('');
  const [round, setRound] = useState<AceRound | null>(null); const [shown, setShown] = useState(0); const [busy, setBusy] = useState(false);
  const [freeDeals, setFreeDeals] = useState(0); const [wheelRotation, setWheelRotation] = useState(0); const [wheelSpinning, setWheelSpinning] = useState(false);
  const [resultOpen, setResultOpen] = useState(false); const [winPhase, setWinPhase] = useState<WinPhase>(null);
  const timer = useRef<number>(); const finishTimer = useRef<number>(); const introTimer = useRef<number>(); const wheelFrame = useRef<number>(); const wheelTimer = useRef<number>();
  const winSound = useRef(sound.win); winSound.current = sound.win;
  const wheelSpinningRef = useRef(wheelSpinning); wheelSpinningRef.current = wheelSpinning;
  const multipliers = game.config.wheelMultipliers as number[];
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
      if (introTimer.current !== undefined) window.clearTimeout(introTimer.current);
      if (wheelFrame.current !== undefined) window.cancelAnimationFrame(wheelFrame.current);
      if (wheelTimer.current !== undefined) window.clearTimeout(wheelTimer.current);
    };
  }, [setBalance]);

  useEffect(() => {
    if (!resultOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !wheelSpinningRef.current && winPhase !== 'intro' && winPhase !== 'wheel') setResultOpen(false);
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [resultOpen, winPhase]);

  useEffect(() => {
    if (!round || shown < 6 || round.outcome?.result !== 'win' || winPhase !== null) return;
    setResultOpen(true);
    setWinPhase('intro');
    winSound.current(0.32);
  }, [round?.id, shown, winPhase]);

  useEffect(() => {
    if (winPhase !== 'intro') return;
    introTimer.current = window.setTimeout(() => {
      const slot = round?.outcome.rouletteSlot;
      if (!Number.isInteger(slot) || (slot as number) < 0 || (slot as number) >= multipliers.length) {
        setWinPhase('prize');
        if (round) addWinnings(round.payout);
        winSound.current(0.32);
        return;
      }
      setWinPhase('wheel');
    }, prefersReducedMotion() ? 900 : 2200);
    return () => {
      if (introTimer.current !== undefined) window.clearTimeout(introTimer.current);
    };
  }, [winPhase, round?.id, multipliers.length, addWinnings]);

  useEffect(() => {
    if (winPhase !== 'wheel' || !round) return;
    const slot = round.outcome.rouletteSlot;
    if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 0 || slot >= multipliers.length) {
      setWinPhase('prize');
      addWinnings(round.payout);
      winSound.current(0.32);
      return;
    }
    if (prefersReducedMotion()) {
      setWheelRotation((rotation) => wheelTarget(rotation, slot));
      setWheelSpinning(false);
      setWinPhase('prize');
      addWinnings(round.payout);
      winSound.current(0.32);
      return;
    }
    setWheelSpinning(true);
    wheelFrame.current = window.requestAnimationFrame(() => setWheelRotation((rotation) => wheelTarget(rotation, slot)));
    wheelTimer.current = window.setTimeout(() => {
      setWheelSpinning(false);
      setWinPhase('prize');
      addWinnings(round.payout);
      winSound.current(0.32);
    }, 4600);
    return () => {
      if (wheelFrame.current !== undefined) window.cancelAnimationFrame(wheelFrame.current);
      if (wheelTimer.current !== undefined) window.clearTimeout(wheelTimer.current);
    };
  }, [winPhase, round?.id, multipliers.length, addWinnings]);

  useEffect(() => {
    if (!wheelSpinning || !sound.on) return;
    return sound.wheelSpin(4600);
  }, [wheelSpinning, sound.on, sound.wheelSpin]);

  useEffect(() => {
    if (!wheelSpinning) return;
    let tick = 0;
    let timerId: number;
    const playTick = () => {
      sound.beep(360 + Math.min(tick * 38, 600), 34, 'triangle', 0.26);
      tick += 1;
      timerId = window.setTimeout(playTick, Math.min(82 + tick * 8, 220));
    };
    playTick();
    return () => window.clearTimeout(timerId);
  }, [wheelSpinning, sound.beep]);

  const reveal = (session: AceRound, newBalance: number) => {
    setRound(session); setShown(0); setBusy(true);
    holdUpdates(3600); sound.beep(260, 60, 'square', 0.28);
    const done = () => {
      setBalance(newBalance); setBusy(false); hist.reload();
      if (session.outcome.result !== 'win') {
        setResultOpen(true);
        if (session.outcome.result === 'lose') sound.lose();
        else sound.beep(440, 240, 'triangle', 0.28);
      }
      void refreshState();
    };
    if (prefersReducedMotion()) { setShown(6); done(); return; }
    let n = 0;
    timer.current = window.setInterval(() => {
      n++; setShown(n); sound.beep(400 + n * 40, 50, 'triangle', 0.24);
      if (n >= 6) {
        if (timer.current !== undefined) window.clearInterval(timer.current);
        finishTimer.current = window.setTimeout(done, 650);
      }
    }, 380);
  };

  const deal = async () => {
    const e = checkBet(game, bet, balance); setBetErr(e); setErr(''); if (e) return;
    sound.activate();
    setBusy(true); setResultOpen(false); setWinPhase(null); setWheelSpinning(false); setRound(null); setShown(0); setWheelRotation(0);
    try {
      const r = (await api.post(`/games/${game.id}/play`, { bet: Number(bet) }, { headers: { 'Idempotency-Key': uid() } })).data.data;
      reveal(r.session, r.balance);
    } catch (x) { setBusy(false); setErr(toApiError(x).message); holdUpdates(0); }
  };

  const playFreeDeal = async () => {
    sound.activate();
    setBusy(true); setResultOpen(false); setWinPhase(null); setWheelSpinning(false); setRound(null); setShown(0); setWheelRotation(0); setErr('');
    try {
      const r = (await api.post('/games/super-ace/free-play', {}, { headers: { 'Idempotency-Key': uid() } })).data.data;
      reveal(r.session, r.balance);
    } catch (x) { setBusy(false); setErr(toApiError(x).message); holdUpdates(0); void refreshState(); }
  };

  const o = round?.outcome; const cardsRevealed = round && shown >= 6;
  const controlsLocked = busy || winPhase === 'intro' || winPhase === 'wheel' || wheelSpinning;
  return (
    <div>
      <GameHeader game={game} sound={sound} sessionWinnings={winnings} />
      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <div className="card space-y-5 bg-gradient-to-b from-violet-soft/60 to-panel/90 p-4 sm:space-y-6 sm:p-8">
            <Hand title="Dealer" cards={o?.dealerHand} shown={shown} base={3} note={cardsRevealed ? o?.dealerRank : undefined} />
            <div className="min-h-8 text-center" aria-live="polite">
              {err ? <ErrorNote>{err}</ErrorNote> : busy ? <p className="text-sm font-semibold text-violet">Dealing your cards…</p> : null}
            </div>
            <Hand title="You" cards={o?.playerHand} shown={shown} base={0} note={cardsRevealed ? o?.playerRank : undefined} />
          </div>
          <div className="card space-y-4 p-4 sm:p-5">
            <div className="grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
              <BetPanel game={game} value={bet} onChange={(v) => { setBet(v); setBetErr(''); }} disabled={controlsLocked} error={betErr} />
              <Busy onClick={deal} loading={busy || wheelSpinning} disabled={controlsLocked} className="btn-coral !min-h-[68px] w-full gap-3 px-10 text-xl font-extrabold shadow-lg shadow-coral/20 transition duration-200 hover:-translate-y-0.5 hover:shadow-xl active:translate-y-0 sm:w-auto">
                {!busy && !wheelSpinning && <Play size={22} fill="currentColor" />}Deal
              </Busy>
            </div>
            {freeDeals > 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet/40 bg-violet-soft p-3">
              <p className="text-sm font-semibold">{freeDeals} free {freeDeals === 1 ? 'deal' : 'deals'} available</p>
              <Busy onClick={playFreeDeal} loading={busy || wheelSpinning} disabled={controlsLocked} className="btn-ghost !border-violet/50">Play a free deal</Busy>
            </div>}
          </div>
        </div>
        <div className="space-y-4">
          <HistoryPanel title="Recent games" loading={hist.loading} rows={hist.data} describe={(s) => s.outcome?.playerRank ? `${s.outcome.freeDeal ? 'Free deal · ' : ''}${s.outcome.playerRank} vs ${s.outcome.dealerRank} · ${s.outcome.result}` : 'Game'} />
          <Collapsible title="Rules and payouts" defaultOpen>
            <p className="text-muted">{game.config.rules}</p>
            <ul className="mt-3 space-y-1">
              <li>Every win spins the wheel. Three slots return <strong>1×</strong> your bet, two return <strong>2×</strong>, and the others return <strong>3×, 5×</strong> or <strong>10×</strong>, including your stake.</li>
              <li>Push returns <strong>{game.config.pushReturn}×</strong> your bet.</li></ul>
            <p className="mt-3">Winning a paid hand with a straight or better, or at least two aces, earns one free deal. Free deals can win on the same wheel but cannot earn more free deals.</p>
            <p className="mt-3 text-xs text-muted">Cards and the wheel result are selected by the server. The wheel spins automatically after every win.</p>
          </Collapsible>
        </div>
      </div>
      <RoundResultOverlay round={round} open={resultOpen} phase={winPhase} rotation={wheelRotation} multipliers={multipliers} onClose={() => setResultOpen(false)} />
    </div>
  );
}
