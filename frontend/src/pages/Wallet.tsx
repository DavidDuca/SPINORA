import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { PageTitle, Notice } from '../components/ui';
import { Money } from '../components/Money';
import { TransactionList } from '../features/wallet/Lists';
import { useWallet } from '../context/WalletContext';

export default function Wallet() {
  const { balance } = useWallet();
  return (
    <div className="space-y-6"><PageTitle title="Wallet">
      <Link to="/deposit" className="btn-primary"><Plus size={18} />Request a deposit</Link></PageTitle>
      <div className="card p-6"><p className="text-sm text-muted">Available balance</p><p className="font-display text-4xl font-bold">{balance === null ? '—' : <Money minor={balance} />}</p>
        <p className="mt-1 text-sm text-muted">Virtual credits. Not withdrawable and no cash value.</p></div>
      <Notice>Every change to your balance is listed below with the balance before and after. Entries are permanent.</Notice>
      <TransactionList />
    </div>
  );
}
