// Campus Issues: maintenance reporting. Public submission, and actions for the maintenance team.
// Everything here is refused while the setting issues_enabled is off.
import { serve, clientIp, HttpError } from '../_shared/http.ts';
import { issueAdminSchema, issueSubmitSchema } from '../_shared/schemas.ts';
import { audit, db, getSettings, must, settingNumber } from '../_shared/db.ts';
import { checkHuman, isBot } from '../_shared/guard.ts';
import { requireStaff } from '../_shared/staff.ts';
import { sendEmail, siteLink } from '../_shared/email.ts';

const RESPONDED = ['under_review', 'assigned', 'in_progress', 'waiting_parts', 'resolved', 'closed', 'duplicate'];
const DONE = ['resolved', 'closed', 'duplicate'];
const STATUS_WORDS: Record<string, string> = {
  submitted: 'Submitted', under_review: 'Under review', assigned: 'Assigned', in_progress: 'In progress',
  waiting_parts: 'Waiting for parts', resolved: 'Resolved', closed: 'Closed', duplicate: 'Duplicate',
};
const EXT: Record<string, string> = { 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };

async function signUploads(issueId: string, media: { type: string }[], kind: (t: string) => 'photo' | 'video' | 'evidence', actor?: string) {
  const uploads: { path: string; token: string }[] = [];
  for (const m of media) {
    const path = `${issueId}/${crypto.randomUUID()}.${EXT[m.type] ?? 'jpg'}`;
    const { data, error } = await db().storage.from('issue-uploads').createSignedUploadUrl(path);
    if (error || !data) { console.error(error); continue; }
    must(await db().from('issue_media').insert({ issue_id: issueId, storage_path: path, kind: kind(m.type), created_by: actor ?? null }));
    uploads.push({ path, token: data.token });
  }
  return uploads;
}

