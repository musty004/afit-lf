// Bot protection: honeypot, Cloudflare Turnstile and rate limits.
import { db } from './db.ts';
import { HttpError } from './http.ts';
import { hashIdentifier } from './crypto.ts';

export async function verifyTurnstile(token: string, ip: string): Promise<boolean> {
  const secret = Deno.env.get('TURNSTILE_SECRET_KEY');
  if (!secret) {
    // Only for local development. Never set this in production.
    if (Deno.env.get('ALLOW_MISSING_TURNSTILE') === 'true') return true;
    throw new Error('TURNSTILE_SECRET_KEY is not set');
  }
  const form = new FormData();
  form.append('secret', secret);
  form.append('response', token);
  if (ip !== 'unknown') form.append('remoteip', ip);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
  if (!res.ok) return false;
  const out = await res.json() as { success?: boolean };
  return out.success === true;
}

export async function rateLimit(key: string, action: string, limit: number, windowSeconds: number) {
  const { data, error } = await db().rpc('hit_rate_limit', {
    p_key: key, p_action: action, p_limit: limit, p_window_seconds: windowSeconds,
  });
  if (error) throw error;
  if (data !== true) {
    throw new HttpError(429, 'You have sent too many requests today. Please try again tomorrow.');
  }
}

export interface BotInput { turnstileToken: string; deviceId: string; website?: string }

export const BLOCKED_MESSAGE =
  'We can’t accept this from you at the moment. If you think this is a mistake, speak to the hub team in person.';

/** Throws when the team has blocked this phone or email address. */
export async function assertNotBlocked(deviceHash: string | null, email?: string | null) {
  const emailHash = email ? await hashIdentifier('email', email.trim().toLowerCase()) : null;
  const { data, error } = await db().rpc('is_blocked', { p_device: deviceHash, p_email: emailHash });
  if (error) throw error;
  if (data === true) throw new HttpError(403, BLOCKED_MESSAGE);
}

/**
 * Runs the checks every public form needs. Returns the hashed identifiers.
 * Pass the email the person typed, if any, so a blocked address is refused too.
 */
export async function checkHuman(input: BotInput, ip: string, action: string, dailyLimit: number, email?: string | null) {
  const deviceHash = await hashIdentifier('device', input.deviceId);
  const ipHash = await hashIdentifier('ip', ip);
  if (!(await verifyTurnstile(input.turnstileToken, ip))) {
    throw new HttpError(400, 'The security check failed. Please refresh the page and try again.');
  }
  await assertNotBlocked(deviceHash, email);
  await rateLimit(deviceHash, action, dailyLimit, 86400);
  // A whole hostel can share one network, so the network limit is more generous.
  await rateLimit(ipHash, action, dailyLimit * 5, 86400);
  return { deviceHash, ipHash };
}

/** True when the hidden honeypot field was filled in, which only bots do. */
export function isBot(input: BotInput): boolean {
  return Boolean(input.website && input.website.trim().length > 0);
}
