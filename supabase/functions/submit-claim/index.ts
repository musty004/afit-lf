// Public: claim a found item, or tell the owner of a lost item that you found it.
import { serve, clientIp, HttpError } from '../_shared/http.ts';
import { claimInputSchema } from '../_shared/schemas.ts';
import { canClaim, statusAfterClaim, type LfStatus } from '../_shared/logic.ts';
import { db, getSettings, must, settingNumber } from '../_shared/db.ts';
import { checkHuman, isBot } from '../_shared/guard.ts';
import { dashboardUrl, emailStaff, sendEmail } from '../_shared/email.ts';

serve(async (req, body) => {
  const input = claimInputSchema.parse(body);
  if (isBot(input)) return { refCode: `CL-${Math.floor(1000 + Math.random() * 9000)}` };

  const settings = await getSettings();
  const { deviceHash, ipHash } = await checkHuman(input, clientIp(req), 'claim',
    settingNumber(settings, 'max_claims_per_day', 5), input.claimant_email);

  const report = must(await db().from('lf_reports')
    .select('id, kind, status, title, approved_at, archived_at')
    .eq('ref_code', input.report_ref).maybeSingle());
  if (!report || !report.approved_at || report.archived_at) throw new HttpError(404, 'We could not find that item');
  if (!canClaim(report.status as LfStatus)) throw new HttpError(409, 'This item is no longer taking claims');

  const kind = report.kind === 'found' ? 'claim' : 'sighting';
  if (kind === 'claim' && (!input.hidden_answer || input.hidden_answer.length < 2)) {
    throw new HttpError(422, 'Please answer the question about the item', { hidden_answer: 'Answer the question about the item' });
  }

  const existing = must(await db().from('lf_claims').select('id')
    .eq('report_id', report.id).eq('device_hash', deviceHash).in('status', ['pending', 'info_requested']).limit(1));
  if (existing && existing.length > 0) throw new HttpError(409, 'You have already sent a claim for this item. We will contact you.');

  const { data: refCode, error: refErr } = await db().rpc('new_ref_code', { prefix: 'CL' });
  if (refErr) throw refErr;

  must(await db().from('lf_claims').insert({
    ref_code: refCode, report_id: report.id, kind,
    claimant_name: input.claimant_name, claimant_email: input.claimant_email ?? null,
    claimant_phone: input.claimant_phone ?? null, preferred_contact: input.preferred_contact,
    description: input.description, hidden_answer: kind === 'claim' ? input.hidden_answer : null,
    device_hash: deviceHash, ip_hash: ipHash,
  }));

  const next = statusAfterClaim(report.status as LfStatus);
  if (next !== report.status) must(await db().from('lf_reports').update({ status: next }).eq('id', report.id));

  await emailStaff({
    template: 'staff_new_claim',
    subject: kind === 'claim' ? `New claim on ${report.title} (${refCode})` : `Someone may have found ${report.title} (${refCode})`,
    heading: kind === 'claim' ? 'New claim to check' : 'Someone says they found a lost item',
    paragraphs: [`Item: ${report.title}. Claim reference: ${refCode}.`, 'Open the dashboard to review it.'],
    button: { label: 'Review claim', url: dashboardUrl('/claims') },
    reportId: report.id,
  });

  if (input.claimant_email) {
    await sendEmail({
      to: input.claimant_email,
      template: 'claim_received',
      subject: `We received your message about ${report.title} (${refCode})`,
      heading: 'Thank you, we will be in touch',
      paragraphs: [
        `Your reference is ${refCode}. A moderator will check your details and contact you.`,
        'Items are only handed over in person, in a public place on campus, after an ID check. Nobody from the team will ever ask you to pay.',
      ],
      reportId: report.id,
    });
  }

  return { refCode };
});
