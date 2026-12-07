import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Spinner } from './components/ui';
import PublicLayout from './layouts/PublicLayout';
import PlayerLayout from './layouts/PlayerLayout';
import { GuestOnly, RequireAdmin, RequirePlayer } from './components/RouteGuards';
import Home from './pages/Home';
import Policy from './pages/Policy';
import NotFound from './pages/NotFound';
import Dashboard from './pages/Dashboard';
import { GamePage, Lobby } from './pages/Games';
import Wallet from './pages/Wallet';
import Profile from './pages/Profile';
import Notifications from './pages/Notifications';
import Deposit from './features/deposits/Deposit';
import Withdrawal from './features/withdrawals/Withdrawal';
const AdminLayout = lazy(() => import('./features/admin/AdminLayout'));
const Overview = lazy(() => import('./features/admin/Overview'));
const AdminPlayers = lazy(() => import('./features/admin/Players'));
const AdminDeposits = lazy(() => import('./features/admin/Deposits'));
const AdminWithdrawals = lazy(() => import('./features/admin/Withdrawals'));
const AdminWallet = lazy(() => import('./features/admin/Wallet'));
const AdminGames = lazy(() => import('./features/admin/Games'));
const Reports = lazy(() => import('./features/admin/Reports'));
const Audit = lazy(() => import('./features/admin/Audit'));
const AdminSettings = lazy(() => import('./features/admin/Settings'));
import Login from './features/auth/Login';
import Register from './features/auth/Register';
import { ForgotPassword, ResetPassword } from './features/auth/PasswordReset';

export default function App() {
  return (
    <Suspense fallback={<Spinner />}>
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route path="terms" element={<Policy doc="terms" />} />
        <Route path="privacy" element={<Policy doc="privacy" />} />
        <Route path="responsible-gaming" element={<Policy doc="responsible-gaming" />} />
      </Route>
      <Route element={<GuestOnly />}>
        <Route path="login" element={<Login />} /><Route path="register" element={<Register />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
      </Route>
      <Route path="reset-password" element={<ResetPassword />} />
      <Route element={<RequirePlayer />}>
        <Route element={<PlayerLayout />}>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="games" element={<Lobby />} /><Route path="games/:gameId" element={<GamePage />} />
          <Route path="wallet" element={<Wallet />} /><Route path="deposit" element={<Deposit />} /><Route path="withdraw" element={<Withdrawal />} />
          <Route path="profile" element={<Profile />} /><Route path="notifications" element={<Notifications />} />
        </Route>
      </Route>
      <Route element={<RequireAdmin />}>
        <Route path="admin" element={<AdminLayout />}>
          <Route index element={<Overview />} /><Route path="players" element={<AdminPlayers />} /><Route path="deposits" element={<AdminDeposits />} /><Route path="withdrawals" element={<AdminWithdrawals />} />
          <Route path="wallet" element={<AdminWallet />} /><Route path="games" element={<AdminGames />} /><Route path="reports" element={<Reports />} />
          <Route path="audit" element={<Audit />} /><Route path="settings" element={<AdminSettings />} /><Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
  );
}
