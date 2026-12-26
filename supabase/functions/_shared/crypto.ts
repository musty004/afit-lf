// Tokens and hashing with the Web Crypto API.
const encoder = new TextEncoder();

function base64url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 32 random bytes as 43 URL-safe characters. */
export function randomToken(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function pepper(): string {
  const p = Deno.env.get('HASH_SECRET');
  if (!p || p.length < 16) throw new Error('HASH_SECRET must be set to a long random string');
  return p;
}

/** Hash of a private management token. The token itself is never stored. */
export function hashToken(token: string): Promise<string> {
  return sha256Hex(`token:${pepper()}:${token}`);
}

/** Hash used for rate limits, flags and blocks, so raw IPs, device IDs and blocked emails are never stored. */
export function hashIdentifier(kind: 'ip' | 'device' | 'email', value: string): Promise<string> {
  return sha256Hex(`${kind}:${pepper()}:${value}`);
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
