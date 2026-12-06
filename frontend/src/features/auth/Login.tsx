import { FormEvent, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AuthShell from './AuthShell';
import { Busy, ErrorNote, TextInput } from '../../components/ui';
import { api, toApiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

export default function Login() {
  const { setUser } = useAuth(); const nav = useNavigate(); const loc = useLocation() as any;
  const [identifier, setIdentifier] = useState(''); const [password, setPassword] = useState(''); const [remember, setRemember] = useState(false);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const u = (await api.post('/auth/login', { identifier, password, remember })).data.data.user;
      setUser(u); nav(u.role === 'admin' ? '/admin' : loc.state?.from ?? '/dashboard', { replace: true });
    } catch (x) { setErr(toApiError(x).message); } finally { setBusy(false); }
  };
  return (
    <AuthShell title="Log in" subtitle="Welcome back.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {err && <ErrorNote>{err}</ErrorNote>}
        <TextInput label="Email or username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" required autoFocus />
        <TextInput label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        <div className="flex items-center justify-between text-sm">
          <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-violet" checked={remember} onChange={(e) => setRemember(e.target.checked)} />Keep me logged in</label>
          <Link to="/forgot-password" className="text-aqua hover:underline">Forgot password?</Link>
        </div>
        <Busy type="submit" loading={busy} className="btn-primary w-full">Log in</Busy>
        <p className="text-center text-sm text-muted">New here? <Link to="/register" className="text-aqua hover:underline">Create an account</Link></p>
      </form>
    </AuthShell>
  );
}
