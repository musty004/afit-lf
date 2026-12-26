// Validation shared by the website (zod from npm) and the Edge Functions (zod via deno.json).
import { z } from 'zod';
import {
  ALLOWED_IMAGE_TYPES, CLAIM_REF, CONTACT_METHODS, FLAG_REASONS, ID_TYPES, MANAGE_TOKEN, MAX_IMAGE_BYTES,
  MAX_PHOTOS, OCCURRED_TIMES, REPORT_REF, cleanText, looksLikeContactInfo, normalisePhone,
} from './logic.ts';

const text = (min: number, max: number, label: string) =>
  z.string({ required_error: `${label} is required` })
    .transform(cleanText)
    .pipe(z.string()
      .min(min, min > 1 ? `${label} must be at least ${min} characters` : `${label} is required`)
      .max(max, `${label} must be ${max} characters or fewer`));

const optionalText = (max: number, label: string) =>
  z.string().transform(cleanText)
    .pipe(z.string().max(max, `${label} must be ${max} characters or fewer`))
    .optional().or(z.literal('').transform(() => undefined));

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(120)
  .optional().or(z.literal('').transform(() => undefined));

const phone = z.string().trim().transform(normalisePhone)
  .pipe(z.string().regex(/^\+?[0-9]{7,15}$/, 'Enter a valid phone number, for example 0803 123 4567'))
  .optional().or(z.literal('').transform(() => undefined));

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date').refine((d) => {
  const day = new Date(d + 'T00:00:00Z');
  if (Number.isNaN(day.getTime())) return false;
  const tomorrow = new Date(Date.now() + 36 * 60 * 60 * 1000);
  const yearAgo = new Date(Date.now() - 366 * 24 * 60 * 60 * 1000);
  return day <= tomorrow && day >= yearAgo;
}, 'Choose a date within the last year, not in the future');


/** An optional id from a form select: empty means none. */
const optionalId = z.preprocess((v) => (v === '' || v === 0 ? null : v), z.coerce.number().int().positive().nullable().optional());

export const photoMetaSchema = z.object({
  type: z.enum(ALLOWED_IMAGE_TYPES, { errorMap: () => ({ message: 'Photos must be JPEG, PNG or WebP' }) }),
  size: z.number().int().positive().max(MAX_IMAGE_BYTES, 'Each photo must be 5 MB or smaller'),
});

/** Bot-protection fields sent with every public form. */
export const botFields = z.object({
  turnstileToken: z.string().min(1, 'Please complete the security check').max(4096),
  deviceId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/, 'Invalid device'),
  website: z.string().max(200).optional(), // honeypot: real people leave it empty
});

const contactFields = {
  contact_name: text(2, 80, 'Your name'),
  contact_email: email,
  contact_phone: phone,
  preferred_contact: z.enum(CONTACT_METHODS).default('email'),
};

function checkContact(
  d: { contact_email?: string; contact_phone?: string; preferred_contact: string },
  ctx: z.RefinementCtx,
) {
  if (!d.contact_email && !d.contact_phone) {
    ctx.addIssue({ code: 'custom', path: ['contact_email'], message: 'Give an email address or a phone number' });
  }
  if (d.preferred_contact === 'email' && !d.contact_email) {
    ctx.addIssue({ code: 'custom', path: ['contact_email'], message: 'Add your email, or choose phone or WhatsApp' });
  }
  if ((d.preferred_contact === 'phone' || d.preferred_contact === 'whatsapp') && !d.contact_phone) {
    ctx.addIssue({ code: 'custom', path: ['contact_phone'], message: 'Add your phone number, or choose email' });
  }
}

export const reportFieldsSchema = z.object({
  kind: z.enum(['lost', 'found']),
  title: text(3, 80, 'Item name'),
  category_id: z.coerce.number().int().positive('Choose a category'),
  description: text(20, 1000, 'Description'),
  colour: optionalText(40, 'Colour'),
  brand: optionalText(60, 'Brand or model'),
  location_id: optionalId,
  location_detail: optionalText(120, 'Location detail'),
  occurred_on: isoDate,
  occurred_time: z.enum(OCCURRED_TIMES).default('unknown'),
  private_details: optionalText(1000, 'Private details'),
  hidden_detail: optionalText(300, 'Hidden detail'),
  ...contactFields,
});

