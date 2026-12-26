// Transactional email through Resend. Every attempt is logged in public.notifications.
import { db } from './db.ts';
import { siteUrl } from './http.ts';

const SITE_NAME = 'AFIT Lost & Found Hub';

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function layout(heading: string, paragraphs: string[], button?: { label: string; url: string }): string {
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.55">${escapeHtml(p)}</p>`).join('');
  const btn = button
    ? `<p style="margin:22px 0"><a href="${escapeHtml(button.url)}" style="background:#123b6d;color:#ffffff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">${escapeHtml(button.label)}</a></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#f3f5f8;font-family:Arial,Helvetica,sans-serif;color:#14213d">
<div style="max-width:560px;margin:0 auto;padding:24px">
<div style="font-weight:700;font-size:15px;margin-bottom:16px">${SITE_NAME}</div>
<div style="background:#ffffff;border-radius:12px;padding:24px;border:1px solid #e2e7ef">
<h1 style="font-size:20px;margin:0 0 14px">${escapeHtml(heading)}</h1>${body}${btn}
</div>
<p style="font-size:12px;color:#5b6577;line-height:1.5;margin-top:16px">A student project built by Muhammadmustapha Yusuf. It is not an official AFIT administrative system unless formally approved.</p>
</div></body></html>`;
}

export interface Email {
  to: string;
  template: string;
  subject: string;
  heading: string;
  paragraphs: string[];
  button?: { label: string; url: string };
  reportId?: string | null;
}

export async function sendEmail(mail: Email): Promise<void> {
  const key = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('EMAIL_FROM') ?? `${SITE_NAME} <onboarding@resend.dev>`;
  const log = (status: 'sent' | 'failed' | 'skipped', error?: string) =>
    db().from('notifications').insert({
      recipient: mail.to, template: mail.template, subject: mail.subject,
      report_id: mail.reportId ?? null, status, error: error ?? null,
    });
  if (!key) {
    await log('skipped', 'RESEND_API_KEY not set');
    return;
  }
  try {
    const text = [mail.heading, '', ...mail.paragraphs, mail.button ? `${mail.button.label}: ${mail.button.url}` : '']
      .join('\n');
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from, to: [mail.to], subject: mail.subject,
        html: layout(mail.heading, mail.paragraphs, mail.button), text,
      }),
    });
    if (!res.ok) {
      await log('failed', `${res.status} ${(await res.text()).slice(0, 300)}`);
      return;
    }
    await log('sent');
  } catch (err) {
    await log('failed', String(err).slice(0, 300));
  }
}

/** Emails every active staff member who wants alerts. Never throws. */
export async function emailStaff(mail: Omit<Email, 'to'>): Promise<void> {
  try {
    const { data } = await db().from('admins').select('email').eq('is_active', true).eq('notify_new_reports', true);
    await Promise.all((data ?? []).map((a) => sendEmail({ ...mail, to: a.email })));
  } catch (err) {
    console.error('staff email failed', err);
  }
}

/** A full link to any page of the site. */
export function siteLink(path: string): string {
  return `${siteUrl()}${path}`;
}

export function dashboardUrl(path = ''): string {
  return `${siteUrl()}/admin${path}`;
}

export function listingUrl(ref: string): string {
  return `${siteUrl()}/item/${ref}`;
}

export function manageUrl(ref: string, token: string): string {
  // The token sits after # so it is never sent to any server or written to logs.
  return `${siteUrl()}/manage/${ref}#t=${token}`;
}
