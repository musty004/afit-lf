// Public: the reporter's private link. View, edit, close or renew a post without an account.
import { serve, clientIp, HttpError } from '../_shared/http.ts';
import { manageInputSchema } from '../_shared/schemas.ts';
import {
  EDITABLE_STATUSES, FINAL_STATUSES, addDays, canRenew, looksLikeContactInfo, statusAfterEdit, statusAfterRenew,
  type LfStatus,
} from '../_shared/logic.ts';
import { db, getSettings, must, settingNumber } from '../_shared/db.ts';
import { rateLimit } from '../_shared/guard.ts';
import { hashIdentifier, hashToken, safeEqual } from '../_shared/crypto.ts';

const PUBLIC_FIELDS = ['title', 'description', 'colour', 'brand', 'location_id', 'location_detail', 'occurred_on', 'occurred_time', 'category_id'] as const;
const PRIVATE_FIELDS = ['contact_name', 'contact_email', 'contact_phone', 'preferred_contact', 'private_details', 'hidden_detail'] as const;

async function load(ref: string) {
  return must(await db().from('lf_reports')
    .select(`id, ref_code, kind, status, title, category_id, description, colour, brand, location_id, location_detail,
             occurred_on, occurred_time, rejection_reason, approved_at, expires_at, returned_at, created_at, archived_at,
             categories(name), locations(name),
             lf_private(contact_name, contact_email, contact_phone, preferred_contact, private_details, hidden_detail, manage_token_hash),
             lf_photos(storage_path, sort_order)`)
    .eq('ref_code', ref).maybeSingle());
}

serve(async (req, body) => {
  const input = manageInputSchema.parse(body);
  await rateLimit(await hashIdentifier('ip', clientIp(req)), 'manage', 60, 3600);

  const notValid = new HttpError(404, 'This private link is not valid. Check that you copied all of it.');
  let report = await load(input.ref);
  // deno-lint-ignore no-explicit-any
  const priv = (report as any)?.lf_private as Record<string, string | null> | null;
  if (!report || report.archived_at || !priv?.manage_token_hash) throw notValid;
  if (!safeEqual(priv.manage_token_hash, await hashToken(input.token))) throw notValid;

  const status = report.status as LfStatus;
  const settings = await getSettings();

  if (input.action === 'update') {
    if (!EDITABLE_STATUSES.includes(status)) throw new HttpError(409, 'This post can no longer be edited');
    const data = input.data ?? {};
    const pub: Record<string, unknown> = {};
    const prv: Record<string, unknown> = {};
    for (const k of PUBLIC_FIELDS) if (k in data) pub[k] = (data as Record<string, unknown>)[k] ?? null;
    for (const k of PRIVATE_FIELDS) if (k in data) prv[k] = (data as Record<string, unknown>)[k] ?? null;
    if (report.kind !== 'found') delete prv.hidden_detail;
    if (typeof pub.description === 'string' && looksLikeContactInfo(pub.description)) {
      throw new HttpError(422, 'Remove phone numbers and emails from the description', { description: 'Remove contact details from the public description' });
    }
    if ('contact_name' in prv && !prv.contact_name) throw new HttpError(422, 'Your name is required', { contact_name: 'Your name is required' });
    const changed = Object.keys(pub).some((k) => String(pub[k] ?? '') !== String((report as Record<string, unknown>)[k] ?? ''));
    const next = statusAfterEdit(status, changed);
    if (Object.keys(pub).length || next !== status) {
      must(await db().from('lf_reports').update({ ...pub, status: next }).eq('id', report.id));
    }
    if (Object.keys(prv).length) must(await db().from('lf_private').update(prv).eq('report_id', report.id));
    report = await load(input.ref);
  } else if (input.action === 'close') {
    if (FINAL_STATUSES.includes(status)) throw new HttpError(409, 'This post is already finished');
    must(await db().from('lf_reports').update({ status: 'closed', closed_at: new Date().toISOString() }).eq('id', report.id));
    report = await load(input.ref);
  } else if (input.action === 'renew') {
    if (!canRenew(status, report.expires_at)) throw new HttpError(409, 'This post cannot be renewed yet');
    const days = settingNumber(settings, 'expiry_days', 60);
    must(await db().from('lf_reports').update({
      expires_at: addDays(new Date(), days).toISOString(),
      expiry_reminded_at: null,
      status: status === 'expired' ? statusAfterRenew(report.approved_at) : status,
    }).eq('id', report.id));
    report = await load(input.ref);
  }

  if (!report) throw notValid;
  // deno-lint-ignore no-explicit-any
  const r = report as any;
  const photos = await Promise.all(((r.lf_photos ?? []) as { storage_path: string; sort_order: number }[])
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(async (p) => (await db().storage.from('report-uploads').createSignedUrl(p.storage_path, 3600)).data?.signedUrl)
  );
  const claims = must(await db().from('lf_claims').select('id').eq('report_id', r.id));
  const st = r.status as LfStatus;

  return {
    report: {
      ref_code: r.ref_code, kind: r.kind, status: st, title: r.title, category_id: r.category_id,
      category: r.categories?.name ?? null, description: r.description, colour: r.colour, brand: r.brand,
      location_id: r.location_id, location: r.locations?.name ?? null, location_detail: r.location_detail,
      occurred_on: r.occurred_on, occurred_time: r.occurred_time, rejection_reason: r.rejection_reason,
      approved_at: r.approved_at, expires_at: r.expires_at, returned_at: r.returned_at, created_at: r.created_at,
    },
    private: {
      contact_name: r.lf_private.contact_name, contact_email: r.lf_private.contact_email,
      contact_phone: r.lf_private.contact_phone, preferred_contact: r.lf_private.preferred_contact,
      private_details: r.lf_private.private_details, hidden_detail: r.lf_private.hidden_detail,
    },
    photos: photos.filter(Boolean),
    claimCount: claims?.length ?? 0,
    can: {
      edit: EDITABLE_STATUSES.includes(st),
      close: !FINAL_STATUSES.includes(st),
      renew: canRenew(st, r.expires_at),
    },
  };
});
