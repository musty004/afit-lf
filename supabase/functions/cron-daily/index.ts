// Run once a day (see README): expires old posts, sends renewal reminders, reminds the maintenance
// team about campus issues nobody has answered, and removes old personal data.
import { HttpError, serve } from '../_shared/http.ts';
import { db, getSettings, must, settingNumber } from '../_shared/db.ts';
import { safeEqual } from '../_shared/crypto.ts';
import { dashboardUrl, listingUrl, sendEmail } from '../_shared/email.ts';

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

  const issueReminders = await remindOverdueIssues();

  return { expired, reminded, purged, photosRemoved: archived?.length ?? 0, tagScansCleared, issueReminders };
});

/** One email per maintenance manager and administrator listing campus issues still waiting for a first response. */
async function remindOverdueIssues(): Promise<number> {
  const settings = await getSettings();
  if (settings.issues_enabled !== true) return 0;
  const hours = settingNumber(settings, 'issue_reminder_hours', 48);
  const now = Date.now();
  const open = must(await db().from('issues')
    .select('ref_code, title, urgency, created_at')
    .eq('hidden', false).is('first_response_at', null).in('status', ['submitted', 'under_review'])
    .lt('created_at', new Date(now - (hours / 4) * 3600000).toISOString())
    .order('created_at', { ascending: true }).limit(200));
  const overdue = (open ?? []).filter((i) =>
    now - new Date(i.created_at).getTime() > (i.urgency === 'critical' ? hours / 4 : hours) * 3600000)
    .sort((a, b) => Number(b.urgency === 'critical') - Number(a.urgency === 'critical'));
  if (!overdue.length) return 0;

  const team = must(await db().from('admins').select('email').eq('is_active', true).in('role', ['admin', 'maintenance']));
  const critical = overdue.filter((i) => i.urgency === 'critical').length;
  const lines = overdue.slice(0, 15).map((i) => {
    const waited = Math.floor((now - new Date(i.created_at).getTime()) / 3600000);
    const age = waited >= 48 ? `${Math.floor(waited / 24)} days` : `${waited} hours`;
    return `${i.urgency === 'critical' ? 'CRITICAL: ' : ''}${i.title} (${i.ref_code}), waiting ${age}`;
  });
  if (overdue.length > 15) lines.push(`…and ${overdue.length - 15} more.`);
  for (const a of team ?? []) {
    await sendEmail({
      to: a.email, template: 'issue_reminder',
      subject: `${critical ? `${critical} critical, ` : ''}${overdue.length} campus issue${overdue.length === 1 ? '' : 's'} waiting for a response`,
      heading: 'Campus issues waiting for a first response',
      paragraphs: [
        'These reports have not had a reply yet. Even a quick "under review" tells the student someone has seen it.',
        ...lines,
      ],
      button: { label: 'Open Campus issues', url: dashboardUrl('/issues') },
    });
  }
  return overdue.length;
}
