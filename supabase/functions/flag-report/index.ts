// Public: report a suspicious post. Enough reports from different devices hide it until reviewed.
import { serve, clientIp, HttpError } from '../_shared/http.ts';
import { flagInputSchema } from '../_shared/schemas.ts';
import { isPublicStatus, type LfStatus } from '../_shared/logic.ts';
import { db, getSettings, must, settingNumber } from '../_shared/db.ts';
import { checkHuman, isBot } from '../_shared/guard.ts';
import { dashboardUrl, emailStaff } from '../_shared/email.ts';

serve(async (req, body) => {
  const input = flagInputSchema.parse(body);
  if (isBot(input)) return { ok: true };

  const { deviceHash, ipHash } = await checkHuman(input, clientIp(req), 'flag', 10);
  const report = must(await db().from('lf_reports').select('id, title, status, approved_at, archived_at')
    .eq('ref_code', input.report_ref).maybeSingle());
  if (!report || !report.approved_at || report.archived_at) throw new HttpError(404, 'We could not find that item');

  const { error } = await db().from('flags').insert({
    report_id: report.id, reason: input.reason, details: input.details ?? null, device_hash: deviceHash, ip_hash: ipHash,
  });
  if (error && error.code !== '23505') throw error; // 23505: this device already reported it

  const open = must(await db().from('flags').select('id', { count: 'exact', head: false })
    .eq('report_id', report.id).is('resolved_at', null));
  const threshold = settingNumber(await getSettings(), 'flag_threshold', 3);
  const status = report.status as LfStatus;

  if ((open?.length ?? 0) >= threshold && isPublicStatus(status) && status !== 'returned') {
    must(await db().from('lf_reports').update({ status: 'hidden', status_before_hidden: status }).eq('id', report.id));
    await emailStaff({
      template: 'staff_post_hidden',
      subject: `Post hidden after reports: ${report.title}`,
      heading: 'A post was hidden automatically',
      paragraphs: [`"${report.title}" was reported by ${open?.length} different people and is now hidden.`, 'Check it and restore or remove it.'],
      button: { label: 'Review flagged posts', url: dashboardUrl('/flagged') },
      reportId: report.id,
    });
  }
  return { ok: true };
});
