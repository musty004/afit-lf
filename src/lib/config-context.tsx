import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, type PublicConfig } from './api';
import { useAsync } from './hooks';

const Ctx = createContext<{ config: PublicConfig | null; error: string | null; loading: boolean }>({ config: null, error: null, loading: true });

// The last public settings this phone saw (site name, categories, places, switches).
// Used straight away on the next visit, so menus and pages don't jump while fresh settings load.
// Only public settings are kept; nothing private is stored.
const KEY = `lfhub-config-${api.mode}`;

function cached(): PublicConfig | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as PublicConfig) : null;
  } catch { return null; }
}

export function ConfigProvider({ children }: { children: ReactNode }) {
  const [saved] = useState(cached);
  const { data, error, loading } = useAsync(() => api.getConfig(), []);
  useEffect(() => {
    if (!data) return;
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage unavailable */ }
  }, [data]);
  const config = data ?? saved;
  return (
    <Ctx.Provider value={{ config, error: config ? null : error, loading: loading && !config }}>
      {children}
    </Ctx.Provider>
  );
}

export function usePublicConfig() {
  return useContext(Ctx);
}

export function settingString(config: PublicConfig | null, key: string): string {
  const v = config?.settings[key];
  return typeof v === 'string' ? v : '';
}
