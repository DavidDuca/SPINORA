import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { api } from '../services/api';
import { connectSocket, disconnectSocket } from '../services/socket';
import type { User } from '../types';

interface Ctx { user: User | null; loading: boolean; setUser: (u: User | null) => void; logout: () => Promise<void>; refresh: () => Promise<void> }
const AuthCtx = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try { setUser((await api.get('/auth/me')).data.data.user); } catch { setUser(null); }
  }, []);
  useEffect(() => { refresh().finally(() => setLoading(false)); }, [refresh]);
  useEffect(() => { if (user) connectSocket(); else disconnectSocket(); }, [user?.id]);
  useEffect(() => { const h = () => setUser(null); window.addEventListener('spinora:logout', h); return () => window.removeEventListener('spinora:logout', h); }, []);
  const logout = useCallback(async () => { try { await api.post('/auth/logout'); } catch { /* session already invalid */ } setUser(null); }, []);
  const value = useMemo(() => ({ user, loading, setUser, logout, refresh }), [user, loading, logout, refresh]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
