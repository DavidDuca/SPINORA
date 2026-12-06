import { FormEvent, useEffect, useState } from 'react';
import { CheckCircle2, ImageOff } from 'lucide-react';
import { Busy, ErrorNote, Notice, PageTitle, Spinner, TextInput, Field } from '../../components/ui';
import { Money } from '../../components/Money';
import { DepositHistory } from '../wallet/Lists';
import { useApi } from '../../hooks/useApi';
import { api, toApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { credits } from '../../utils/format';

const STEPS = ['Enter the amount you intend to deposit.', 'Scan the authorized QRPH code below with a supported payment app.', 'Complete the payment through the authorized payment channel.',
  'Enter the payment reference number.', 'Enter the mobile number linked to the payment.', 'Enter the payment date and time.', 'Upload the receipt screenshot if you have one.', 'Submit the request.', 'Wait for an administrator to verify it.'];
const today = () => new Date().toISOString().slice(0, 10);
const MAX_MB = 3;

function QrImage() {
  const [src, setSrc] = useState<string | null>(null); const [failed, setFailed] = useState(false);
  useEffect(() => { let url = ''; api.get('/deposits/qr', { responseType: 'blob' }).then((r) => { url = URL.createObjectURL(r.data); setSrc(url); }).catch(() => setFailed(true)); return () => { if (url) URL.revokeObjectURL(url); }; }, []);
  if (failed) return <div className="grid aspect-square w-full max-w-[260px] place-items-center rounded-xl border border-dashed border-line p-4 text-center text-sm text-muted"><div><ImageOff className="mx-auto mb-2" />No QRPH code has been set up by the operator yet.</div></div>;
  return src ? <img src={src} alt="Authorized QRPH code" className="aspect-square w-full max-w-[260px] rounded-xl bg-white p-2" /> : <Spinner />;
}

export default function Deposit() {
  const toast = useToast(); const { data: cfg, loading, error } = useApi<any>('/deposits/config');
  const [f, setF] = useState({ amount: '', referenceNumber: '', mobileNumber: '', paymentDate: today(), paymentTime: '' });
  const [file, setFile] = useState<File | null>(null); const [errs, setErrs] = useState<Record<string, string>>({}); const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false); const [done, setDone] = useState<any>(null); const [key, setKey] = useState(0);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  if (loading) return <Spinner />; if (error || !cfg) return <ErrorNote>{error || 'Could not load deposit settings.'}</ErrorNote>;

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const x = e.target.files?.[0]; setErrs((p) => ({ ...p, receipt: '' }));
    if (!x) return setFile(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(x.type)) { setErrs((p) => ({ ...p, receipt: 'Use a JPEG, PNG or WebP image' })); e.target.value = ''; return; }
    if (x.size > MAX_MB * 1024 * 1024) { setErrs((p) => ({ ...p, receipt: `File must be ${MAX_MB} MB or smaller` })); e.target.value = ''; return; }
    setFile(x);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(''); const local: Record<string, string> = {}; const amt = Number(f.amount);
    if (!(amt > 0)) local.amount = 'Enter an amount greater than zero';
    else if (amt * 100 < cfg.min || amt * 100 > cfg.max) local.amount = `Amount must be between ${credits(cfg.min)} and ${credits(cfg.max)}`;
    if (f.referenceNumber.trim().length < 6) local.referenceNumber = 'Enter the payment reference number';
    if (!f.paymentTime) local.paymentTime = 'Enter the payment time';
    setErrs(local); if (Object.keys(local).length) return;
    setBusy(true);
    try {
      const fd = new FormData(); Object.entries(f).forEach(([k, v]) => fd.append(k, v)); if (file) fd.append('receipt', file);
      const r = (await api.post('/deposits', fd)).data.data; setDone(r.deposit); setKey((k) => k + 1); toast('Deposit request submitted', 'success');
      setF({ amount: '', referenceNumber: '', mobileNumber: '', paymentDate: today(), paymentTime: '' }); setFile(null);
    } catch (x) { const a = toApiError(x); setErrs(a.fields ?? {}); setErr(a.fields ? 'Please fix the highlighted fields.' : a.message); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <PageTitle title="Deposit request" />
      <Notice tone="warn"><strong>Sandbox mode.</strong> {cfg.notice} Approved requests add virtual credits only, never real money.</Notice>
      {done && (
        <div role="status" className="card border-ok/50 p-5"><div className="flex items-start gap-3"><CheckCircle2 className="mt-0.5 text-ok" />
          <div><p className="font-bold">Request submitted</p><p className="mt-1 text-sm">Your request ID is <span className="font-mono font-semibold">{done.depositRequestId}</span>. Status: <strong>{done.status}</strong>.</p>
            <p className="mt-1 text-sm text-muted">Verification is required. Nothing has been added to your wallet yet.</p></div></div></div>)}
      {!cfg.enabled ? <ErrorNote>Deposit requests are not available right now.</ErrorNote> : (
        <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
          <div className="card space-y-5 p-5">
            <h2 className="font-bold">How to deposit</h2>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted">{STEPS.map((s) => <li key={s}>{s}</li>)}</ol>
            {cfg.instructions && <p className="whitespace-pre-line rounded-xl bg-panel2 p-3 text-sm">{cfg.instructions}</p>}
            <div className="flex justify-center">{cfg.hasQr ? <QrImage /> : <div className="grid aspect-square w-full max-w-[260px] place-items-center rounded-xl border border-dashed border-line p-4 text-center text-sm text-muted"><div><ImageOff className="mx-auto mb-2" />No QRPH code has been set up by the operator yet.</div></div>}</div>
            <p className="text-center text-sm text-muted">Allowed amount: <Money minor={cfg.min} /> to <Money minor={cfg.max} /> credits</p>
          </div>
          <form onSubmit={submit} className="card space-y-4 p-5" noValidate>
            <h2 className="font-bold">Payment details</h2>{err && <ErrorNote>{err}</ErrorNote>}
            <TextInput label="Amount (credits)" inputMode="decimal" value={f.amount} onChange={set('amount')} error={errs.amount} placeholder="0.00" required />
            <TextInput label="Reference number" value={f.referenceNumber} onChange={set('referenceNumber')} error={errs.referenceNumber} hint="Each reference number can only be submitted once" required />
            <TextInput label="Mobile number used for payment" type="tel" inputMode="tel" value={f.mobileNumber} onChange={set('mobileNumber')} error={errs.mobileNumber} placeholder="09XX XXX XXXX" required />
            <div className="grid grid-cols-2 gap-3"><TextInput label="Payment date" type="date" max={today()} value={f.paymentDate} onChange={set('paymentDate')} error={errs.paymentDate} required />
              <TextInput label="Payment time" type="time" value={f.paymentTime} onChange={set('paymentTime')} error={errs.paymentTime} required /></div>
            <Field label="Receipt screenshot (optional)" error={errs.receipt} hint={`JPEG, PNG or WebP, up to ${MAX_MB} MB`}>{(id, d) => <input id={id} aria-describedby={d} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} className="input file:mr-3 file:rounded-lg file:border-0 file:bg-violet-deep file:px-3 file:py-1.5 file:text-white" />}</Field>
            <Busy type="submit" loading={busy} className="btn-primary w-full">Submit deposit request</Busy>
            <p className="text-center text-xs text-muted">Submitting does not mean the deposit is verified or credited.</p>
          </form>
        </div>)}
      <section aria-labelledby="dh"><h2 id="dh" className="mb-3 text-xl font-bold">Deposit history</h2><DepositHistory reloadKey={key} /></section>
    </div>
  );
}
