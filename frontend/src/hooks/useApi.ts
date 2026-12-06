import { useCallback, useEffect, useState } from 'react';
import { api, toApiError } from '../services/api';

export function useApi<T = any>(url: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null); const [meta, setMeta] = useState<any>(null);
  const [loading, setLoading] = useState(!!url); const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (!url) return; setLoading(true); setError('');
    try { const r = await api.get(url); setData(r.data.data); setMeta(r.data.meta ?? null); } catch (e) { setError(toApiError(e).message); } finally { setLoading(false); }
  }, [url]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load, ...deps]);
  return { data, meta, loading, error, reload: load };
}
