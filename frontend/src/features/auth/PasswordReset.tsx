import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AuthShell from './AuthShell';
import { Busy, ErrorNote, Notice, TextInput } from '../../components/ui';
import { api, toApiError } from '../../services/api';

export function ForgotPassword() {
  const [email, setEmail] = useState(''); const [sent, setSent] = useState(false); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr('');
    try { await api.post('/auth/forgot-password', { email }); setSent(true); } catch (x) { setErr(toApiError(x).message); } finally { setBusy(false); } };
  return (
    <AuthShell title="Reset your password" subtitle="Enter your account email and we'll send a reset link.">
      {sent ? <div className="space-y-4"><Notice>If that email is registered, a reset link is on its way. It expires in 30 minutes.</Notice><Link to="/login" className="btn-ghost w-full">Back to log in</Link></div> : (
        <form onSubmit={submit} className="space-y-4" noValidate>{err && <ErrorNote>{err}</ErrorNote>}
          <TextInput label="Email address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          <Busy type="submit" loading={busy} className="btn-primary w-full">Send reset link</Busy>
          <p className="text-center text-sm"><Link to="/login" className="text-aqua hover:underline">Back to log in</Link></p></form>)}
    </AuthShell>
  );
}
export function ResetPassword() {
  const [sp] = useSearchParams(); const nav = useNavigate(); const token = sp.get('token') ?? '';
  const [password, setPassword] = useState(''); const [err, setErr] = useState(''); const [fe, setFe] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); setFe({});
    try { await api.post('/auth/reset-password', { token, password }); nav('/login', { replace: true }); }
    catch (x) { const a = toApiError(x); setFe(a.fields ?? {}); setErr(a.fields ? '' : a.message); } finally { setBusy(false); } };
  if (!token) return <AuthShell title="Reset link missing"><Notice tone="warn">This link is incomplete. Request a new reset link.</Notice><Link to="/forgot-password" className="btn-primary mt-4 w-full">Request a new link</Link></AuthShell>;
  return (
    <AuthShell title="Choose a new password">
      <form onSubmit={submit} className="space-y-4" noValidate>{err && <ErrorNote>{err}</ErrorNote>}
        <TextInput label="New password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} error={fe.password} hint="At least 8 characters with a letter and a number" autoComplete="new-password" required />
        <Busy type="submit" loading={busy} className="btn-primary w-full">Save new password</Busy></form>
    </AuthShell>
  );
}
