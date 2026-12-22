import { useCallback, useEffect, useRef, useState } from 'react';

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const counter = useRef(0);
  const run = useCallback(() => {
    const id = ++counter.current;
    setLoading(true);
    setError(null);
    fn().then((d) => { if (id === counter.current) setData(d); })
      .catch((e: Error) => { if (id === counter.current) setError(e.message || 'Something went wrong'); })
      .finally(() => { if (id === counter.current) setLoading(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { run(); }, [run]);
  return { data, error, loading, reload: run, setData };
}

export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} | AFIT Lost & Found Hub` : 'AFIT Lost & Found Hub';
  }, [title]);
}
