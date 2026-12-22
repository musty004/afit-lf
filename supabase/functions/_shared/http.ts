// Request helpers for every Edge Function.
import { z } from 'zod';
import { fieldErrors } from './schemas.ts';

export class HttpError extends Error {
  constructor(public status: number, message: string, public fields?: Record<string, string>) {
    super(message);
  }
}

function allowedOrigin(req: Request): string {
  const origin = req.headers.get('origin') ?? '';
  const list = (Deno.env.get('ALLOWED_ORIGINS') ?? Deno.env.get('SITE_URL') ?? '*')
    .split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
  if (list.includes('*')) return '*';
  return list.includes(origin) ? origin : list[0] ?? '';
}

function corsHeaders(req: Request): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': allowedOrigin(req),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export function json(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/** Wraps a handler with CORS, method checks, JSON parsing and safe error responses. */
export function serve(handler: (req: Request, body: unknown) => Promise<unknown>) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
    if (req.method !== 'POST') return json(req, { error: 'Method not allowed' }, 405);
    const length = Number(req.headers.get('content-length') ?? '0');
    if (length > 64 * 1024) return json(req, { error: 'Request too large' }, 413);
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return json(req, { error: 'Invalid request' }, 400);
    }
    try {
      const result = await handler(req, body);
      return json(req, result ?? { ok: true });
    } catch (err) {
      if (err instanceof HttpError) return json(req, { error: err.message, fields: err.fields }, err.status);
      if (err instanceof z.ZodError) {
        return json(req, { error: 'Please check the highlighted fields', fields: fieldErrors(err) }, 422);
      }
      console.error(err);
      return json(req, { error: 'Something went wrong. Please try again.' }, 500);
    }
  });
}

export function clientIp(req: Request): string {
  return (req.headers.get('cf-connecting-ip')
    ?? req.headers.get('x-forwarded-for')?.split(',')[0]
    ?? req.headers.get('x-real-ip')
    ?? 'unknown').trim();
}

export function siteUrl(): string {
  return (Deno.env.get('SITE_URL') ?? 'http://localhost:5173').replace(/\/$/, '');
}
