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
  const timer = useRef<number>();
  useEffect(() => () => clearInterval(timer.current), []);

  const deal = async () => {
    const e = checkBet(game, bet, balance); setBetErr(e); setErr(''); if (e) return;
    setBusy(true); setRound(null); setShown(0); holdUpdates(3600);
    try {
      const r = (await api.post(`/games/${game.id}/play`, { bet: Number(bet) }, { headers: { 'Idempotency-Key': uid() } })).data.data;
      setRound(r.session); sound.beep(260, 60, 'square');
      const done = () => { setBalance(r.balance); setBusy(false); hist.reload(); r.session.payout > r.session.bet ? sound.win() : sound.beep(160, 160, 'sawtooth'); };
      if (prefersReducedMotion()) { setShown(6); done(); return; }
      let n = 0; timer.current = window.setInterval(() => { n++; setShown(n); sound.beep(400 + n * 40, 50, 'triangle'); if (n >= 6) { clearInterval(timer.current); setTimeout(done, 650); } }, 380);
    } catch (x) { setBusy(false); setErr(toApiError(x).message); holdUpdates(0); }
  };
  const o = round?.outcome; const finished = round && shown >= 6 && !busy;
  const net = round ? round.payout - round.bet : 0;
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
                  <p className="font-display text-xl font-bold">{o.result === 'win' ? <>You win <Money minor={net} /></> : o.result === 'push' ? 'Push: bet returned' : 'Dealer wins'}</p>
                  <p className="mt-1 text-sm text-muted">{o.playerRank} vs {o.dealerRank}{o.aceBonus > 0 && <> · Ace bonus <Money minor={o.aceBonus} /></>}</p></div>
              ) : <p className="text-center text-muted">{busy ? 'Dealing…' : 'Place your bet and press Deal.'}</p>}
            </div>
            <Hand title="You" cards={o?.playerHand} shown={shown} base={0} note={finished ? o.playerRank : undefined} />
          </div>
          <div className="card grid items-end gap-4 p-4 sm:grid-cols-[1fr_auto] sm:p-5">
            <BetPanel game={game} value={bet} onChange={(v) => { setBet(v); setBetErr(''); }} disabled={busy} error={betErr} />
            <Busy onClick={deal} loading={busy} className="btn-coral !min-h-[56px] w-full px-10 text-lg sm:w-auto">Deal</Busy>
          </div>
        </div>
        <div className="space-y-4">
          <HistoryPanel title="Recent games" loading={hist.loading} rows={hist.data} describe={(s) => s.outcome?.playerRank ? `${s.outcome.playerRank} vs ${s.outcome.dealerRank} · ${s.outcome.result}` : 'Game'} />
          <Collapsible title="Rules and payouts" defaultOpen>
            <p className="text-muted">{game.config.rules}</p>
            <ul className="mt-3 space-y-1">
              <li>Win returns <strong>{game.config.winReturn}×</strong> your bet.</li><li>Push returns <strong>{game.config.pushReturn}×</strong> your bet.</li>
              <li>Ace bonus: a winning hand with {game.config.aceBonusMinAces}+ aces adds <strong>{game.config.aceBonus}×</strong> your bet.</li></ul>
            <p className="mt-3 text-xs text-muted">Original prototype rules. Cards are dealt on the server. Payouts are not independently tested or certified.</p>
          </Collapsible>
        </div>
      </div>
    </div>
  );
}
