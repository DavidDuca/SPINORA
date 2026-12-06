import { useState } from 'react';
import { Badge, Busy, DataTable, Empty, ErrorNote, Notice, PageTitle, Pagination, Spinner } from '../../components/ui';
import { Money } from '../../components/Money';
import { useApi } from '../../hooks/useApi';
import { api, toApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { fmtDate } from '../../utils/format';
import { GAME_NAMES } from '../../utils/labels';
import { SYMBOL_NAMES } from '../games/SlotSymbols';
import { FilterBar, qs, Pill } from './kit';

const num = (v: string) => (v.trim() === '' ? NaN : Number(v));
function Num({ id, label, value, onChange, step = 1 }: { id: string; label: string; value: string; onChange: (v: string) => void; step?: number }) {
  return <div><label className="label" htmlFor={id}>{label}</label><input id={id} type="number" step={step} className="input" value={value} onChange={(e) => onChange(e.target.value)} /></div>;
}
function GameCard({ g, onSaved }: { g: any; onSaved: () => void }) {
  const toast = useToast(); const c = g.config;
  const [enabled, setEnabled] = useState<boolean>(g.enabled); const [min, setMin] = useState(String(g.minBet / 100)); const [max, setMax] = useState(String(g.maxBet / 100));
  const [f, setF] = useState<Record<string, string>>(() => Object.fromEntries(['roundSeconds', 'resultSeconds', 'perMatchMultiplier', 'winReturnBp', 'pushReturnBp', 'aceBonusBp', 'aceBonusMinAces'].filter((k) => c[k] !== undefined).map((k) => [k, String(c[k])])));
  const [stake, setStake] = useState<boolean>(c.returnStake ?? true); const [colors, setColors] = useState<string>((c.colors ?? []).join(', '));
  const [pay, setPay] = useState<Record<string, Record<string, string>>>(() => Object.fromEntries(Object.entries<any>(c.paytable ?? {}).map(([s, p]) => [s, { 3: String(p[3]), 4: String(p[4]), 5: String(p[5]) }])));
  const [scat, setScat] = useState<Record<string, string>>(() => (c.scatterPay ? { 3: String(c.scatterPay[3]), 4: String(c.scatterPay[4]), 5: String(c.scatterPay[5]) } : ({} as Record<string, string>)));
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const set = (k: string) => (v: string) => setF({ ...f, [k]: v });
  const save = async () => {
    setErr(''); setBusy(true);
    const config: any = {};
    for (const k of Object.keys(f)) if (num(f[k]) !== c[k]) config[k] = num(f[k]);
    if (g.id === 'color-game') { if (stake !== c.returnStake) config.returnStake = stake; const list = colors.split(',').map((s) => s.trim()).filter(Boolean); if (list.join() !== c.colors.join()) config.colors = list; }
    if (g.id === 'scatter-slots') {
      const p = Object.fromEntries(Object.entries(pay).map(([s, v]) => [s, { 3: num(v[3]), 4: num(v[4]), 5: num(v[5]) }])); if (JSON.stringify(p) !== JSON.stringify(c.paytable)) config.paytable = p;
      const sp = { 3: num(scat[3]), 4: num(scat[4]), 5: num(scat[5]) }; if (JSON.stringify(sp) !== JSON.stringify(c.scatterPay)) config.scatterPay = sp;
    }
    const body: any = {}; if (enabled !== g.enabled) body.enabled = enabled; if (num(min) * 100 !== g.minBet) body.minBet = num(min); if (num(max) * 100 !== g.maxBet) body.maxBet = num(max); if (Object.keys(config).length) body.config = config;
    if (!Object.keys(body).length) { setBusy(false); return toast('No changes to save', 'info'); }
    try { await api.patch(`/admin/games/${g.id}`, body); toast(`${g.name} updated`, 'success'); onSaved(); } catch (e) { const a = toApiError(e); setErr(a.fields ? Object.entries(a.fields).map(([k, v]) => `${k}: ${v}`).join('; ') : a.message); } finally { setBusy(false); }
  };
  return (
    <section className="card p-5" aria-label={g.name}>
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">{g.name}</h2>
        <p className="text-sm text-muted">{g.sessions} sessions · wagered <Money minor={g.wagered} /> · paid out <Money minor={g.paidOut} />{g.wagered > 0 && <> · realized {((g.paidOut / g.wagered) * 100).toFixed(1)}%</>}</p></div>
        <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" role="switch" className="h-5 w-5 accent-violet" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /><span className="text-sm font-semibold">{enabled ? 'Available' : 'Disabled'}</span></label></div>
      {g.liveRound && <p className="mt-2 text-sm text-muted">Live round #{g.liveRound.roundNumber} <Badge value={g.liveRound.status === 'betting' ? 'open' : g.liveRound.status} />. Running rounds keep the rules they started with.</p>}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Num id={`${g.id}-min`} label="Minimum bet (credits)" value={min} onChange={setMin} step={0.01} /><Num id={`${g.id}-max`} label="Maximum bet (credits)" value={max} onChange={setMax} step={0.01} />
        {g.id === 'color-game' && <><Num id="rs" label="Betting window (seconds)" value={f.roundSeconds} onChange={set('roundSeconds')} /><Num id="rr" label="Result display (seconds)" value={f.resultSeconds} onChange={set('resultSeconds')} />
          <Num id="pm" label="Pay per matching die (× bet)" value={f.perMatchMultiplier} onChange={set('perMatchMultiplier')} step={0.1} />
          <div className="sm:col-span-2"><label className="label" htmlFor="cc">Colours (comma separated)</label><input id="cc" className="input" value={colors} onChange={(e) => setColors(e.target.value)} /></div>
          <label className="flex min-h-[44px] items-center gap-2 self-end"><input type="checkbox" className="h-5 w-5 accent-violet" checked={stake} onChange={(e) => setStake(e.target.checked)} />Return stake on a match</label></>}
        {g.id === 'super-ace' && <><Num id="wr" label="Win return (basis points)" value={f.winReturnBp} onChange={set('winReturnBp')} step={100} /><Num id="pr" label="Push return (basis points)" value={f.pushReturnBp} onChange={set('pushReturnBp')} step={100} />
          <Num id="ab" label="Ace bonus (basis points)" value={f.aceBonusBp} onChange={set('aceBonusBp')} step={100} /><Num id="am" label="Aces needed for bonus" value={f.aceBonusMinAces} onChange={set('aceBonusMinAces')} /></>}
      </div>
      {g.id === 'scatter-slots' && (
        <div className="mt-4 overflow-x-auto"><p className="mb-2 text-sm text-muted">Paytable: multiples of the line bet for 3, 4 and 5 matching symbols. Reel strips ({c.reels.length} reels × {c.reels[0].length} stops) are fixed in the game module.</p>
          <table className="w-full min-w-[420px] text-sm"><thead><tr className="text-left text-muted"><th className="py-1 font-medium">Symbol</th><th>3</th><th>4</th><th>5</th></tr></thead><tbody>
            {Object.keys(pay).map((s) => <tr key={s} className="border-t border-line"><td className="py-1">{SYMBOL_NAMES[s]}</td>{['3', '4', '5'].map((n) => <td key={n} className="pr-2"><input aria-label={`${SYMBOL_NAMES[s]} ${n} of a kind`} type="number" step="0.5" className="input !min-h-[40px]" value={pay[s][n]} onChange={(e) => setPay({ ...pay, [s]: { ...pay[s], [n]: e.target.value } })} /></td>)}</tr>)}
            <tr className="border-t border-line"><td className="py-1">Scatter (× total bet)</td>{['3', '4', '5'].map((n) => <td key={n} className="pr-2"><input aria-label={`Scatter ${n}`} type="number" step="0.5" className="input !min-h-[40px]" value={scat[n]} onChange={(e) => setScat({ ...scat, [n]: e.target.value })} /></td>)}</tr></tbody></table></div>)}
      {err && <div className="mt-4"><ErrorNote>{err}</ErrorNote></div>}
      <div className="mt-4"><Busy loading={busy} className="btn-primary" onClick={save}>Save {g.name} settings</Busy></div>
    </section>
  );
}
export default function AdminGames() {
  const { data, loading, error, reload } = useApi<any[]>('/admin/games'); const [page, setPage] = useState(1); const [gameId, setGameId] = useState('');
  const s = useApi<any[]>(`/admin/games/sessions?${qs({ page, limit: 15, gameId })}`);
  return (
    <div className="space-y-6"><PageTitle title="Game management" />
      <Notice>Settings apply to new plays and new rounds only. A game result, once drawn, cannot be changed by anyone, and no setting here targets an individual player. Any change to payout tables must be tested and certified before real-money use.</Notice>
      {loading ? <Spinner /> : error ? <ErrorNote>{error}</ErrorNote> : data!.map((g) => <GameCard key={`${g.id}-${JSON.stringify(g.config).length}-${g.enabled}-${g.minBet}-${g.maxBet}`} g={g} onSaved={reload} />)}
      <section aria-label="Game sessions"><h2 className="mb-3 text-xl font-bold">Game sessions</h2>
        <FilterBar><div><label className="label" htmlFor="sg">Game</label><select id="sg" className="input" value={gameId} onChange={(e) => { setGameId(e.target.value); setPage(1); }}><option value="">All games</option>{Object.entries(GAME_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div></FilterBar>
        <div className="card overflow-hidden">{s.loading && !s.data ? <Spinner /> : !s.data?.length ? <Empty title="No sessions yet" /> : (<>
          <DataTable rows={s.data} rowKey={(x) => x._id} cols={[{ key: 'd', header: 'Date', render: (x) => fmtDate(x.createdAt) }, { key: 'g', header: 'Game', render: (x) => GAME_NAMES[x.gameId] }, { key: 'p', header: 'Player', render: (x) => `@${x.userId?.username}` },
            { key: 'b', header: 'Bet', render: (x) => <Money minor={x.bet} /> }, { key: 'o', header: 'Returned', render: (x) => <Money minor={x.payout} /> }, { key: 'n', header: 'Status', render: (x) => <Badge value={x.status} /> },
            { key: 'id', header: 'Session', render: (x) => <Pill>{x._id.slice(-8)}</Pill> }]} />
          <Pagination page={page} total={s.meta?.total ?? 0} limit={15} onPage={setPage} /></>)}</div></section>
    </div>
  );
}
