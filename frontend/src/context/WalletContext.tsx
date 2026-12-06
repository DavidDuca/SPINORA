import { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import { useAuth } from './AuthContext';

interface Ctx { holdUpdates: (ms: number) => void; balance: number | null; unread: number; refreshWallet: () => Promise<void>; setBalance: (n: number) => void; refreshUnread: () => Promise<void> }
const WalletCtx = createContext<Ctx>(null as unknown as Ctx);
export const useWallet = () => useContext(WalletCtx);

export function WalletProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [balance, setBalance] = useState<number | null>(null);
  const [unread, setUnread] = useState(0);
  const holdUntil = useRef(0);
  const refreshWallet = useCallback(async () => { try { setBalance((await api.get('/wallet')).data.data.balance); } catch { /* shown as unavailable */ } }, []);
  const refreshUnread = useCallback(async () => { try { setUnread((await api.get('/notifications?limit=1')).data.meta.unread ?? 0); } catch { /* ignore */ } }, []);
  useEffect(() => {
    if (!user) { setBalance(null); setUnread(0); return; }
    refreshWallet(); refreshUnread();
    const s = getSocket();
    // While a game animation is running the screen holds live balance pushes so the result isn't spoiled.
    const onWallet = (p: { balance: number }) => { if (Date.now() >= holdUntil.current) setBalance(p.balance); };
    const onNote = () => { setUnread((n) => n + 1); };
    s.on('wallet:update', onWallet); s.on('notification', onNote);
    return () => { s.off('wallet:update', onWallet); s.off('notification', onNote); };
  }, [user?.id, refreshWallet, refreshUnread]);
  const holdUpdates = useCallback((ms: number) => { holdUntil.current = Date.now() + ms; setTimeout(() => void refreshWallet(), ms + 80); }, [refreshWallet]);
  return <WalletCtx.Provider value={{ holdUpdates, balance, unread, refreshWallet, setBalance, refreshUnread }}>{children}</WalletCtx.Provider>;
}
