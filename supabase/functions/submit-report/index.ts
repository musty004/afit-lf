// Public: create a lost or found report. Saved as "pending" until a moderator approves it.
import { serve, clientIp, HttpError } from '../_shared/http.ts';
import { reportInputSchema } from '../_shared/schemas.ts';
import { db, getSettings, settingNumber } from '../_shared/db.ts';
import { checkHuman, isBot } from '../_shared/guard.ts';
import { hashToken, randomToken } from '../_shared/crypto.ts';
import { dashboardUrl, emailStaff, manageUrl, sendEmail } from '../_shared/email.ts';

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

serve(async (req, body) => {
  const input = reportInputSchema.parse(body);

  if (isBot(input)) {
    // Look successful so bots learn nothing, but save nothing.
    return { refCode: `LF-${Math.floor(1000 + Math.random() * 9000)}`, manageUrl: null, uploads: [], status: 'pending' };
  }

  const settings = await getSettings();
  const { deviceHash, ipHash } = await checkHuman(input, clientIp(req), 'report',
    settingNumber(settings, 'max_reports_per_day', 3), input.contact_email);

  if (input.kind === 'found' && settings.require_found_photo === true && input.photos.length === 0) {
    throw new HttpError(422, 'Please add a photo of the item', { photos: 'Add at least one photo' });
  }

  const token = randomToken();
  const payload = {
    kind: input.kind, title: input.title, category_id: input.category_id, description: input.description,
    colour: input.colour ?? null, brand: input.brand ?? null, location_id: input.location_id ?? null,
    location_detail: input.location_detail ?? null, occurred_on: input.occurred_on, occurred_time: input.occurred_time,
    private_details: input.private_details ?? null, hidden_detail: input.hidden_detail ?? null,
    contact_name: input.contact_name, contact_email: input.contact_email ?? null,
    contact_phone: input.contact_phone ?? null, preferred_contact: input.preferred_contact,
  };

  const { data, error } = await db().rpc('create_report', {
    p: payload, p_token_hash: await hashToken(token), p_device_hash: deviceHash, p_ip_hash: ipHash,
  });
  if (error) {
    const msg = String(error.message ?? '');
    if (/unknown category/.test(msg)) throw new HttpError(422, 'Choose a category', { category_id: 'Choose a category' });
    if (/unknown location/.test(msg)) throw new HttpError(422, 'Choose a location', { location_id: 'Choose a location' });
    if (/future/.test(msg)) throw new HttpError(422, 'The date cannot be in the future', { occurred_on: 'The date cannot be in the future' });
    throw error;
  }
  const row = (data as { report_id: string; ref_code: string }[])[0];
  if (input.kind === 'lost' && !input.notify_matches) {
    await db().from('lf_private').update({ notify_matches: false }).eq('report_id', row.report_id);
  }

  // Signed upload links: the browser uploads compressed photos straight to private storage.
  const uploads: { path: string; token: string }[] = [];
  for (const [i, photo] of input.photos.entries()) {
    const path = `${row.report_id}/${crypto.randomUUID()}.${EXT[photo.type]}`;
    const { data: signed, error: signErr } = await db().storage.from('report-uploads').createSignedUploadUrl(path);
    if (signErr || !signed) { console.error(signErr); continue; }
    await db().from('lf_photos').insert({
      report_id: row.report_id, storage_path: path, mime_type: photo.type, size_bytes: photo.size, sort_order: i,
    });
    uploads.push({ path, token: signed.token });
  }

  const link = manageUrl(row.ref_code, token);
  const kindWord = input.kind === 'lost' ? 'lost' : 'found';

  await emailStaff({
    template: 'staff_new_report',
    subject: `New ${kindWord} item to review: ${input.title} (${row.ref_code})`,
    heading: `New ${kindWord} item waiting for review`,
    paragraphs: [`${input.title}, reference ${row.ref_code}.`, 'Open the dashboard to approve or reject it.'],
    button: { label: 'Open dashboard', url: dashboardUrl('/reports?status=pending') },
    reportId: row.report_id,
  });

  if (input.contact_email) {
    await sendEmail({
      to: input.contact_email,
      template: 'report_received',
      subject: `We received your ${kindWord} item report (${row.ref_code})`,
      heading: 'Thank you, we have your report',
      paragraphs: [
        `Your reference code is ${row.ref_code}. A moderator will check it before it appears on the site.`,
        ...(input.kind === 'lost' && input.notify_matches
          ? ['If a found item that looks like yours is posted, we will email you straight away.'] : []),
        'Keep this email. The button below is your private link to edit, close or renew your post. Anyone with this link can change your post, so do not share it.',
      ],
      button: { label: 'Manage my post', url: link },
      reportId: row.report_id,
    });
  }

  return { refCode: row.ref_code, manageUrl: link, uploads, status: 'pending' };
});
