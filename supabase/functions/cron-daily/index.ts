// Run once a day (see README): expires old posts, sends renewal reminders and removes old personal data.
import { HttpError, serve } from '../_shared/http.ts';
import { db, must } from '../_shared/db.ts';
import { safeEqual } from '../_shared/crypto.ts';
import { listingUrl, sendEmail } from '../_shared/email.ts';

serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET') ?? '';
  const given = req.headers.get('x-cron-secret') ?? '';
  if (secret.length < 16 || !safeEqual(secret, given)) throw new HttpError(401, 'Not allowed');

  const { data: expired, error: e1 } = await db().rpc('expire_reports');
  if (e1) throw e1;

  // Reminders for posts that expire within 7 days.
  const soon = must(await db().from('lf_reports')
    .select('id, ref_code, title, expires_at, lf_private(contact_email)')
    .eq('status', 'approved').is('expiry_reminded_at', null).is('archived_at', null)
    .lt('expires_at', new Date(Date.now() + 7 * 86400000).toISOString()));
  let reminded = 0;
  for (const r of soon ?? []) {
    // deno-lint-ignore no-explicit-any
    const email = (r as any).lf_private?.contact_email as string | null;
    if (email) {
      await sendEmail({
        to: email, template: 'expiry_reminder', reportId: r.id,
        subject: `Your post expires soon: ${r.title} (${r.ref_code})`,
        heading: 'Your post will expire soon',
        paragraphs: [
          `"${r.title}" will be taken down on ${new Date(r.expires_at as string).toDateString()}.`,
          'If you still need it, open the private link from your first email and choose Renew. If it is resolved, choose Close.',
        ],
        button: { label: 'View your post', url: listingUrl(r.ref_code) },
      });
      reminded++;
    }
    await db().from('lf_reports').update({ expiry_reminded_at: new Date().toISOString() }).eq('id', r.id);
  }

  // Remove personal data and photos from posts that ended long ago.
  const { data: purged, error: e2 } = await db().rpc('purge_personal_data');
  if (e2) throw e2;
  const archived = must(await db().from('lf_photos').select('id, storage_path, public_path, lf_reports!inner(archived_at)')
    .not('lf_reports.archived_at', 'is', null).limit(500));
  if (archived?.length) {
    await db().storage.from('report-uploads').remove(archived.map((p) => p.storage_path));
    const pub = archived.filter((p) => p.public_path).map((p) => p.public_path as string);
    if (pub.length) await db().storage.from('public-photos').remove(pub);
    await db().from('lf_photos').delete().in('id', archived.map((p) => p.id));
  }

  // Clear finders' messages and contacts on QR tag scans after the retention period.
  const { data: tagScansCleared, error: e3 } = await db().rpc('purge_tag_scans');
  if (e3) throw e3;

  return { expired, reminded, purged, photosRemoved: archived?.length ?? 0, tagScansCleared };
});
