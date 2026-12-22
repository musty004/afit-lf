export const config = {
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') ?? '',
  // The publishable key (sb_publishable_...). Older projects call it the anon key; either works.
  supabaseAnonKey: ((import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined) ?? '',
  turnstileSiteKey: (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) ?? '',
  siteName: 'AFIT Lost & Found Hub',
};

/** Demo mode runs entirely in the browser with sample data, for previews and development. */
export const isDemo = !config.supabaseUrl || !config.supabaseAnonKey || import.meta.env.VITE_DEMO_MODE === 'true';

export const PARTNER_NOTICE =
  'A student-led platform developed in partnership with AFIT News. This platform is not an official AFIT administrative system unless formally approved.';