export const reportInputSchema = reportFieldsSchema.extend({
  notify_matches: z.boolean().default(true),
  consent: z.literal(true, { errorMap: () => ({ message: 'Please agree to the privacy notice' }) }),
  photos: z.array(photoMetaSchema).max(MAX_PHOTOS, `Add up to ${MAX_PHOTOS} photos`).default([]),
}).merge(botFields).superRefine((d, ctx) => {
  checkContact(d, ctx);
  if (!d.location_id && !d.location_detail) {
    ctx.addIssue({ code: 'custom', path: ['location_id'], message: 'Choose where it happened' });
  }
  if (d.kind === 'found' && (!d.hidden_detail || d.hidden_detail.length < 3)) {
    ctx.addIssue({ code: 'custom', path: ['hidden_detail'], message: 'Add one private detail only the owner would know' });
  }
  if (looksLikeContactInfo(d.description) || looksLikeContactInfo(d.title)) {
    ctx.addIssue({ code: 'custom', path: ['description'], message: 'Remove phone numbers and emails from the public description. Use the contact fields instead.' });
  }
});
export type ReportInput = z.infer<typeof reportInputSchema>;

export const claimInputSchema = z.object({
  report_ref: z.string().trim().toUpperCase().regex(REPORT_REF, 'Invalid reference code'),
  claimant_name: text(2, 80, 'Your name'),
  claimant_email: email,
  claimant_phone: phone,
  preferred_contact: z.enum(CONTACT_METHODS).default('email'),
  description: text(20, 1000, 'Description'),
  hidden_answer: optionalText(300, 'Answer'),
  consent: z.literal(true, { errorMap: () => ({ message: 'Please agree to the privacy notice' }) }),
}).merge(botFields).superRefine((d, ctx) => {
  checkContact({ contact_email: d.claimant_email, contact_phone: d.claimant_phone, preferred_contact: d.preferred_contact }, ctx);
});
export type ClaimInput = z.infer<typeof claimInputSchema>;

export const flagInputSchema = z.object({
  report_ref: z.string().trim().toUpperCase().regex(REPORT_REF, 'Invalid reference code'),
  reason: z.enum(FLAG_REASONS),
  details: optionalText(300, 'Details'),
}).merge(botFields);
export type FlagInput = z.infer<typeof flagInputSchema>;

/** Fields a reporter may change from their private link. */
export const reportEditSchema = reportFieldsSchema.omit({ kind: true }).partial();
export type ReportEdit = z.infer<typeof reportEditSchema>;

export const manageInputSchema = z.object({
  ref: z.string().trim().toUpperCase().regex(REPORT_REF, 'Invalid reference code'),
  token: z.string().regex(MANAGE_TOKEN, 'This private link is not valid'),
  action: z.enum(['view', 'update', 'close', 'renew']),
  data: reportEditSchema.optional(),
});
export type ManageInput = z.infer<typeof manageInputSchema>;

const uuid = z.string().uuid();

/** Where a block was made from: a claim, a lost-and-found post or a campus issue. */
export const BLOCK_SOURCES = ['claim', 'report', 'issue'] as const;
export const BLOCK_DAYS = [7, 30, 90, null] as const;

export const adminActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('approve_report'), reportId: uuid }),
  z.object({ action: z.literal('reject_report'), reportId: uuid, reason: text(5, 500, 'Reason') }),
  z.object({ action: z.literal('hide_report'), reportId: uuid, reason: optionalText(300, 'Reason') }),
  z.object({ action: z.literal('restore_report'), reportId: uuid }),
  z.object({ action: z.literal('close_report'), reportId: uuid, reason: optionalText(300, 'Reason') }),
  z.object({ action: z.literal('delete_report'), reportId: uuid }),
  z.object({
    action: z.literal('edit_report'), reportId: uuid,
    fields: reportFieldsSchema.pick({ title: true, description: true, colour: true, brand: true, location_detail: true }).partial(),
  }),
  z.object({ action: z.literal('mark_under_review'), reportId: uuid }),
  z.object({
    action: z.literal('decide_claim'), claimId: uuid,
    decision: z.enum(['approve', 'reject', 'request_info']),
    message: optionalText(500, 'Message'),
    note: optionalText(1000, 'Internal note'),
  }),
  z.object({
    action: z.literal('record_handover'), reportId: uuid, claimId: uuid.optional().nullable(),
    handed_to_name: text(2, 80, 'Name'),
    id_checked: z.literal(true, { errorMap: () => ({ message: 'You must check their ID before handing over' }) }),
    id_type: z.enum(ID_TYPES),
    place: text(2, 120, 'Place'),
    handed_over_at: z.string().datetime({ offset: true }),
    notes: optionalText(500, 'Notes'),
  }),
  z.object({ action: z.literal('resolve_flags'), reportId: uuid }),
  z.object({
    action: z.literal('block'),
    source_type: z.enum(BLOCK_SOURCES), source_id: uuid,
    reason: text(5, 300, 'Reason'),
    days: z.union([z.literal(7), z.literal(30), z.literal(90), z.null()]),
    include_email: z.boolean().default(true),
  }),
  z.object({ action: z.literal('unblock'), blockId: uuid }),
]);
export type AdminAction = z.infer<typeof adminActionSchema>;

