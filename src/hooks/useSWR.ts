import { useEffect, useState } from 'react';
import { getCached, setCached } from '@/lib/swrCache';

interface Options { enabled?: boolean }

export function useSWR<T>(
  key: string | null,
  fetcher: () => Promise<T>,
  { enabled = true }: Options = {}
) {
  const [data, setData] = useState<T | null>(null);
  const [isStale, setIsStale] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!enabled || !key) return;
    let cancelled = false;

    (async () => {
      const cached = await getCached<T>(key);
      if (!cancelled && cached !== null) {
        setData(cached);
        setIsStale(true);
      }
      try {
        const fresh = await fetcher();
        if (cancelled) return;
        setData(fresh);
        setIsStale(false);
        setCached(key, fresh);
      } catch (e: any) {
        if (!cancelled) setError(e);
      }
    })();

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  return { data, isStale, error };
}
