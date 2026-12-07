import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Gamepad2, LayoutDashboard, LogOut, Music2, Plus, User as UserIcon, Wallet } from 'lucide-react';
import { Logo } from '../components/Logo';
import { Money } from '../components/Money';
import { Footer } from './PublicLayout';
import { useAuth } from '../context/AuthContext';
import { useWallet } from '../context/WalletContext';
import { useBackgroundMusic } from '../utils/backgroundMusic';

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }, { to: '/games', label: 'Games', icon: Gamepad2 },
  { to: '/deposit', label: 'Deposit', icon: Plus }, { to: '/wallet', label: 'Wallet', icon: Wallet }, { to: '/profile', label: 'Profile', icon: UserIcon },
];
export default function PlayerLayout() {
  const { user, logout } = useAuth(); const { balance, unread } = useWallet(); const nav = useNavigate(); const location = useLocation(); const [busy, setBusy] = useState(false);
  const music = useBackgroundMusic(!location.pathname.startsWith('/games/'));
  const [musicSettingsOpen, setMusicSettingsOpen] = useState(false);
  const out = async () => { setBusy(true); await logout(); nav('/'); };
  return (
    <div className="flex min-h-screen flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
      <header className="sticky top-0 z-30 border-b border-line bg-ink/85 backdrop-blur">
        <div className="player-header mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-2 sm:gap-3 sm:px-4">
          <Logo to="/dashboard" size={30} />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV.map(({ to, label }) => <NavLink key={to} to={to} className={({ isActive }) => `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-panel2 text-fg' : 'text-muted hover:text-fg'}`}>{label}</NavLink>)}
          </nav>
          <div className="flex min-w-0 items-center gap-1 sm:gap-2">
            <div className="relative">
              <button onClick={() => setMusicSettingsOpen((open) => !open)} aria-expanded={musicSettingsOpen} aria-label="Background music settings"
                className="btn-ghost !min-h-[40px] !px-3"><Music2 size={18} /></button>
              {musicSettingsOpen && <div className="absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border border-line bg-panel p-4 shadow-xl">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold">Game music</span>
                  <button onClick={music.toggle} aria-pressed={music.enabled} className="btn-ghost !min-h-[36px] !px-3 text-sm">{music.enabled ? 'On' : 'Off'}</button>
                </div>
                <label htmlFor="bgm-volume" className="mt-4 flex justify-between text-sm"><span>Volume</span><span>{Math.round(music.volume * 100)}%</span></label>
                <input id="bgm-volume" aria-label="Background music volume" className="mt-2 w-full accent-violet" type="range" min="0" max="1" step="0.05" value={music.volume}
                  onChange={(event) => music.setVolume(Number(event.target.value))} />
                {music.enabled && !music.playing && <p className="mt-2 text-xs text-muted">If autoplay is blocked, tap the page once to start music.</p>}
              </div>}
            </div>
            <Link to="/wallet" aria-label="Wallet balance" className="flex min-w-0 items-center gap-1 rounded-xl border border-line bg-panel px-2 py-2 sm:gap-2 sm:px-3">
              <Wallet size={16} className="text-amber" /><span className="font-semibold">{balance === null ? '—' : <Money minor={balance} />}</span><span className="hidden text-xs text-muted sm:inline">credits</span></Link>
            <Link to="/notifications" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} className="btn-ghost relative !min-h-[40px] !px-3"><Bell size={18} />
              {unread > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-coral px-1 text-[11px] font-bold text-ink">{unread > 9 ? '9+' : unread}</span>}</Link>
            <button onClick={out} disabled={busy} aria-label={`Log out ${user?.username ?? ''}`} className="btn-ghost !min-h-[40px] !px-3"><LogOut size={18} /></button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8"><Outlet /></main>
      <div className="hidden md:block"><Footer /></div>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <ul className="grid grid-cols-5">{NAV.map(({ to, label, icon: I }) => (
          <li key={to}><NavLink to={to} className={({ isActive }) => `flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] ${isActive ? 'text-aqua' : 'text-muted'}`}><I size={20} />{label}</NavLink></li>))}</ul>
      </nav>
    </div>
  );
}