export const STAFF_ROLES = ['admin', 'moderator', 'maintenance', 'analyst'] as const;

export const adminUserSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }),
  z.object({
    action: z.literal('invite'),
    email: z.string().trim().toLowerCase().email(),
    full_name: text(2, 80, 'Name'),
    role: z.enum(STAFF_ROLES),
    can_record_handover: z.boolean().default(true),
  }),
  z.object({
    action: z.literal('update'),
    user_id: uuid,
    role: z.enum(STAFF_ROLES).optional(),
    is_active: z.boolean().optional(),
    can_record_handover: z.boolean().optional(),
    notify_new_reports: z.boolean().optional(),
  }),
]);
export type AdminUserAction = z.infer<typeof adminUserSchema>;

// ---------------------------------------------------------------------------
// QR tags
// ---------------------------------------------------------------------------
export const TAG_CODE = /^TG-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/;

const tagFields = {
  label: text(2, 60, 'Item name'),
  note: optionalText(200, 'Note for the finder'),
};

function checkTagText(d: { label?: string; note?: string }, ctx: z.RefinementCtx) {
  if (d.label && looksLikeContactInfo(d.label)) {
    ctx.addIssue({ code: 'custom', path: ['label'], message: 'Leave phone numbers and emails out. The finder contacts you through the hub.' });
  }
  if (d.note && looksLikeContactInfo(d.note)) {
    ctx.addIssue({ code: 'custom', path: ['note'], message: 'Leave phone numbers and emails out. The finder contacts you through the hub.' });
  }
}

export const tagCreateSchema = z.object({
  action: z.literal('create'),
  ...tagFields,
  category_id: optionalId,
  owner_name: text(2, 80, 'Your name'),
  owner_email: z.string().trim().toLowerCase().email('Enter a valid email address').max(120),
  consent: z.literal(true, { errorMap: () => ({ message: 'Please agree to the privacy notice' }) }),
}).merge(botFields).superRefine(checkTagText);
export type TagCreateInput = z.infer<typeof tagCreateSchema>;

export const tagScanSchema = z.object({
  action: z.literal('scan'),
  code: z.string().trim().toUpperCase().regex(TAG_CODE, 'This tag code is not valid'),
  location_id: optionalId,
  location_detail: optionalText(120, 'Where you found it'),
  message: text(5, 500, 'Message'),
  finder_name: optionalText(80, 'Your name'),
  finder_contact: optionalText(120, 'How to reach you'),
}).merge(botFields).superRefine((d, ctx) => {
  if (!d.location_id && !d.location_detail) {
    ctx.addIssue({ code: 'custom', path: ['location_id'], message: 'Say where you found it' });
  }
});
export type TagScanInput = z.infer<typeof tagScanSchema>;

export const tagManageSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('view'), code: z.string().regex(TAG_CODE), token: z.string().regex(MANAGE_TOKEN) }),
  z.object({
    action: z.literal('update'), code: z.string().regex(TAG_CODE), token: z.string().regex(MANAGE_TOKEN),
    ...tagFields, is_active: z.boolean(), category_id: optionalId,
  }),
  z.object({ action: z.literal('recovered'), code: z.string().regex(TAG_CODE), token: z.string().regex(MANAGE_TOKEN) }),
  z.object({ action: z.literal('delete'), code: z.string().regex(TAG_CODE), token: z.string().regex(MANAGE_TOKEN) }),
]).superRefine((d, ctx) => { if (d.action === 'update') checkTagText(d, ctx); });
export type TagManageInput = z.infer<typeof tagManageSchema>;