serve(async (req, body) => {
  const settings = await getSettings();
  if (settings.issues_enabled !== true) throw new HttpError(403, 'Campus issue reporting is not switched on yet.');
  const action = (body as { action?: unknown } | null)?.action;

  if (action === 'submit') {
    const input = issueSubmitSchema.parse(body);
    if (isBot(input)) return { refCode: 'IS-0000', uploads: [] };
    const { deviceHash, ipHash } = await checkHuman(input, clientIp(req), 'issue', settingNumber(settings, 'max_issues_per_day', 5), input.contact_email);
    if (input.location_id) {
      const loc = must(await db().from('locations').select('id').eq('id', input.location_id).eq('is_active', true).maybeSingle());
      if (!loc) throw new HttpError(422, 'Choose a location', { location_id: 'Choose a location from the list' });
    }
    const { data: ref, error } = await db().rpc('new_issue_ref');
    if (error) throw error;
    const created = must(await db().from('issues').insert({
      ref_code: ref, title: input.title, category: input.category, location_id: input.location_id ?? null,
      location_detail: input.location_detail ?? null, description: input.description, urgency: input.urgency,
    }).select('id, ref_code').single());
    if (!created) throw new HttpError(500, 'Something went wrong. Please try again.');
    const issue = created as { id: string; ref_code: string };
    must(await db().from('issue_private').insert({
      issue_id: issue.id, anonymous: input.anonymous,
      contact_name: input.anonymous ? null : input.contact_name ?? null,
      contact_email: input.anonymous ? null : input.contact_email ?? null,
      contact_phone: input.anonymous ? null : input.contact_phone ?? null,
      device_hash: deviceHash, ip_hash: ipHash,
    }));
    must(await db().from('issue_updates').insert({ issue_id: issue.id, status: 'submitted', note: 'Report received.' }));
    const uploads = await signUploads(issue.id, input.media, (t) => (t.startsWith('video/') ? 'video' : 'photo'));

    // Tell the maintenance team. Urgent and critical issues are marked in the subject line.
    const { data: team } = await db().from('admins').select('email').eq('is_active', true).in('role', ['admin', 'maintenance']);
    const flag = input.urgency === 'critical' ? 'CRITICAL: ' : input.urgency === 'high' ? 'Urgent: ' : '';
    for (const t of team ?? []) {
      await sendEmail({
        to: t.email, template: 'issue_new',
        subject: `${flag}New campus issue ${issue.ref_code}: ${input.title}`,
        heading: 'A new campus issue was reported',
        paragraphs: [`${input.title} (urgency: ${input.urgency}).`, input.description],
        button: { label: 'Open the maintenance dashboard', url: siteLink(`/admin/issues/${issue.id}`) },
      });
    }
    if (!input.anonymous && input.contact_email) {
      await sendEmail({
        to: input.contact_email, template: 'issue_received',
        subject: `We received your report ${issue.ref_code}`,
        heading: 'Thank you for reporting this',
        paragraphs: [`Your reference is ${issue.ref_code}. The maintenance team will review it. Once reviewed, you can follow its progress at the link below.`],
        button: { label: 'Follow this issue', url: siteLink(`/issues/${issue.ref_code}`) },
      });
    }
    return { refCode: issue.ref_code, uploads };
  }

  // Team actions. Maintenance managers and admins run issues; moderators may only hide spam.
  const staff = await requireStaff(req, { roles: ['admin', 'maintenance', 'moderator'] });
  const input = issueAdminSchema.parse(body);
  if (staff.role === 'moderator' && input.action !== 'hide' && input.action !== 'media_url') {
    throw new HttpError(403, 'Only the maintenance team can do this');
  }
  const issue = must(await db().from('issues').select('id, ref_code, title, status, first_response_at, resolved_at').eq('id', input.issueId).maybeSingle());
  if (!issue) throw new HttpError(404, 'Issue not found');
  const actor = staff.id;

  switch (input.action) {
    case 'set_status': {
      const now = new Date().toISOString();
      const patch: Record<string, unknown> = { status: input.status };
      if (!issue.first_response_at && RESPONDED.includes(input.status)) patch.first_response_at = now;
      if (input.status === 'resolved' && !issue.resolved_at) patch.resolved_at = now;
      if (input.status === 'closed') patch.closed_at = now;
      if (!DONE.includes(input.status)) { patch.resolved_at = null; patch.closed_at = null; }
      must(await db().from('issues').update(patch).eq('id', issue.id));
      must(await db().from('issue_updates').insert({ issue_id: issue.id, status: input.status, note: input.note ?? null, actor }));
      await audit(staff, 'issue_status', 'issues', issue.id, { ref: issue.ref_code, status: input.status });
      const priv = must(await db().from('issue_private').select('anonymous, contact_email').eq('issue_id', issue.id).maybeSingle());
      if (priv && !priv.anonymous && priv.contact_email && ['in_progress', 'resolved', 'duplicate'].includes(input.status)) {
        await sendEmail({
          to: priv.contact_email, template: 'issue_update',
          subject: `${issue.ref_code} is now: ${STATUS_WORDS[input.status]}`,
          heading: `Update on ${issue.title}`,
          paragraphs: [`Status: ${STATUS_WORDS[input.status]}.`, ...(input.note ? [input.note] : [])],
          button: { label: 'See the timeline', url: siteLink(`/issues/${issue.ref_code}`) },
        });
      }
      return { ok: true };
    }
    case 'assign': {
      if (input.userId) {
        const who = must(await db().from('admins').select('user_id').eq('user_id', input.userId).eq('is_active', true)
          .in('role', ['admin', 'maintenance']).maybeSingle());
        if (!who) throw new HttpError(422, 'Assign to an active maintenance manager or admin');
      }
      const patch: Record<string, unknown> = { assigned_to: input.userId };
      if (input.userId && ['submitted', 'under_review'].includes(issue.status)) patch.status = 'assigned';
      if (input.userId && !issue.first_response_at) patch.first_response_at = new Date().toISOString();
      must(await db().from('issues').update(patch).eq('id', issue.id));
      if (patch.status) must(await db().from('issue_updates').insert({ issue_id: issue.id, status: 'assigned', note: 'Assigned to the maintenance team.', actor }));
      await audit(staff, 'issue_assign', 'issues', issue.id, { ref: issue.ref_code, to: input.userId });
      return { ok: true };
    }
    case 'note': {
      must(await db().from('issue_updates').insert({ issue_id: issue.id, note: input.note, is_internal: true, actor }));
      return { ok: true };
    }
    case 'set_urgency': {
      must(await db().from('issues').update({ urgency: input.urgency }).eq('id', issue.id));
      await audit(staff, 'issue_urgency', 'issues', issue.id, { ref: issue.ref_code, urgency: input.urgency });
      return { ok: true };
    }
    case 'mark_duplicate': {
      const original = must(await db().from('issues').select('id').eq('ref_code', input.duplicateOf).maybeSingle());
      if (!original || original.id === issue.id) throw new HttpError(422, 'That reference was not found', { duplicateOf: 'Check the reference' });
      const now = new Date().toISOString();
      must(await db().from('issues').update({ status: 'duplicate', duplicate_of: original.id, closed_at: now,
        first_response_at: issue.first_response_at ?? now }).eq('id', issue.id));
      must(await db().from('issue_updates').insert({ issue_id: issue.id, status: 'duplicate', note: `Already reported as ${input.duplicateOf}.`, actor }));
      await audit(staff, 'issue_duplicate', 'issues', issue.id, { ref: issue.ref_code, of: input.duplicateOf });
      return { ok: true };
    }
    case 'hide': {
      must(await db().from('issues').update({ hidden: input.hidden }).eq('id', issue.id));
      await audit(staff, input.hidden ? 'issue_hide' : 'issue_unhide', 'issues', issue.id, { ref: issue.ref_code });
      return { ok: true };
    }
    case 'evidence': {
      const uploads = await signUploads(issue.id, input.media, () => 'evidence', actor);
      must(await db().from('issue_updates').insert({ issue_id: issue.id, note: `${uploads.length} resolution photo(s) added.`, is_internal: true, actor }));
      return { uploads };
    }
    case 'media_url': {
      const media = must(await db().from('issue_media').select('storage_path, kind, created_at').eq('issue_id', issue.id).order('created_at'));
      const out: { url: string; kind: string }[] = [];
      for (const m of media ?? []) {
        const { data } = await db().storage.from('issue-uploads').createSignedUrl(m.storage_path, 600);
        if (data) out.push({ url: data.signedUrl, kind: m.kind });
      }
      return { media: out };
    }
  }
});
