import { FormEvent, useState } from 'react';
import { Badge, Busy, ErrorNote, PageTitle, TextInput } from '../components/ui';
import { api, toApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DepositHistory, GameHistoryList, TransactionList } from '../features/wallet/Lists';
import { fmtDate } from '../utils/format';

const TABS = [['details', 'Details'], ['password', 'Password'], ['transactions', 'Transactions'], ['deposits', 'Deposits'], ['games', 'Game history']] as const;
type Tab = (typeof TABS)[number][0];

function Details() {
  const { user, refresh } = useAuth(); const toast = useToast();
  const [fullName, setFullName] = useState(user!.fullName); const [mobile, setMobile] = useState(user!.mobile);
  const [errs, setErrs] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErrs({});
    try { await api.patch('/users/profile', { fullName, mobile }); await refresh(); toast('Profile updated', 'success'); } catch (x) { const a = toApiError(x); setErrs(a.fields ?? { _: a.message }); } finally { setBusy(false); } };
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="card space-y-3 p-5 text-sm"><h2 className="font-bold">Account</h2>
        {[['Username', user!.username], ['Email', user!.email], ['Date of birth', new Date(user!.dateOfBirth).toLocaleDateString('en-PH', { dateStyle: 'long' })], ['Member since', fmtDate(user!.createdAt)]].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4"><span className="text-muted">{k}</span><span>{v}</span></div>))}
        <div className="flex justify-between gap-4"><span className="text-muted">Verification</span><Badge value={user!.verificationStatus} /></div>
        <p className="text-xs text-muted">Username, email and date of birth can only be changed by contacting the operator.</p></div>
      <form onSubmit={save} className="card space-y-4 p-5" noValidate><h2 className="font-bold">Edit details</h2>{errs._ && <ErrorNote>{errs._}</ErrorNote>}
        <TextInput label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} error={errs.fullName} />
        <TextInput label="Mobile number" type="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} error={errs.mobile} />
        <Busy type="submit" loading={busy} className="btn-primary">Save changes</Busy></form>
    </div>
  );
}
function Password() {
  const toast = useToast(); const [cur, setCur] = useState(''); const [nw, setNw] = useState(''); const [errs, setErrs] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErrs({});
    try { await api.post('/users/change-password', { currentPassword: cur, newPassword: nw }); setCur(''); setNw(''); toast('Password changed', 'success'); }
    catch (x) { const a = toApiError(x); setErrs(a.fields ?? { currentPassword: a.message }); } finally { setBusy(false); } };
  return (
    <form onSubmit={save} className="card mx-auto max-w-md space-y-4 p-5" noValidate><h2 className="font-bold">Change password</h2>
      <TextInput label="Current password" type="password" value={cur} onChange={(e) => setCur(e.target.value)} error={errs.currentPassword} autoComplete="current-password" />
      <TextInput label="New password" type="password" value={nw} onChange={(e) => setNw(e.target.value)} error={errs.newPassword} hint="At least 8 characters with a letter and a number" autoComplete="new-password" />
      <Busy type="submit" loading={busy} className="btn-primary">Change password</Busy></form>
  );
}
export default function Profile() {
  const [tab, setTab] = useState<Tab>('details');
  return (
    <div className="space-y-5"><PageTitle title="Your profile" />
      <div role="tablist" aria-label="Profile sections" className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-panel p-1">
        {TABS.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-[44px] shrink-0 rounded-lg px-4 text-sm font-semibold ${tab === k ? 'bg-violet-deep text-white' : 'text-muted hover:text-fg'}`}>{label}</button>)}</div>
      <div role="tabpanel">{tab === 'details' && <Details />}{tab === 'password' && <Password />}{tab === 'transactions' && <TransactionList />}{tab === 'deposits' && <DepositHistory />}{tab === 'games' && <GameHistoryList />}</div>
    </div>
  );
}
