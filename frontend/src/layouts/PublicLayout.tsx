import { Link, NavLink, Outlet } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-line bg-panel/60">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3">
        <div className="space-y-3"><Logo /><p className="max-w-xs text-sm text-muted">Prototype platform. Every balance is virtual credits with no cash value. No real-money deposits, wagering, or withdrawals are enabled.</p></div>
        <nav aria-label="Policies" className="space-y-2 text-sm">
          <p className="font-semibold">Policies</p>
          <Link className="block text-muted hover:text-fg" to="/terms">Terms of use</Link>
          <Link className="block text-muted hover:text-fg" to="/privacy">Privacy policy</Link>
          <Link className="block text-muted hover:text-fg" to="/responsible-gaming">Responsible gaming</Link>
        </nav>
        <div className="space-y-2 text-sm"><p className="font-semibold">Players must be 18 or older</p>
          <p className="text-muted">Play for entertainment only. If gaming stops being fun, take a break and speak to someone you trust. SPINORA has not been licensed, certified, or approved as a gaming platform.</p></div>
      </div>
    </footer>
  );
}
export default function PublicLayout() {
  const { user } = useAuth();
  const link = ({ isActive }: { isActive: boolean }) => `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'text-fg' : 'text-muted hover:text-fg'}`;
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-ink/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Logo />
          <nav className="hidden items-center gap-1 sm:flex" aria-label="Main"><NavLink to="/" end className={link}>Home</NavLink><NavLink to="/responsible-gaming" className={link}>Responsible gaming</NavLink></nav>
          <div className="flex items-center gap-2">
            {user ? <Link to={user.role === 'admin' ? '/admin' : '/dashboard'} className="btn-primary !min-h-[40px]">Open {user.role === 'admin' ? 'admin' : 'dashboard'}</Link> : (<>
              <Link to="/login" className="btn-ghost !min-h-[40px]">Log in</Link><Link to="/register" className="btn-primary !min-h-[40px]">Create account</Link></>)}
          </div>
        </div>
      </header>
      <main className="flex-1"><Outlet /></main>
      <Footer />
    </div>
  );
}
