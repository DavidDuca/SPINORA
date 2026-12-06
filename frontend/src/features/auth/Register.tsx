import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthShell from './AuthShell';
import { Busy, ErrorNote, TextInput } from '../../components/ui';
import { api, toApiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const init = { fullName: '', username: '', email: '', mobile: '', dateOfBirth: '', password: '', confirmPassword: '' };
export default function Register() {
  const { setUser } = useAuth(); const nav = useNavigate();
  const [f, setF] = useState(init); const [terms, setTerms] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({}); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof init) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(''); setErrs({});
    if (!terms) { setErrs({ acceptTerms: 'You must accept the terms and privacy policy' }); return; }
    setBusy(true);
    try { setUser((await api.post('/auth/register', { ...f, acceptTerms: true })).data.data.user); nav('/dashboard', { replace: true }); }
    catch (x) { const a = toApiError(x); setErrs(a.fields ?? {}); setErr(a.fields ? 'Please fix the highlighted fields.' : a.message); }
    finally { setBusy(false); }
  };
  return (
    <AuthShell title="Create your account" subtitle="You must be 18 or older. New accounts receive free virtual credits.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {err && <ErrorNote>{err}</ErrorNote>}
        <TextInput label="Full name" value={f.fullName} onChange={set('fullName')} error={errs.fullName} autoComplete="name" required />
        <TextInput label="Username" value={f.username} onChange={set('username')} error={errs.username} hint="3-30 letters, numbers or underscores" autoComplete="username" required />
        <TextInput label="Email address" type="email" value={f.email} onChange={set('email')} error={errs.email} autoComplete="email" required />
        <TextInput label="Mobile number" type="tel" inputMode="tel" value={f.mobile} onChange={set('mobile')} error={errs.mobile} placeholder="09XX XXX XXXX" autoComplete="tel" required />
        <TextInput label="Date of birth" type="date" value={f.dateOfBirth} onChange={set('dateOfBirth')} error={errs.dateOfBirth} autoComplete="bday" required />
        <TextInput label="Password" type="password" value={f.password} onChange={set('password')} error={errs.password} hint="At least 8 characters with a letter and a number" autoComplete="new-password" required />
        <TextInput label="Confirm password" type="password" value={f.confirmPassword} onChange={set('confirmPassword')} error={errs.confirmPassword} autoComplete="new-password" required />
        <div>
          <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1 h-5 w-5 accent-violet" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
            <span>I am 18 or older and accept the <Link to="/terms" target="_blank" className="text-aqua hover:underline">terms of use</Link> and <Link to="/privacy" target="_blank" className="text-aqua hover:underline">privacy policy</Link>.</span></label>
          {errs.acceptTerms && <p role="alert" className="mt-1.5 text-sm text-coral">{errs.acceptTerms}</p>}
        </div>
        <Busy type="submit" loading={busy} className="btn-primary w-full">Create account</Busy>
        <p className="text-center text-sm text-muted">Already registered? <Link to="/login" className="text-aqua hover:underline">Log in</Link></p>
      </form>
    </AuthShell>
  );
}
