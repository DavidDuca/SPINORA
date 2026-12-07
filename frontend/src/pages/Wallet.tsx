import { Link } from 'react-router-dom';
import { ArrowDownToLine, Plus } from 'lucide-react';
import { PageTitle, Notice } from '../components/ui';
import { Money } from '../components/Money';
import { TransactionList, WithdrawalHistory } from '../features/wallet/Lists';
import { useWallet } from '../context/WalletContext';

export default function Wallet() {
  const { balance } = useWallet();
  return (
    <div className="space-y-6"><PageTitle title="Wallet">
      <div className="flex flex-wrap gap-2">
        <Link to="/deposit" className="btn-primary"><Plus size={18} />Request a deposit</Link>
        <Link to="/withdraw" className="btn-ghost"><ArrowDownToLine size={18} />Withdraw</Link>
      </div></PageTitle>
      <div className="card p-6"><p className="text-sm text-muted">Available balance</p><p className="font-display text-4xl font-bold">{balance === null ? '—' : <Money minor={balance} />}</p>
        <p className="mt-1 text-sm text-muted">Your account balance.</p></div>
      <Notice>Every change to your balance is listed below with the balance before and after. Entries are permanent.</Notice>
      <section aria-labelledby="withdrawals-title">
        <h2 id="withdrawals-title" className="mb-3 text-xl font-bold">Withdrawal requests</h2>
        <WithdrawalHistory />
      </section>
      <TransactionList />
    </div>
  );
}
