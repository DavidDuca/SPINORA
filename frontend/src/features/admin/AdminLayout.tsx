import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ArrowDownToLine, BarChart3, Gamepad2, LayoutDashboard, LogOut, Menu, ScrollText, Settings, Users, Wallet, X, Landmark } from 'lucide-react';
import { Logo } from '../../components/Logo';
import { useAuth } from '../../context/AuthContext';

const NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true }, { to: '/admin/players', label: 'Players', icon: Users }, { to: '/admin/deposits', label: 'Deposits', icon: Landmark }, { to: '/admin/withdrawals', label: 'Withdrawals', icon: ArrowDownToLine },
  { to: '/admin/wallet', label: 'Wallet', icon: Wallet }, { to: '/admin/games', label: 'Games', icon: Gamepad2 }, { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
  { to: '/admin/audit', label: 'Audit logs', icon: ScrollText }, { to: '/admin/settings', label: 'Settings', icon: Settings },
];
export default function AdminLayout() {
  const { user, logout } = useAuth(); const nav = useNavigate(); const [open, setOpen] = useState(false);
  const link = ({ isActive }: { isActive: boolean }) => `flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium ${isActive ? 'bg-violet-deep text-white' : 'text-muted hover:bg-panel2 hover:text-fg'}`;
  const menu = (
    <nav aria-label="Admin" className="flex flex-col gap-1 p-3">{NAV.map(({ to, label, icon: I, end }) => <NavLink key={to} to={to} end={end} className={link} onClick={() => setOpen(false)}><I size={18} />{label}</NavLink>)}</nav>
  );
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-panel/80 lg:flex">
        <div className="flex h-16 items-center gap-2 px-4"><Logo to="/admin" size={28} /><span className="rounded-md bg-coral-soft px-1.5 py-0.5 text-[10px] font-bold uppercase text-coral">Admin</span></div>
        <div className="flex-1 overflow-y-auto">{menu}</div>
        <div className="border-t border-line p-3"><p className="truncate px-3 pb-2 text-xs text-muted">{user?.email}</p>
          <button onClick={async () => { await logout(); nav('/login'); }} className="btn-ghost w-full !min-h-[44px]"><LogOut size={16} />Log out</button></div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-ink/90 px-2 backdrop-blur sm:px-4 lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Open menu" className="btn-ghost !min-h-[44px] !px-3"><Menu size={20} /></button><Logo to="/admin" size={26} />
          <button onClick={async () => { await logout(); nav('/login'); }} aria-label="Log out" className="btn-ghost !min-h-[44px] !px-3"><LogOut size={18} /></button>
        </header>
        {open && <div className="fixed inset-0 z-40 lg:hidden"><div className="absolute inset-0 bg-black/70" onClick={() => setOpen(false)} />
          <div className="animate-pop absolute inset-y-0 left-0 w-64 overflow-y-auto border-r border-line bg-panel"><div className="flex items-center justify-between p-3"><span className="font-bold">Admin</span>
            <button onClick={() => setOpen(false)} aria-label="Close menu" className="btn-ghost !min-h-[40px] !px-3"><X size={18} /></button></div>{menu}</div></div>}
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-8"><Outlet /></main>
      </div>
    </div>
  );
}
