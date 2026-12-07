import { useEffect, useRef, useState } from 'react';
import { Busy, ErrorNote, Modal } from '../../components/ui';
import { Money } from '../../components/Money';
import { api, toApiError } from '../../services/api';
import { useWallet } from '../../context/WalletContext';
import { prefersReducedMotion, uid, useSound } from '../../utils/sound';
import { BetPanel, checkBet, Collapsible, GameHeader, HistoryPanel, useGameHistory } from './shared';
import type { GameInfo } from '../../types';

interface C { rank: string; suit: string }
type MultiplierChoice = 'keep' | 'double' | 'ten';
const SUIT: Record<string, [string, boolean]> = { spades: ['♠', false], hearts: ['♥', true], diamonds: ['♦', true], clubs: ['♣', false] };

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
  const [freeDeals, setFreeDeals] = useState(0); const [awaitingChoice, setAwaitingChoice] = useState(false);
  const [choiceModal, setChoiceModal] = useState(false); const [choosing, setChoosing] = useState(false); const [choiceErr, setChoiceErr] = useState('');
  const timer = useRef<number>(); const finishTimer = useRef<number>();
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
      if (state.pending) {
        setRound(state.pending); setShown(6); setAwaitingChoice(true); setChoiceModal(true);
      }
    }).catch((x) => { if (active) setErr(toApiError(x).message); });
    return () => {
      active = false;
      if (timer.current !== undefined) window.clearInterval(timer.current);
      if (finishTimer.current !== undefined) window.clearTimeout(finishTimer.current);
    };
  }, [setBalance]);

  const reveal = (session: any, newBalance: number) => {
    setRound(session); setShown(0); setBusy(true);
    const pending = session.status === 'pending_gamble';
    setAwaitingChoice(pending); setChoiceModal(pending); setChoiceErr('');
    holdUpdates(3600); sound.beep(260, 60, 'square', 0.075);
    const done = () => {
      setBalance(newBalance); setBusy(false); hist.reload();
      if (!pending) {
        if (session.payout > 0) sound.win(0.08);
        else sound.beep(160, 160, 'sawtooth', 0.075);
      }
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
    setBusy(true); setAwaitingChoice(false); setRound(null); setShown(0);
    try {
      const r = (await api.post(`/games/${game.id}/play`, { bet: Number(bet) }, { headers: { 'Idempotency-Key': uid() } })).data.data;
      reveal(r.session, r.balance);
    } catch (x) { setBusy(false); setErr(toApiError(x).message); holdUpdates(0); }
  };

  const playFreeDeal = async () => {
    setBusy(true); setAwaitingChoice(false); setRound(null); setShown(0); setErr('');
    try {
      const r = (await api.post('/games/super-ace/free-play', {}, { headers: { 'Idempotency-Key': uid() } })).data.data;
      reveal(r.session, r.balance);
    } catch (x) { setBusy(false); setErr(toApiError(x).message); holdUpdates(0); void refreshState(); }
  };

  const settleChoice = async (choice: MultiplierChoice) => {
    if (!round?.id) return;
    setChoosing(true); setChoiceErr('');
    try {
      const r = (await api.post(`/games/super-ace/${round.id}/multiplier`, { choice }, { headers: { 'Idempotency-Key': uid() } })).data.data;
      setRound(r.session); setBalance(r.balance); setAwaitingChoice(false); setChoiceModal(false); hist.reload(); void refreshState();
      if (r.session.payout > r.session.bet) sound.win(0.08);
      else sound.beep(180, 160, 'sawtooth', 0.075);
    } catch (x) { setChoiceErr(toApiError(x).message); }
    finally { setChoosing(false); }
  };

  const o = round?.outcome; const finished = round && shown >= 6 && !busy;
  const baseProfit = o?.basePayout ? o.basePayout - round.bet : 0;
  const displayedProfit = round?.outcome?.freeDeal ? round.payout : round?.payout - round?.bet;
  const canShowChoice = awaitingChoice && finished;
  return (
    <div>
      <GameHeader game={game} sound={sound} />
      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <div className="card space-y-6 bg-gradient-to-b from-violet-soft/60 to-panel/90 p-5 sm:p-8">
            <Hand title="Dealer" cards={o?.dealerHand} shown={shown} base={3} note={finished ? o.dealerRank : undefined} />
            <div className="min-h-[72px]" aria-live="polite">
              {err ? <ErrorNote>{err}</ErrorNote> : finished ? (
                <div className={`mx-auto max-w-md rounded-xl border p-3 text-center ${o.result === 'win' ? 'border-ok/50 bg-ok-soft' : o.result === 'push' ? 'border-amber/50 bg-amber-soft' : 'border-line bg-panel2'}`}>
                  <p className="font-display text-xl font-bold">
                    {awaitingChoice ? <>Win secured: <Money minor={baseProfit} /> profit</> :
                      o.multiplierChoice && o.multiplierChoice !== 'keep' && !o.multiplierWon ? 'Multiplier missed; your bet is returned' :
                        o.freeDeal ? (o.result === 'win' ? <>Free deal win: <Money minor={displayedProfit} /></> : o.result === 'push' ? 'Free deal push' : 'No payout from this free deal') :
                          o.result === 'win' ? <>You win <Money minor={displayedProfit} /></> : o.result === 'push' ? 'Push: bet returned' : 'Dealer wins'}
                  </p>
                  <p className="mt-1 text-sm text-muted">{o.playerRank} vs {o.dealerRank}{o.aceBonus > 0 && <> · Ace bonus <Money minor={o.aceBonus} /></>}
                    {o.multiplierChoice && o.multiplierChoice !== 'keep' && o.multiplierWon && <> · {o.multiplier}× profit hit</>}</p>
                  {o.freeDealAwarded && <p className="mt-2 text-sm font-semibold text-violet">Bonus free deal earned!</p>}
                </div>
              ) : <p className="text-center text-muted">{busy ? 'Dealing…' : 'Place your bet and press Deal.'}</p>}
            </div>
            <Hand title="You" cards={o?.playerHand} shown={shown} base={0} note={finished ? o.playerRank : undefined} />
            {canShowChoice && !choiceModal && <button className="btn-violet mx-auto block" onClick={() => setChoiceModal(true)}>Choose your payout</button>}
          </div>
          <div className="card space-y-4 p-4 sm:p-5">
            <div className="grid items-end gap-4 sm:grid-cols-[1fr_auto]">
              <BetPanel game={game} value={bet} onChange={(v) => { setBet(v); setBetErr(''); }} disabled={busy || awaitingChoice || choosing} error={betErr} />
              <Busy onClick={deal} loading={busy} disabled={awaitingChoice || choosing} className="btn-coral !min-h-[56px] w-full px-10 text-lg sm:w-auto">Deal</Busy>
            </div>
            {freeDeals > 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet/40 bg-violet-soft p-3">
              <p className="text-sm font-semibold">{freeDeals} free {freeDeals === 1 ? 'deal' : 'deals'} available</p>
              <Busy onClick={playFreeDeal} loading={busy} disabled={awaitingChoice || choosing} className="btn-ghost !border-violet/50">Play a free deal</Busy>
            </div>}
          </div>
        </div>
        <div className="space-y-4">
          <HistoryPanel title="Recent games" loading={hist.loading} rows={hist.data} describe={(s) => s.outcome?.playerRank ? `${s.outcome.freeDeal ? 'Free deal · ' : ''}${s.outcome.playerRank} vs ${s.outcome.dealerRank} · ${s.outcome.result}` : 'Game'} />
          <Collapsible title="Rules and payouts" defaultOpen>
            <p className="text-muted">{game.config.rules}</p>
            <ul className="mt-3 space-y-1">
              <li>Win returns <strong>{game.config.winReturn}×</strong> your bet.</li><li>Push returns <strong>{game.config.pushReturn}×</strong> your bet.</li>
              <li>Ace bonus: a winning hand with {game.config.aceBonusMinAces}+ aces adds <strong>{game.config.aceBonus}×</strong> your bet.</li></ul>
            <p className="mt-3">Winning a paid hand with a straight or better, or at least two aces, earns one free deal. Free deals cannot earn more free deals or multiplier choices.</p>
            <p className="mt-3 text-xs text-muted">Cards are dealt on the server. Multiplier choices risk only the profit; the original bet is returned even if a multiplier misses.</p>
          </Collapsible>
        </div>
      </div>
      {canShowChoice && choiceModal && <Modal title="Choose your Super Ace payout" onClose={() => setChoiceModal(false)}>
        <div className="space-y-4">
          <p className="text-sm text-muted">Your base win is <strong className="text-fg"><Money minor={baseProfit} /></strong> profit, plus your original bet. Keep it, or risk only the profit for a higher multiplier.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <button disabled={choosing} onClick={() => void settleChoice('keep')} className="btn-ghost min-h-20 justify-center border-ok/40 text-center">
              <span><strong className="block">Keep the win</strong><span className="text-sm text-muted">Collect <Money minor={baseProfit} /> profit</span></span>
            </button>
            <button disabled={choosing} onClick={() => void settleChoice('double')} className="btn-ghost min-h-20 justify-center border-violet/50 text-center">
              <span><strong className="block">Try 2×</strong><span className="text-sm text-muted">50% chance · profit only</span></span>
            </button>
            <button disabled={choosing} onClick={() => void settleChoice('ten')} className="btn-ghost min-h-20 justify-center border-amber/50 text-center">
              <span><strong className="block">Try 10×</strong><span className="text-sm text-muted">10% chance · profit only</span></span>
            </button>
          </div>
          {choiceErr && <ErrorNote>{choiceErr}</ErrorNote>}
          {choosing && <p role="status" className="text-center text-sm text-muted">Settling your payout…</p>}
          <p className="text-xs text-muted">A missed multiplier returns your original bet. Multiplier odds do not affect the card-game win rate.</p>
        </div>
      </Modal>}
    </div>
  );
}
