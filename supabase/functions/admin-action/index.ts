// Staff only: moderation, claim decisions and handovers. Every action is written to the audit log.
import { alertLostOwners, existingMatches } from '../_shared/matches.ts';
import { serve, HttpError } from '../_shared/http.ts';
import { adminActionSchema } from '../_shared/schemas.ts';
import { ACTIVE_STATUSES, addDays, type LfStatus } from '../_shared/logic.ts';
import { audit, db, getSettings, must, settingNumber } from '../_shared/db.ts';
import { requireStaff } from '../_shared/staff.ts';
import { listingUrl, sendEmail } from '../_shared/email.ts';
import { hashIdentifier } from '../_shared/crypto.ts';

interface ReportRow {
  id: string; ref_code: string; kind: 'lost' | 'found'; status: LfStatus; title: string;
  approved_at: string | null; status_before_hidden: LfStatus | null;
  categories: { is_sensitive: boolean } | null;
  lf_private: { contact_name: string | null; contact_email: string | null; contact_phone: string | null; preferred_contact: string } | null;
}

async function loadReport(id: string): Promise<ReportRow> {
  const r = must(await db().from('lf_reports')
    .select('id, ref_code, kind, status, title, approved_at, status_before_hidden, categories(is_sensitive), lf_private(contact_name, contact_email, contact_phone, preferred_contact)')
    .eq('id', id).is('archived_at', null).maybeSingle());
  if (!r) throw new HttpError(404, 'Report not found');
  return r as unknown as ReportRow;
}

function requireStatus(r: ReportRow, allowed: LfStatus[], what: string) {
  if (!allowed.includes(r.status)) throw new HttpError(409, `Cannot ${what} a post that is ${r.status.replace('_', ' ')}`);
}

function contactLine(name: string | null, method: string, email: string | null, phone: string | null): string {
  const how = method === 'email' ? `email ${email}` : method === 'whatsapp' ? `WhatsApp ${phone}` : `phone ${phone}`;
  return `${name ?? 'They'} prefers ${how}${method !== 'email' && email ? ` (email: ${email})` : ''}.`;
}

/** Copies approved photos to the public bucket, except for sensitive categories such as ID cards. */
async function publishPhotos(reportId: string) {
  const photos = must(await db().from('lf_photos').select('id, storage_path, public_path, mime_type')
    .eq('report_id', reportId).is('public_path', null));
  for (const p of photos ?? []) {
    const file = await db().storage.from('report-uploads').download(p.storage_path);
    if (file.error || !file.data) continue; // the upload never finished
    const up = await db().storage.from('public-photos').upload(p.storage_path, file.data, { contentType: p.mime_type, upsert: true });
    if (!up.error) await db().from('lf_photos').update({ public_path: p.storage_path }).eq('id', p.id);
  }
}

async function unpublishPhotos(reportId: string, deleteUploads = false) {
  const photos = must(await db().from('lf_photos').select('id, storage_path, public_path').eq('report_id', reportId));
  const pub = (photos ?? []).filter((p) => p.public_path).map((p) => p.public_path as string);
  if (pub.length) await db().storage.from('public-photos').remove(pub);
  await db().from('lf_photos').update({ public_path: null }).eq('report_id', reportId);
  if (deleteUploads) {
    const all = (photos ?? []).map((p) => p.storage_path);
    if (all.length) await db().storage.from('report-uploads').remove(all);
    await db().from('lf_photos').delete().eq('report_id', reportId);
  }
}

