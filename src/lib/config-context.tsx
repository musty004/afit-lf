import { createContext, useContext, type ReactNode } from 'react';
import { api, type PublicConfig } from './api';
import { useAsync } from './hooks';

const Ctx = createContext<{ config: PublicConfig | null; error: string | null; loading: boolean }>({ config: null, error: null, loading: true });

export function ConfigProvider({ children }: { children: ReactNode }) {
  const { data, error, loading } = useAsync(() => api.getConfig(), []);
  return <Ctx.Provider value={{ config: data, error, loading }}>{children}</Ctx.Provider>;
}

export function usePublicConfig() {
  return useContext(Ctx);
}

export function settingString(config: PublicConfig | null, key: string): string {
  const v = config?.settings[key];
  return typeof v === 'string' ? v : '';
}
