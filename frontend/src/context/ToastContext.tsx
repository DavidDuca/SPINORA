import { createContext, useCallback, useContext, useState, ReactNode } from 'react';
import { CheckCircle2, AlertCircle, Info } from 'lucide-react';

type Kind = 'success' | 'error' | 'info';
interface Toast { id: number; kind: Kind; text: string }
const ToastCtx = createContext<(text: string, kind?: Kind) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, kind: Kind = 'info') => {
    const id = Date.now() + Math.random();
    setItems((t) => [...t, { id, kind, text }]);
    setTimeout(() => setItems((t) => t.filter((x) => x.id !== id)), 5000);
  }, []);
  const Icon = { success: CheckCircle2, error: AlertCircle, info: Info };
  const tone = { success: 'border-ok/50 text-ok', error: 'border-coral/50 text-coral', info: 'border-violet/50 text-violet' };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="fixed inset-x-3 bottom-20 z-[60] flex flex-col items-center gap-2 sm:bottom-6 sm:right-6 sm:left-auto sm:items-end">
        {items.map((t) => { const I = Icon[t.kind]; return (
          <div key={t.id} role="status" className={`animate-pop flex max-w-sm items-start gap-3 rounded-xl border bg-panel2 px-4 py-3 text-sm shadow-xl ${tone[t.kind]}`}>
            <I size={18} className="mt-0.5 shrink-0" /><span className="text-fg">{t.text}</span>
          </div>); })}
      </div>
    </ToastCtx.Provider>
  );
}
