import { useState } from 'react';
import { Check } from 'lucide-react';
import { Empty, ErrorNote, Pagination, PageTitle, Spinner } from '../components/ui';
import { useApi } from '../hooks/useApi';
import { api } from '../services/api';
import { useWallet } from '../context/WalletContext';
import { fmtDate } from '../utils/format';
import type { Notice } from '../types';

export default function Notifications() {
  const [page, setPage] = useState(1); const { refreshUnread } = useWallet();
  const { data, meta, loading, error, reload } = useApi<Notice[]>(`/notifications?page=${page}&limit=20`);
  const mark = async (id: string) => { await api.patch(`/notifications/${id}/read`); await reload(); refreshUnread(); };
  return (
    <div><PageTitle title="Notifications" />
      <div className="card overflow-hidden">
        {loading ? <Spinner /> : error ? <div className="p-4"><ErrorNote>{error}</ErrorNote></div> : !data?.length ? <Empty title="No notifications">Deposit updates and account changes will appear here.</Empty> : (
          <><ul className="divide-y divide-line">{data.map((n) => (
            <li key={n._id} className={`flex items-start justify-between gap-3 px-5 py-4 ${n.read ? 'opacity-70' : ''}`}>
              <div><p className="font-semibold">{!n.read && <><span aria-hidden="true" className="mr-2 inline-block h-2 w-2 rounded-full bg-coral" /><span className="sr-only">Unread: </span></>}{n.title}</p><p className="text-sm text-muted">{n.message}</p><p className="mt-1 text-xs text-muted">{fmtDate(n.createdAt)}</p></div>
              {!n.read && <button onClick={() => mark(n._id)} className="btn-ghost !min-h-[40px] shrink-0 !px-3 text-sm"><Check size={16} />Mark read</button>}</li>))}</ul>
            <Pagination page={page} total={meta?.total ?? 0} limit={20} onPage={setPage} /></>)}
      </div>
    </div>
  );
}
