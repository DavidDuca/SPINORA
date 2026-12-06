import { FormEvent, useState } from 'react';
import { Busy, ErrorNote, Notice, PageTitle, Spinner, TextInput } from '../../components/ui';
import { useApi } from '../../hooks/useApi';
import { api, toApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { fmtDate } from '../../utils/format';
import { PrivateImage } from './kit';

function Qrph({ s, onSaved }: { s: any; onSaved: () => void }) {
  const toast = useToast(); const [enabled, setEnabled] = useState<boolean>(s.deposit.enabled); const [min, setMin] = useState(String(s.deposit.min / 100)); const [max, setMax] = useState(String(s.deposit.max / 100));
  const [ins, setIns] = useState<string>(s.deposit.instructions); const [file, setFile] = useState<File | null>(null); const [errs, setErrs] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false); const [v, setV] = useState(0);
  const save = async (e: FormEvent) => { e.preventDefault(); setErrs({}); setBusy(true);
    try { const fd = new FormData(); fd.append('depositEnabled', String(enabled)); fd.append('depositMin', min); fd.append('depositMax', max); fd.append('depositInstructions', ins); if (file) fd.append('qr', file);
      await api.patch('/admin/settings', fd); toast('QRPH settings saved', 'success'); setFile(null); setV((x) => x + 1); onSaved(); } catch (x) { const a = toApiError(x); setErrs(a.fields ?? { _: a.message }); } finally { setBusy(false); } };
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0] ?? null; if (f && (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 3 * 1024 * 1024)) { setErrs({ qr: 'Use a JPEG, PNG or WebP image up to 3 MB' }); e.target.value = ''; setFile(null); return; } setErrs({}); setFile(f); };
  return (
    <form onSubmit={save} className="card space-y-4 p-5" noValidate><h2 className="text-lg font-bold">QRPH deposit settings</h2>
      <Notice tone="warn">Upload only the QR image supplied by the licensed operator's authorized payment arrangement. Never use a personal or unapproved account. Changes are recorded in the audit log.</Notice>
      {errs._ && <ErrorNote>{errs._}</ErrorNote>}
      <label className="flex min-h-[44px] items-center gap-3"><input type="checkbox" role="switch" className="h-5 w-5 accent-violet" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /><span className="font-semibold">Accept deposit requests</span></label>
      <div className="grid gap-3 sm:grid-cols-2"><TextInput label="Minimum amount (credits)" inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} error={errs.depositMin} /><TextInput label="Maximum amount (credits)" inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} error={errs.depositMax} /></div>
      <div><label className="label" htmlFor="di">Deposit instructions shown to players</label><textarea id="di" className="input min-h-[100px] py-2" maxLength={4000} value={ins} onChange={(e) => setIns(e.target.value)} /></div>
      <div><label className="label" htmlFor="qr">Authorized QRPH image</label>{s.deposit.hasQr && <PrivateImage key={v} path="/deposits/qr" alt="Current QRPH image" className="mb-3 h-44 w-44" />}
        <input id="qr" type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} className="input file:mr-3 file:rounded-lg file:border-0 file:bg-violet-deep file:px-3 file:py-1.5 file:text-white" />{errs.qr && <p role="alert" className="mt-1.5 text-sm text-coral">{errs.qr}</p>}</div>
      <Busy type="submit" loading={busy} className="btn-primary">Save QRPH settings</Busy></form>
  );
}
function StartingCredits({ s, onSaved }: { s: any; onSaved: () => void }) {
  const toast = useToast(); const [v, setV] = useState(String(s.initialCredits / 100)); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => { e.preventDefault(); setErr(''); setBusy(true);
    try { await api.patch('/admin/settings', { initialCredits: Number(v) }); toast('Starting credits updated for new players', 'success'); onSaved(); } catch (x) { const a = toApiError(x); setErr(a.fields ? Object.values(a.fields).join(' ') : a.message); } finally { setBusy(false); } };
  return (
    <form onSubmit={save} className="card space-y-3 p-5" noValidate><h2 className="text-lg font-bold">Starting virtual credits</h2>
      <p className="text-sm text-muted">Given once to each new account. Virtual credits have no cash value. Existing players are not affected.</p>
      {err && <ErrorNote>{err}</ErrorNote>}
      <TextInput label="Credits for new players" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} />
      <Busy type="submit" loading={busy} className="btn-primary">Save</Busy></form>
  );
}
function Announcements() {
  const toast = useToast(); const { data, reload } = useApi<any[]>('/admin/announcements'); const [title, setTitle] = useState(''); const [message, setMessage] = useState(''); const [errs, setErrs] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false); const [sure, setSure] = useState(false);
  const send = async (e: FormEvent) => { e.preventDefault(); if (!sure) return setSure(true); setBusy(true); setErrs({});
    try { const r = (await api.post('/admin/announcements', { title, message })).data.data; toast(`Sent to ${r.recipients} players`, 'success'); setTitle(''); setMessage(''); setSure(false); reload(); } catch (x) { const a = toApiError(x); setErrs(a.fields ?? { _: a.message }); setSure(false); } finally { setBusy(false); } };
  return (
    <section className="card space-y-4 p-5"><h2 className="text-lg font-bold">Platform announcements</h2>
      <form onSubmit={send} className="space-y-3" noValidate>{errs._ && <ErrorNote>{errs._}</ErrorNote>}
        <TextInput label="Title" value={title} onChange={(e) => { setTitle(e.target.value); setSure(false); }} error={errs.title} maxLength={120} />
        <div><label className="label" htmlFor="am">Message</label><textarea id="am" className="input min-h-[80px] py-2" maxLength={1000} value={message} onChange={(e) => { setMessage(e.target.value); setSure(false); }} />{errs.message && <p role="alert" className="mt-1.5 text-sm text-coral">{errs.message}</p>}</div>
        {sure && <p role="alertdialog" className="rounded-xl border border-amber/50 bg-amber-soft p-3 text-sm">This sends an in-app notification to every active player. Send it?</p>}
        <Busy type="submit" loading={busy} className="btn-primary">{sure ? 'Confirm and send' : 'Send to all players'}</Busy></form>
      {!!data?.length && <ul className="divide-y divide-line border-t border-line">{data.slice(0, 5).map((a) => <li key={a._id} className="py-2 text-sm"><p className="font-semibold">{a.title}</p><p className="text-muted">{a.message}</p><p className="text-xs text-muted">{fmtDate(a.createdAt)}</p></li>)}</ul>}</section>
  );
}
export default function AdminSettings() {
  const { data, loading, error, reload } = useApi<any>('/admin/settings');
  return (
    <div className="space-y-6"><PageTitle title="Settings" />
      {loading ? <Spinner /> : error ? <ErrorNote>{error}</ErrorNote> : <Qrph s={data} onSaved={reload} />}
      {data && <StartingCredits s={data} onSaved={reload} />}
      <Announcements />
      <section className="card p-5 text-sm text-muted"><h2 className="mb-2 text-lg font-bold text-fg">Operating mode</h2><p>Real-money deposits, wagering, withdrawals and payouts are disabled in this build. Approving a deposit adds virtual credits only. Going live needs the licensed operator's authorizations, an approved payment-provider integration with independent payment confirmation, and independent certification of the game mathematics and random number generation.</p></section>
    </div>
  );
}
