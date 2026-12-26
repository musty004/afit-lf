// Public: QR tags. Owners create a sticker for their things; a finder who scans it can message the owner
// through the hub. Neither sees the other's email unless the finder chooses to share a contact.
import { serve, clientIp, HttpError, siteUrl } from '../_shared/http.ts';
import { tagCreateSchema, tagManageSchema, tagScanSchema } from '../_shared/schemas.ts';
import { db, getSettings, must, settingNumber } from '../_shared/db.ts';
import { checkHuman, isBot, rateLimit } from '../_shared/guard.ts';
import { hashIdentifier, hashToken, randomToken, safeEqual } from '../_shared/crypto.ts';
import { sendEmail } from '../_shared/email.ts';

const tagUrl = (code: string) => `${siteUrl()}/t/${code}`;
const tagManageUrl = (code: string, token: string) => `${siteUrl()}/tag/${code}#t=${token}`;

async function loadTag(code: string) {
  return must(await db().from('tags')
    .select('id, code, label, note, owner_name, owner_email, manage_token_hash, is_active, scan_count, last_scanned_at, created_at, category_id, recovered_count, recovered_at')
    .eq('code', code).maybeSingle());
}

serve(async (req, body) => {
  const action = (body as { action?: unknown } | null)?.action;

  if (action === 'create') {
    const input = tagCreateSchema.parse(body);
    if (isBot(input)) return { code: 'TG-' + 'XXXXXX', manageUrl: null };
    const settings = await getSettings();
    const { deviceHash, ipHash } = await checkHuman(input, clientIp(req), 'tag', settingNumber(settings, 'max_tags_per_day', 3), input.owner_email);
    const token = randomToken();
    const { data: code, error } = await db().rpc('new_tag_code');
    if (error) throw error;
    must(await db().from('tags').insert({
      code, label: input.label, note: input.note ?? null, owner_name: input.owner_name, owner_email: input.owner_email,
      category_id: input.category_id ?? null,
      manage_token_hash: await hashToken(token), device_hash: deviceHash, ip_hash: ipHash,
    }));
    const manage = tagManageUrl(code as string, token);
    await sendEmail({
      to: input.owner_email, template: 'tag_created',
      subject: `Your QR tag for ${input.label} (${code})`,
      heading: 'Your QR tag is ready',
      paragraphs: [
        `Print the sticker and put it on your ${input.label}. If someone finds it and scans the code, we will email you here.`,
        'Use the button below to print the sticker again, change the note, or switch the tag off. Keep this link private.',
      ],
      button: { label: 'Manage my tag', url: manage },
    });
    return { code, manageUrl: manage, tagUrl: tagUrl(code as string) };
  }

  if (action === 'scan') {
    const input = tagScanSchema.parse(body);
    if (isBot(input)) return { ok: true };
    const settings = await getSettings();
    const { deviceHash, ipHash } = await checkHuman(input, clientIp(req), 'tag_scan', settingNumber(settings, 'max_tag_scans_per_day', 10));
    const tag = await loadTag(input.code);
    if (!tag || !tag.is_active) throw new HttpError(404, 'This tag is switched off or does not exist. You can still post the item as found.');
    let place = input.location_detail ?? '';
    if (input.location_id) {
      const loc = must(await db().from('locations').select('name').eq('id', input.location_id).maybeSingle());
      if (!loc) throw new HttpError(422, 'Choose a location', { location_id: 'Choose a location' });
      place = [loc.name, input.location_detail].filter(Boolean).join(', ');
    }
    must(await db().from('tag_scans').insert({
      tag_id: tag.id, location_id: input.location_id ?? null, location_detail: input.location_detail ?? null,
      message: input.message, finder_name: input.finder_name ?? null, finder_contact: input.finder_contact ?? null,
      device_hash: deviceHash, ip_hash: ipHash,
    }));
    must(await db().from('tags').update({ scan_count: (tag.scan_count ?? 0) + 1, last_scanned_at: new Date().toISOString() }).eq('id', tag.id));
    if (tag.owner_email) {
      const reach = input.finder_contact
        ? `They said you can reach them on: ${input.finder_contact}${input.finder_name ? ` (${input.finder_name})` : ''}.`
        : 'They did not leave a contact. Check the hub for a found post, or ask at the place they mention.';
      await sendEmail({
        to: tag.owner_email, template: 'tag_scanned',
        subject: `Someone found your ${tag.label}`,
        heading: `Good news: someone scanned your ${tag.label} tag`,
        paragraphs: [
          `Where: ${place || 'not given'}.`,
          `Their message: "${input.message}"`,
          reach,
          'Meet in a busy public place on campus, and never pay anyone to get your item back.',
        ],
      });
    }
    return { ok: true };
  }

  // Owner's private link: view, update or delete.
  const input = tagManageSchema.parse(body);
  await rateLimit(await hashIdentifier('ip', clientIp(req)), 'tag_manage', 60, 3600);
  const notValid = new HttpError(404, 'This private link is not valid. Check that you copied all of it.');
  const tag = await loadTag(input.code);
  if (!tag || !safeEqual(tag.manage_token_hash, await hashToken(input.token))) throw notValid;

  if (input.action === 'delete') {
    must(await db().from('tags').delete().eq('id', tag.id));
    return { deleted: true };
  }
  if (input.action === 'update') {
    must(await db().from('tags').update({ label: input.label, note: input.note ?? null, is_active: input.is_active, category_id: input.category_id ?? null }).eq('id', tag.id));
  }
  if (input.action === 'recovered') {
    must(await db().from('tags').update({ recovered_count: (tag.recovered_count ?? 0) + 1, recovered_at: new Date().toISOString() }).eq('id', tag.id));
  }
  const fresh = (await loadTag(input.code))!;
  const scans = must(await db().from('tag_scans')
    .select('created_at, location_detail, message, finder_name, finder_contact, locations(name)')
    .eq('tag_id', tag.id).order('created_at', { ascending: false }).limit(20));
  return {
    code: fresh.code, label: fresh.label, note: fresh.note, is_active: fresh.is_active, owner_name: fresh.owner_name,
    scan_count: fresh.scan_count, last_scanned_at: fresh.last_scanned_at, created_at: fresh.created_at,
    category_id: fresh.category_id, recovered_count: fresh.recovered_count, recovered_at: fresh.recovered_at,
    // deno-lint-ignore no-explicit-any
    scans: (scans as any[]).map((s) => ({
      created_at: s.created_at, place: [s.locations?.name, s.location_detail].filter(Boolean).join(', ') || null,
      message: s.message, finder_name: s.finder_name, finder_contact: s.finder_contact,
    })),
  };
});
