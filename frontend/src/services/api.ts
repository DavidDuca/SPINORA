import axios, { AxiosError } from 'axios';
import { API_URL } from './config';

export const api = axios.create({ baseURL: API_URL, withCredentials: true, headers: { 'x-spinora-client': 'web' } });

let refreshing: Promise<void> | null = null;
api.interceptors.response.use(
  (r) => r,
  async (err: AxiosError) => {
    const cfg: any = err.config;
    const isAuthCall = cfg?.url?.startsWith('/auth/');
    if (err.response?.status === 401 && cfg && !cfg._retry && !isAuthCall) {
      cfg._retry = true;
      refreshing ??= api.post('/auth/refresh').then(() => undefined).finally(() => { refreshing = null; });
      try { await refreshing; return api(cfg); } catch { window.dispatchEvent(new Event('spinora:logout')); }
    }
    return Promise.reject(err);
  }
);

export interface ApiError { message: string; fields?: Record<string, string>; code?: string }
export function toApiError(e: unknown): ApiError {
  const ax = e as AxiosError<{ error?: ApiError }>;
  if (ax.response?.data?.error) return ax.response.data.error;
  if (ax.code === 'ERR_NETWORK') return { message: 'Cannot reach the server. Check your connection and try again.' };
  return { message: 'Something went wrong. Please try again.' };
}
export const unwrap = async <T,>(p: Promise<{ data: { data: T; meta?: any } }>) => (await p).data;
