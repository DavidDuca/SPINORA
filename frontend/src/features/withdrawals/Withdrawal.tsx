import { FormEvent, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Busy, ErrorNote, Notice, PageTitle, TextInput } from '../../components/ui';
import { Money } from '../../components/Money';
import { api, toApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useWallet } from '../../context/WalletContext';
import { WithdrawalHistory } from '../wallet/Lists';

export default function Withdrawal() {
  const toast = useToast(); const { balance, refreshWallet } = useWallet();
  const [form, setForm] = useState({ amount: '', paymentProvider: '', accountName: '', accountNumber: '' });
  const [errors, setErrors] = useState<Record<string, string>>({}); const [error, setError] = useState('');
  const [busy, setBusy] = useState(false); const [reloadKey, setReloadKey] = useState(0); const [message, setMessage] = useState('');
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [key]: e.target.value }));
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErrors({}); setError(''); setMessage('');
    const amount = Number(form.amount); const local: Record<string, string> = {};
    if (balance === null) { setError('Your wallet balance is still loading. Please try again.'); return; }
    if (!Number.isFinite(amount) || amount <= 0) local.amount = 'Enter an amount greater than zero';
    else if (amount * 100 > balance) local.amount = 'The amount cannot exceed your available balance';
    if (Object.keys(local).length) { setErrors(local); return; }
    setBusy(true);
    try {
      const r = (await api.post('/withdrawals', form)).data.data;
      setMessage(r.message); setReloadKey((n) => n + 1); await refreshWallet();
      setForm({ amount: '', paymentProvider: '', accountName: '', accountNumber: '' });
      toast('Withdrawal request submitted', 'success');
    } catch (e) {
      const a = toApiError(e); setErrors(a.fields ?? {}); setError(a.fields ? 'Please fix the highlighted fields.' : a.message);
    } finally { setBusy(false); }
  };
  return (
    <div className="space-y-6">
      <PageTitle title="Request a withdrawal"><Link to="/wallet" className="btn-ghost">Back to wallet</Link></PageTitle>
      <Notice tone="warn">Prototype request only: submitting reserves the requested amount while an administrator reviews it. Approval does not transfer funds; payout must be handled separately by the operator. Account details are visible to administrators for review.</Notice>
      {message && <div role="status" className="card border-ok/50 p-4"><div className="flex items-start gap-3"><CheckCircle2 className="mt-0.5 shrink-0 text-ok" /><p className="text-sm">{message}</p></div></div>}
      <div className="card p-4 sm:p-6">
        <p className="text-sm text-muted">Available balance</p>
        <p className="mt-1 font-display text-3xl font-bold">{balance === null ? '—' : <Money minor={balance} />}</p>
      </div>
      <form onSubmit={submit} className="card space-y-4 p-4 sm:p-6" noValidate>
        <h2 className="text-lg font-bold">Payout account details</h2>
        {error && <ErrorNote>{error}</ErrorNote>}
        <TextInput label="Amount (credits)" inputMode="decimal" value={form.amount} onChange={set('amount')} error={errors.amount} placeholder="0.00" required />
        <TextInput label="Bank or e-wallet" value={form.paymentProvider} onChange={set('paymentProvider')} error={errors.paymentProvider} placeholder="e.g. Bank or e-wallet name" maxLength={80} required />
        <TextInput label="Account holder name" value={form.accountName} onChange={set('accountName')} error={errors.accountName} autoComplete="name" maxLength={100} required />
        <TextInput label="Account number" value={form.accountNumber} onChange={set('accountNumber')} error={errors.accountNumber} autoComplete="off" maxLength={40} required />
        <p className="text-sm text-muted">The requested amount will be reserved from your available balance until the request is approved, rejected, or cancelled.</p>
        <Busy type="submit" loading={busy} disabled={balance === null} className="btn-primary w-full">Submit withdrawal request</Busy>
      </form>
      <section aria-labelledby="withdrawal-history-title">
        <h2 id="withdrawal-history-title" className="mb-3 text-xl font-bold">Withdrawal history</h2>
        <WithdrawalHistory reloadKey={reloadKey} />
      </section>
    </div>
  );
}
