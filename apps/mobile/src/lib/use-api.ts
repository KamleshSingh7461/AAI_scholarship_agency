import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type RequestOptions } from './api';

/** Minimal fetch-on-mount hook with pull-to-refresh support. Pass `null` as the path to skip loading. */
export function useApi<T>(path: string | null, query?: RequestOptions['query']) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(path !== null);
  const [refreshing, setRefreshing] = useState(false);
  const key = path === null ? null : `${path}?${JSON.stringify(query ?? {})}`;
  const latest = useRef(key);
  latest.current = key;

  const load = useCallback(
    async (mode: 'initial' | 'refresh' = 'initial') => {
      if (path === null) return;
      const k = key;
      mode === 'refresh' ? setRefreshing(true) : setLoading(true);
      try {
        const r = await api<T>(path, { query });
        if (latest.current === k) {
          setData(r);
          setError(null);
        }
      } catch (e) {
        if (latest.current === k) setError(e as Error);
      } finally {
        if (latest.current === k) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );

  useEffect(() => {
    void load('initial');
  }, [load]);

  return { data, error, loading, refreshing, reload: () => load('initial'), refresh: () => load('refresh') };
}
