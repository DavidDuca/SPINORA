import { useCallback, useEffect, useRef, useState } from 'react';
import { Busy, ErrorNote, Modal } from '../../components/ui';
import { Money } from '../../components/Money';
import { api, toApiError } from '../../services/api';
import { getSocket } from '../../services/socket';
import { useWallet } from '../../context/WalletContext';
import { uid, useSound } from '../../utils/sound';
import { BetPanel, checkBet, Collapsible, GameHeader, HistoryPanel, useGameHistory, useSessionWinnings } from './shared';
import type { GameInfo } from '../../types';

const HEX: Record<string, string> = { red: '#ff5c7a', blue: '#6aa8ff', green: '#3ddc97', yellow: '#ffc247', pink: '#ff8fd1', white: '#f2f0ff' };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const Die = ({ color, size = 56 }: { color: string; size?: number }) => (
  <div role="img" aria-label={`${color} die`} style={{ background: HEX[color] ?? color, width: size, height: size }} className="grid place-items-center rounded-xl border-2 border-white/40 text-xs font-bold text-ink">{cap(color)}</div>
);
interface Round { roundNumber: number; status: string; closesAt: string; serverNow: number; colors: string[] }
interface Recent { roundNumber: number; result: string[] }

export default function ColorGame({ game }: { game: GameInfo }) {
  const { balance, setBalance } = useWallet(); const sound = useSound(true); const hist = useGameHistory(game.id);
  const { winnings, addWinnings } = useSessionWinnings();
  const [round, setRound] = useState<Round | null>(null); const [offset, setOffset] = useState(0); const [left, setLeft] = useState(0);
  const [recent, setRecent] = useState<Recent[]>([]); const [last, setLast] = useState<Recent | null>(null); const [summary, setSummary] = useState('');
  const [color, setColor] = useState(''); const [bet, setBet] = useState('1.00'); const [betErr, setBetErr] = useState(''); const [err, setErr] = useState('');
  const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false); const [mine, setMine] = useState<{ color: string; bet: number }[]>([]);
  const roundNo = useRef(0);
  const countedRounds = useRef(new Set<number>());

  const applyRound = useCallback((r: Round | null) => { if (!r) { setRound(null); return; } setOffset(r.serverNow - Date.now()); setRound(r); roundNo.current = r.roundNumber; }, []);
  useEffect(() => {
    let alive = true;
    api.get('/games/color-game/state').then((r) => { if (!alive) return; applyRound(r.data.data.round); setRecent(r.data.data.recent); }).catch(() => setErr('Could not load the current round.'));
    const s = getSocket();
    const onRound = (r: any) => { if (r.status === 'unavailable') return setRound(null); applyRound(r); setLast(null); setSummary(''); setMine([]); setColor(''); };
    const onState = (st: any) => { applyRound(st.round); setRecent(st.recent); };
    const onResult = (p: { roundNumber: number; result: string[]; recent: Recent[] }) => {
      setRound((r) => (r && r.roundNumber === p.roundNumber ? { ...r, status: 'closed' } : r)); setLast({ roundNumber: p.roundNumber, result: p.result }); setRecent(p.recent); sound.beep(330, 120, 'triangle');
      window.setTimeout(async () => { // settle summary from the server's own records
        try { const h = (await api.get('/games/history?gameId=color-game&limit=30')).data.data as any[]; const rs = h.filter((x) => x.outcome?.roundNumber === p.roundNumber && x.status === 'completed');
          if (rs.length) {
            const stake = rs.reduce((a, x) => a + x.bet, 0), back = rs.reduce((a, x) => a + x.payout, 0);
            setSummary(back > 0 ? `Round ${p.roundNumber}: you bet ${(stake / 100).toFixed(2)} and got back ${(back / 100).toFixed(2)}.` : `Round ${p.roundNumber}: no matches on your bets.`);
            if (!countedRounds.current.has(p.roundNumber)) {
              countedRounds.current.add(p.roundNumber);
              if (back > 0) { addWinnings(back); sound.win(); } else sound.lose();
            }
          }
          hist.reload(); } catch (x) { setErr(toApiError(x).message); } }, 900);
    };
    s.on('color:round', onRound); s.on('color:state', onState); s.on('color:result', onResult);
    return () => { alive = false; s.off('color:round', onRound); s.off('color:state', onState); s.off('color:result', onResult); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const t = setInterval(() => setLeft(round && round.status === 'betting' ? Math.max(0, Math.ceil((new Date(round.closesAt).getTime() - (Date.now() + offset)) / 1000)) : 0), 250);
    return () => clearInterval(t);
  }, [round, offset]);

  const open = !!round && round.status === 'betting' && left > 0;
  const pick = () => { const e = !color ? 'Choose a colour first' : checkBet(game, bet, balance); setBetErr(e); if (!e) setConfirm(true); };
  const place = async () => {
    sound.activate();
    setBusy(true); setErr('');
    try {
      const r = (await api.post(`/games/${game.id}/play`, { bet: Number(bet), color }, { headers: { 'Idempotency-Key': uid() } })).data.data;
      setBalance(r.balance); setMine((m) => [...m, { color, bet: r.session.bet }]); setConfirm(false); sound.beep(500, 80, 'triangle'); hist.reload();
    } catch (x) { setConfirm(false); setErr(toApiError(x).message); } finally { setBusy(false); }
  };
  const colors = round?.colors ?? game.config.colors;
  return (
    <div>
      <GameHeader game={game} sound={sound} sessionWinnings={winnings} />
      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <div className="card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <div><p className="text-sm text-muted">{round ? `Round ${round.roundNumber}` : 'Waiting for the next round'}</p>
                <p className="font-semibold" aria-live="polite">{open ? 'Betting is open' : last ? 'Result' : 'Betting closed'}</p></div>
              <div className={`grid h-20 w-20 place-items-center rounded-full border-4 font-display text-2xl font-bold ${open ? (left <= 5 ? 'border-coral text-coral' : 'border-aqua text-aqua') : 'border-line text-muted'}`} role="timer" aria-label={`${left} seconds left`}>{open ? left : '—'}</div>
            </div>
            <div className="mt-5 flex min-h-[84px] flex-wrap items-center justify-center gap-3 rounded-xl bg-ink p-4" aria-live="polite">
              {last ? last.result.map((c, i) => <Die key={i} color={c} size={64} />) : <p className="text-muted">{open ? 'Pick a colour and place your bet before the timer ends.' : 'The next round opens shortly.'}</p>}
            </div>
            {summary && <p className="mt-3 rounded-xl border border-line bg-panel2 p-3 text-center text-sm">{summary}</p>}
          </div>
          <div className="card space-y-4 p-4 sm:p-5">
            <fieldset disabled={!open || busy}><legend className="label">Choose a colour</legend>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{colors.map((c: string) => (
                <button key={c} type="button" onClick={() => setColor(c)} aria-pressed={color === c} style={{ background: HEX[c] ?? c }}
                  className={`min-h-[56px] rounded-xl border-2 font-semibold text-ink transition disabled:opacity-40 ${color === c ? 'border-white ring-2 ring-white' : 'border-transparent'}`}>{cap(c)}</button>))}</div></fieldset>
            <div className="grid items-end gap-4 sm:grid-cols-[1fr_auto]">
              <BetPanel game={game} value={bet} onChange={(v) => { setBet(v); setBetErr(''); }} disabled={!open || busy} error={betErr} />
              <button onClick={pick} disabled={!open || busy} className="btn-coral !min-h-[56px] w-full px-8 text-lg sm:w-auto">Place bet</button>
            </div>
            {err && <ErrorNote>{err}</ErrorNote>}
            {mine.length > 0 && <div className="rounded-xl bg-panel2 p-3 text-sm"><p className="mb-1 font-semibold">Your bets this round</p>
              <ul className="space-y-1">{mine.map((m, i) => <li key={i} className="flex justify-between"><span>{cap(m.color)}</span><Money minor={m.bet} /></li>)}</ul></div>}
          </div>
          <div className="card p-4"><p className="mb-2 text-sm font-semibold">Recent results</p>
            {!recent.length ? <p className="text-sm text-muted">No rounds played yet.</p> : <ul className="flex flex-wrap gap-2">{recent.map((r) => (
              <li key={r.roundNumber} className="flex items-center gap-1 rounded-lg bg-panel2 px-2 py-1" aria-label={`Round ${r.roundNumber}: ${r.result.join(', ')}`}><span className="mr-1 text-xs text-muted">#{r.roundNumber}</span>
                {r.result.map((c, i) => <span key={i} title={c} style={{ background: HEX[c] ?? c }} className="h-4 w-4 rounded-full border border-white/40" />)}</li>))}</ul>}</div>
        </div>
        <div className="space-y-4">
          <HistoryPanel title="Your bets" loading={hist.loading} rows={hist.data} describe={(s) => s.outcome?.result ? `Round ${s.outcome.roundNumber}: ${cap(s.outcome.color)} · ${s.outcome.result.join(', ')}` : `Round ${s.outcome?.roundNumber}: ${cap(s.outcome?.color ?? '')}`} />
          <Collapsible title="How it works" defaultOpen>
            <ol className="list-decimal space-y-1 pl-5 text-muted"><li>Choose a colour and a bet while the timer runs.</li><li>When it ends, {game.config.diceCount} dice are rolled on the server.</li>
              <li>Each die that matches your colour pays <strong className="text-fg">{game.config.perMatchMultiplier}×</strong> your bet, and your stake is returned if at least one matches.</li><li>No match means the bet is lost.</li></ol>
            <p className="mt-3 text-xs text-muted">Rounds are shared by everyone playing.</p>
          </Collapsible>
        </div>
      </div>
      {confirm && <Modal title="Confirm your bet" onClose={() => !busy && setConfirm(false)}>
        <p>Bet <strong><Money minor={Math.round(Number(bet) * 100)} /></strong> credits on <strong style={{ color: HEX[color] }}>{cap(color)}</strong> in round {round?.roundNumber}?</p>
        <p className="mt-1 text-sm text-muted">Your credits are deducted now. Winnings are added when the round ends.</p>
        <div className="mt-5 flex gap-3"><Busy loading={busy} onClick={place} className="btn-primary flex-1">Confirm bet</Busy><button className="btn-ghost" onClick={() => setConfirm(false)} disabled={busy}>Cancel</button></div></Modal>}
    </div>
  );
}
