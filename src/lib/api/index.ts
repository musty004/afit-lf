import { demoApi } from './demo';
import { liveApi } from './live';
import type { Api } from './types';

// Written with import.meta.env directly so the build can drop whichever version is not used.
export const api: Api =
  import.meta.env.VITE_DEMO_MODE !== 'true' && import.meta.env.VITE_SUPABASE_URL && (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY)
    ? liveApi
    : demoApi;
export * from './types';