// ---------------------------------------------------------------------------
// Campus Issues
// ---------------------------------------------------------------------------
export const ISSUE_CATEGORIES = ['lighting', 'electrical', 'plumbing', 'roads', 'drainage', 'furniture', 'windows_doors',
  'sanitation', 'internet', 'equipment', 'unsafe_area', 'other'] as const;
export const ISSUE_URGENCIES = ['low', 'normal', 'high', 'critical'] as const;
export const ISSUE_STATUSES = ['submitted', 'under_review', 'assigned', 'in_progress', 'waiting_parts', 'resolved', 'closed', 'duplicate'] as const;
export const ISSUE_REF = /^IS-\d{4}$/;
export const ISSUE_MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'] as const;
export const MAX_ISSUE_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_ISSUE_VIDEO_BYTES = 20 * 1024 * 1024;

export const issueMediaSchema = z.object({
  type: z.enum(ISSUE_MEDIA_TYPES),
  size: z.number().int().positive(),
}).superRefine((m, ctx) => {
  const video = m.type.startsWith('video/');
  if (m.size > (video ? MAX_ISSUE_VIDEO_BYTES : MAX_ISSUE_PHOTO_BYTES)) {
    ctx.addIssue({ code: 'custom', message: video ? 'Videos must be 20 MB or smaller' : 'Photos must be 5 MB or smaller' });
  }
});

export const issueSubmitSchema = z.object({
  action: z.literal('submit'),
  title: text(4, 100, 'Issue title'),
  category: z.enum(ISSUE_CATEGORIES, { errorMap: () => ({ message: 'Choose what kind of issue it is' }) }),
  location_id: optionalId,
  location_detail: optionalText(120, 'Exact spot'),
  description: text(10, 1500, 'Description'),
  urgency: z.enum(ISSUE_URGENCIES).default('normal'),
  anonymous: z.boolean().default(true),
  contact_name: optionalText(80, 'Name'),
  contact_email: z.string().trim().toLowerCase().email('Enter a valid email address').max(120).optional().or(z.literal('').transform(() => undefined)),
  contact_phone: optionalText(20, 'Phone'),
  media: z.array(issueMediaSchema).max(4, 'Add up to 3 photos and 1 video').default([]),
  consent: z.literal(true, { errorMap: () => ({ message: 'Please agree to the privacy notice' }) }),
}).merge(botFields).superRefine((d, ctx) => {
  if (!d.location_id && !d.location_detail) ctx.addIssue({ code: 'custom', path: ['location_id'], message: 'Say where the issue is' });
  if (d.media.filter((m) => m.type.startsWith('video/')).length > 1) ctx.addIssue({ code: 'custom', path: ['media'], message: 'Add only one video' });
  if (d.media.filter((m) => m.type.startsWith('image/')).length > 3) ctx.addIssue({ code: 'custom', path: ['media'], message: 'Add up to 3 photos' });
  if (!d.anonymous && !d.contact_email && !d.contact_phone) {
    ctx.addIssue({ code: 'custom', path: ['contact_email'], message: 'Give an email or phone, or report anonymously' });
  }
});
export type IssueSubmitInput = z.infer<typeof issueSubmitSchema>;

export const issueAdminSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('set_status'), issueId: uuid, status: z.enum(ISSUE_STATUSES), note: optionalText(1000, 'Public note') }),
  z.object({ action: z.literal('assign'), issueId: uuid, userId: uuid.nullable() }),
  z.object({ action: z.literal('note'), issueId: uuid, note: text(2, 1000, 'Note') }),
  z.object({ action: z.literal('set_urgency'), issueId: uuid, urgency: z.enum(ISSUE_URGENCIES) }),
  z.object({ action: z.literal('mark_duplicate'), issueId: uuid, duplicateOf: z.string().trim().toUpperCase().regex(ISSUE_REF, 'Use a reference like IS-1234') }),
  z.object({ action: z.literal('hide'), issueId: uuid, hidden: z.boolean() }),
  z.object({ action: z.literal('evidence'), issueId: uuid, media: z.array(issueMediaSchema).min(1).max(4) }),
  z.object({ action: z.literal('media_url'), issueId: uuid }),
]);
export type IssueAdminAction = z.infer<typeof issueAdminSchema>;

export { CLAIM_REF };

/** Turns zod issues into { field: message } for forms. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_form';
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