serve(async (req, body) => {
  const staff = await requireStaff(req);
  const input = adminActionSchema.parse(body);
  const actor = { id: staff.id, email: staff.email };
  const now = new Date().toISOString();

  switch (input.action) {
    case 'approve_report': {
      const r = await loadReport(input.reportId);
      requireStatus(r, ['pending', 'rejected', 'expired'], 'approve');
      const days = settingNumber(await getSettings(), 'expiry_days', 60);
      must(await db().from('lf_reports').update({
        status: 'approved', approved_at: r.approved_at ?? now, approved_by: staff.id,
        expires_at: addDays(new Date(), days).toISOString(), rejection_reason: null,
      }).eq('id', r.id));
      if (!r.categories?.is_sensitive) await publishPhotos(r.id);
      await audit(actor, 'approve_report', 'lf_reports', r.id, { ref: r.ref_code });
      const matches = r.kind === 'lost' ? await existingMatches(r.id) : [];
      if (r.lf_private?.contact_email) {
        await sendEmail({
          to: r.lf_private.contact_email, template: 'report_approved', reportId: r.id,
          subject: `Your post is live: ${r.title} (${r.ref_code})`,
          heading: 'Your post is now live',
          paragraphs: [
            `"${r.title}" is now visible on the site. Share it to reach more people.`,
            ...(matches.length
              ? [`Good news: ${matches.length === 1 ? 'a found item already on the hub looks' : `${matches.length} found items already on the hub look`} like yours: ${matches.map((m) => `${m.title} (${listingUrl(m.ref_code)})`).join('; ')}.`]
              : r.kind === 'lost' ? ['If a found item that looks like yours is posted, we will email you straight away.'] : []),
            'To edit or close it, use the private link from your first email.',
          ],
          button: { label: 'View your post', url: listingUrl(r.ref_code) },
        });
      }
      if (r.kind === 'found') await alertLostOwners({ id: r.id, ref_code: r.ref_code, title: r.title });
      return { ok: true };
    }

    case 'reject_report': {
      const r = await loadReport(input.reportId);
      requireStatus(r, ['pending', 'hidden', 'approved'], 'reject');
      must(await db().from('lf_reports').update({ status: 'rejected', rejection_reason: input.reason }).eq('id', r.id));
      await unpublishPhotos(r.id);
      await audit(actor, 'reject_report', 'lf_reports', r.id, { ref: r.ref_code, reason: input.reason });
      if (r.lf_private?.contact_email) {
        await sendEmail({
          to: r.lf_private.contact_email, template: 'report_rejected', reportId: r.id,
          subject: `Your post was not approved (${r.ref_code})`,
          heading: 'We could not publish your post',
          paragraphs: [`Reason: ${input.reason}`, 'You can fix it from your private link and it will be checked again.'],
        });
      }
      return { ok: true };
    }

    case 'hide_report': {
      const r = await loadReport(input.reportId);
      if (r.status === 'hidden') return { ok: true };
      must(await db().from('lf_reports').update({ status: 'hidden', status_before_hidden: r.status }).eq('id', r.id));
      await audit(actor, 'hide_report', 'lf_reports', r.id, { ref: r.ref_code, reason: input.reason ?? null });
      return { ok: true };
    }

    case 'restore_report': {
      const r = await loadReport(input.reportId);
      requireStatus(r, ['hidden'], 'restore');
      must(await db().from('lf_reports').update({
        status: r.status_before_hidden ?? (r.approved_at ? 'approved' : 'pending'), status_before_hidden: null,
      }).eq('id', r.id));
      must(await db().from('flags').update({ resolved_at: now, resolved_by: staff.id }).eq('report_id', r.id).is('resolved_at', null));
      await audit(actor, 'restore_report', 'lf_reports', r.id, { ref: r.ref_code });
      return { ok: true };
    }

    case 'close_report': {
      const r = await loadReport(input.reportId);
      must(await db().from('lf_reports').update({ status: 'closed', closed_at: now }).eq('id', r.id));
      await audit(actor, 'close_report', 'lf_reports', r.id, { ref: r.ref_code, reason: input.reason ?? null });
      return { ok: true };
    }

    case 'delete_report': {
      if (staff.role !== 'admin') throw new HttpError(403, 'Only the main administrator can remove posts');
      const r = await loadReport(input.reportId);
      await unpublishPhotos(r.id, true);
      must(await db().from('lf_reports').update({ status: 'closed', closed_at: now, archived_at: now }).eq('id', r.id));
      await audit(actor, 'delete_report', 'lf_reports', r.id, { ref: r.ref_code, title: r.title });
      return { ok: true };
    }

    case 'edit_report': {
      const r = await loadReport(input.reportId);
      const fields = Object.fromEntries(Object.entries(input.fields).filter(([, v]) => v !== undefined));
      if (!Object.keys(fields).length) return { ok: true };
      must(await db().from('lf_reports').update(fields).eq('id', r.id));
      await audit(actor, 'edit_report', 'lf_reports', r.id, { ref: r.ref_code, fields: Object.keys(fields) });
      return { ok: true };
    }

    case 'mark_under_review': {
      const r = await loadReport(input.reportId);
      if (r.status === 'claimed') must(await db().from('lf_reports').update({ status: 'under_review' }).eq('id', r.id));
      return { ok: true };
    }

    case 'decide_claim': {
      const claim = must(await db().from('lf_claims')
        .select('id, ref_code, report_id, kind, status, claimant_name, claimant_email, claimant_phone, preferred_contact')
        .eq('id', input.claimId).maybeSingle());
      if (!claim) throw new HttpError(404, 'Claim not found');
      if (!['pending', 'info_requested'].includes(claim.status)) throw new HttpError(409, 'This claim has already been decided');
      const r = await loadReport(claim.report_id);

      if (input.decision === 'request_info') {
        if (!input.message) throw new HttpError(422, 'Write what you need to know', { message: 'Write your question' });
        must(await db().from('lf_claims').update({ status: 'info_requested', info_request: input.message, admin_note: input.note ?? null }).eq('id', claim.id));
        if (['claimed', 'approved'].includes(r.status)) must(await db().from('lf_reports').update({ status: 'under_review' }).eq('id', r.id));
        await audit(actor, 'claim_request_info', 'lf_claims', claim.id, { ref: claim.ref_code });
        if (claim.claimant_email) {
          const contact = (await getSettings()).contact_email;
          await sendEmail({
            to: claim.claimant_email, template: 'claim_info_requested', reportId: r.id,
            subject: `We need a little more information (${claim.ref_code})`,
            heading: 'Can you tell us a bit more?',
            paragraphs: [input.message, `Please reply to ${typeof contact === 'string' && contact ? contact : 'the team'} and include your reference ${claim.ref_code}.`],
          });
        }
        return { ok: true };
      }

      if (input.decision === 'reject') {
        must(await db().from('lf_claims').update({ status: 'rejected', decided_by: staff.id, decided_at: now, admin_note: input.note ?? null }).eq('id', claim.id));
        const open = must(await db().from('lf_claims').select('id').eq('report_id', r.id).in('status', ['pending', 'info_requested']));
        if (!open?.length && ['claimed', 'under_review'].includes(r.status)) {
          must(await db().from('lf_reports').update({ status: 'approved' }).eq('id', r.id));
        }
        await audit(actor, 'claim_rejected', 'lf_claims', claim.id, { ref: claim.ref_code });
        if (claim.claimant_email) {
          await sendEmail({
            to: claim.claimant_email, template: 'claim_rejected', reportId: r.id,
            subject: `Update on your claim (${claim.ref_code})`,
            heading: 'We could not confirm your claim',
            paragraphs: [input.message ?? 'The details you gave did not match the item closely enough.', 'If you think this is a mistake, reply with more details about the item.'],
          });
        }
        return { ok: true };
      }

      // approve: connect the two people for a handover.
      must(await db().from('lf_claims').update({ status: 'approved', decided_by: staff.id, decided_at: now, admin_note: input.note ?? null }).eq('id', claim.id));
      must(await db().from('lf_reports').update({ status: 'handover_arranged' }).eq('id', r.id));
      await audit(actor, 'claim_approved', 'lf_claims', claim.id, { ref: claim.ref_code });

      const places = (await getSettings()).handover_places;
      const placeText = Array.isArray(places) && places.length ? `Safe places to meet: ${places.join('; ')}.` : 'Meet in a busy public place on campus.';
      const reporter = r.lf_private;
      const owner = claim.kind === 'claim'
        ? { name: claim.claimant_name, email: claim.claimant_email }
        : { name: reporter?.contact_name ?? null, email: reporter?.contact_email ?? null };
      const reporterLine = contactLine(reporter?.contact_name ?? null, reporter?.preferred_contact ?? 'email', reporter?.contact_email ?? null, reporter?.contact_phone ?? null);
      const claimantLine = contactLine(claim.claimant_name, claim.preferred_contact, claim.claimant_email, claim.claimant_phone);
      const reporterIsOwner = claim.kind === 'sighting';

      if (claim.claimant_email) {
        await sendEmail({
          to: claim.claimant_email, template: 'claim_approved', reportId: r.id,
          subject: `Approved: ${r.title} (${claim.ref_code})`,
          heading: reporterIsOwner ? 'Thank you, we have told the owner' : 'Your claim was approved',
          paragraphs: [
            reporterIsOwner ? `The owner of "${r.title}" will contact you to collect it. ${reporterLine}` : `Please arrange to collect "${r.title}". ${reporterLine}`,
            placeText,
            `${owner.name ?? 'The owner'} must show a student or staff ID at handover. Never pay anyone to get an item back.`,
          ],
        });
      }
      if (reporter?.contact_email) {
        await sendEmail({
          to: reporter.contact_email, template: 'claim_approved_reporter', reportId: r.id,
          subject: reporterIsOwner ? `Good news: someone found ${r.title}` : `We found the owner of ${r.title}`,
          heading: reporterIsOwner ? 'Someone found your item' : 'We have confirmed the owner',
          paragraphs: [
            `${reporterIsOwner ? 'The person who found it' : 'The owner'}: ${claimantLine}`,
            placeText,
            reporterIsOwner
              ? 'Check that it is your item when you collect it, then let us know so we can mark it returned.'
              : 'Ask them to show a student or staff ID before you hand it over, then let us know so we can mark it returned.',
          ],
        });
      }
      return { ok: true };
    }

    case 'record_handover': {
      if (staff.role !== 'admin' && !staff.can_record_handover) throw new HttpError(403, 'You are not allowed to record handovers');
      const r = await loadReport(input.reportId);
      requireStatus(r, [...ACTIVE_STATUSES], 'record a handover for');
      must(await db().from('lf_handovers').insert({
        report_id: r.id, claim_id: input.claimId ?? null, recorded_by: staff.id,
        handed_to_name: input.handed_to_name, id_checked: true, id_type: input.id_type, place: input.place,
        handed_over_at: input.handed_over_at, notes: input.notes ?? null,
      }));
      must(await db().from('lf_reports').update({ status: 'returned', returned_at: input.handed_over_at }).eq('id', r.id));
      await audit(actor, 'record_handover', 'lf_reports', r.id, { ref: r.ref_code, claim: input.claimId ?? null });
      if (r.lf_private?.contact_email) {
        await sendEmail({
          to: r.lf_private.contact_email, template: 'report_returned', reportId: r.id,
          subject: `Returned: ${r.title} (${r.ref_code})`,
          heading: 'This item has been returned',
          paragraphs: [`"${r.title}" has been marked as returned. Thank you for using AFIT Lost & Found Hub.`],
        });
      }
      return { ok: true };
    }

    case 'resolve_flags': {
      const r = await loadReport(input.reportId);
      must(await db().from('flags').update({ resolved_at: now, resolved_by: staff.id }).eq('report_id', r.id).is('resolved_at', null));
      await audit(actor, 'resolve_flags', 'lf_reports', r.id, { ref: r.ref_code });
      return { ok: true };
    }

    case 'block': {
      // Find the phone (and email, if any) behind the claim, post or issue. Only hashes are kept.
      let deviceHash: string | null = null; let email: string | null = null; let ref: string | null = null;
      if (input.source_type === 'claim') {
        const c = must(await db().from('lf_claims').select('ref_code, device_hash, claimant_email').eq('id', input.source_id).maybeSingle());
        if (c) { deviceHash = c.device_hash; email = c.claimant_email; ref = c.ref_code; }
      } else if (input.source_type === 'report') {
        const r = must(await db().from('lf_reports').select('ref_code, lf_private(device_hash, contact_email)').eq('id', input.source_id).maybeSingle());
        // deno-lint-ignore no-explicit-any
        const p = (r as any)?.lf_private as { device_hash: string | null; contact_email: string | null } | null;
        if (r) { deviceHash = p?.device_hash ?? null; email = p?.contact_email ?? null; ref = r.ref_code; }
      } else {
        const i = must(await db().from('issues').select('ref_code, issue_private(device_hash, contact_email)').eq('id', input.source_id).maybeSingle());
        // deno-lint-ignore no-explicit-any
        const p = (i as any)?.issue_private as { device_hash: string | null; contact_email: string | null } | null;
        if (i) { deviceHash = p?.device_hash ?? null; email = p?.contact_email ?? null; ref = i.ref_code; }
      }
      if (!ref) throw new HttpError(404, 'We could not find that');
      const emailHash = input.include_email && email ? await hashIdentifier('email', email.trim().toLowerCase()) : null;
      if (!deviceHash && !emailHash) {
        throw new HttpError(409, 'There is no phone or email to block for this one. Its personal details may already have been removed.');
      }
      const expires = input.days ? addDays(new Date(), input.days).toISOString() : null;
      const created = must(await db().from('blocks').insert({
        device_hash: deviceHash, email_hash: emailHash, reason: input.reason,
        source_type: input.source_type, source_ref: ref, created_by: staff.id, expires_at: expires,
      }).select('id').single());
      await audit(actor, 'block', 'blocks', (created as { id: string }).id,
        { source: input.source_type, ref, days: input.days, email: Boolean(emailHash) });
      return { ok: true };
    }

    case 'unblock': {
      const b = must(await db().from('blocks').select('id, source_ref, lifted_at').eq('id', input.blockId).maybeSingle());
      if (!b) throw new HttpError(404, 'Block not found');
      if (!b.lifted_at) must(await db().from('blocks').update({ lifted_at: now, lifted_by: staff.id }).eq('id', b.id));
      await audit(actor, 'unblock', 'blocks', b.id, { ref: b.source_ref });
      return { ok: true };
    }
  }
});
