import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { HttpError } from './http.ts';

let cached: SupabaseClient | null = null;

/** The server key: new projects inject SUPABASE_SECRET_KEYS, older ones SUPABASE_SERVICE_ROLE_KEY. */
function serverKey(): string | undefined {
  const single = Deno.env.get('SUPABASE_SECRET_KEY');
  if (single) return single;
  const many = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (many) {
    try {
      const parsed = JSON.parse(many) as Record<string, string>;
      const first = parsed.default ?? Object.values(parsed)[0];
      if (first) return first;
    } catch { /* fall through */ }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
}

/** Service-role client. Only ever used inside Edge Functions. */
export function db(): SupabaseClient {
  if (cached) return cached;
  const url = Deno.env.get('SUPABASE_URL');
  const key = serverKey();
  if (!url || !key) throw new Error('SUPABASE_URL and a secret key must be available to the function');
  cached = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return cached;
}

export type Settings = Record<string, unknown>;

export async function getSettings(): Promise<Settings> {
  const { data, error } = await db().from('site_settings').select('key, value');
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
}

export function settingNumber(s: Settings, key: string, fallback: number): number {
  const v = Number(s[key]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

/** Throws a 500 with a safe message when a query fails. */
export function must<T>(result: { data: T; error: unknown }): T {
  if (result.error) {
    console.error(result.error);
    throw new HttpError(500, 'Something went wrong. Please try again.');
  }
  return result.data;
}

export async function audit(actor: { id: string; email: string } | null, action: string, entity: string,
  entityId: string | null, details: Record<string, unknown> = {}) {
  await db().from('audit_log').insert({
    actor_id: actor?.id ?? null, actor_email: actor?.email ?? null, action, entity, entity_id: entityId, details,
  });
}
