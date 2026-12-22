// Pure helpers shared by the website and the Edge Functions. No imports, so the
// same file runs in the browser, in Node tests and in Deno.

export const LF_STATUSES = [
  'pending', 'approved', 'claimed', 'under_review', 'handover_arranged',
  'returned', 'rejected', 'hidden', 'expired', 'closed',
] as const;
export type LfStatus = (typeof LF_STATUSES)[number];

export const CLAIM_STATUSES = ['pending', 'info_requested', 'approved', 'rejected', 'withdrawn'] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

/** Statuses a member of the public can see. */
export const PUBLIC_STATUSES: readonly LfStatus[] = ['approved', 'claimed', 'under_review', 'handover_arranged', 'returned'];
/** Statuses that still appear in the default search results. */
export const ACTIVE_STATUSES: readonly LfStatus[] = ['approved', 'claimed', 'under_review', 'handover_arranged'];
/** Statuses where a new claim or "I found it" response is accepted. */
export const CLAIMABLE_STATUSES: readonly LfStatus[] = ['approved', 'claimed', 'under_review'];
/** Statuses the reporter may still edit from their private link. */
export const EDITABLE_STATUSES: readonly LfStatus[] = ['pending', 'approved', 'expired'];
/** Statuses that are finished. */
export const FINAL_STATUSES: readonly LfStatus[] = ['returned', 'rejected', 'closed'];

export const STATUS_LABELS: Record<LfStatus, string> = {
  pending: 'Waiting for review',
  approved: 'Open',
  claimed: 'Claim received',
  under_review: 'Claim being checked',
  handover_arranged: 'Handover arranged',
  returned: 'Returned to owner',
  rejected: 'Not approved',
  hidden: 'Hidden for review',
  expired: 'Expired',
  closed: 'Closed',
};

export const CLAIM_STATUS_LABELS: Record<ClaimStatus, string> = {
  pending: 'New',
  info_requested: 'More information requested',
  approved: 'Approved',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

export const OCCURRED_TIMES = ['morning', 'afternoon', 'evening', 'night', 'unknown'] as const;
export type OccurredTime = (typeof OCCURRED_TIMES)[number];
export const OCCURRED_TIME_LABELS: Record<OccurredTime, string> = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  night: 'Night',
  unknown: 'Not sure',
};

export const FLAG_REASONS = ['scam', 'fake', 'offensive', 'personal_info', 'duplicate', 'other'] as const;
export type FlagReason = (typeof FLAG_REASONS)[number];
export const FLAG_REASON_LABELS: Record<FlagReason, string> = {
  scam: 'Looks like a scam',
  fake: 'Fake or misleading',
  offensive: 'Offensive content',
  personal_info: 'Shows personal information',
  duplicate: 'Duplicate post',
  other: 'Something else',
};

export const ID_TYPES = ['student_id', 'staff_id', 'national_id', 'other'] as const;
export type IdType = (typeof ID_TYPES)[number];
export const ID_TYPE_LABELS: Record<IdType, string> = {
  student_id: 'Student ID card',
  staff_id: 'Staff ID card',
  national_id: 'National ID or other government ID',
  other: 'Other proof of identity',
};

export const CONTACT_METHODS = ['email', 'phone', 'whatsapp'] as const;
export type ContactMethod = (typeof CONTACT_METHODS)[number];

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_PHOTOS = 3;

export const REPORT_REF = /^LF-\d{4,6}$/;
export const CLAIM_REF = /^CL-\d{4,6}$/;
export const MANAGE_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export function isPublicStatus(status: LfStatus): boolean {
  return PUBLIC_STATUSES.includes(status);
}

export function canClaim(status: LfStatus): boolean {
  return CLAIMABLE_STATUSES.includes(status);
}

/** Status a report moves to when a new claim arrives. */
export function statusAfterClaim(status: LfStatus): LfStatus {
  return status === 'approved' ? 'claimed' : status;
}

/** A report can be renewed once expired, or in the last 10 days before expiry. */
export function canRenew(status: LfStatus, expiresAt: string | null, now = new Date()): boolean {
  if (status === 'expired') return true;
  if (status !== 'approved' || !expiresAt) return false;
  const msLeft = new Date(expiresAt).getTime() - now.getTime();
  return msLeft < 10 * 24 * 60 * 60 * 1000;
}

/** Status after renewal: back to open if it had been approved, otherwise back to review. */
export function statusAfterRenew(approvedAt: string | null): LfStatus {
  return approvedAt ? 'approved' : 'pending';
}

/** Editing an approved post sends it back for review so nobody can swap in new content unseen. */
export function statusAfterEdit(status: LfStatus, publicFieldsChanged: boolean): LfStatus {
  if (status === 'approved' && publicFieldsChanged) return 'pending';
  return status;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

/** Removes control characters and trims. Keeps line breaks. */
export function cleanText(value: string): string {
  // deno-lint-ignore no-control-regex
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/[ \t]+\n/g, '\n').trim();
}

/** Turns a local Nigerian number like 0803 123 4567 into +2348031234567. */
export function normalisePhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, '');
  if (/^0\d{10}$/.test(digits)) return '+234' + digits.slice(1);
  if (/^234\d{10}$/.test(digits)) return '+' + digits;
  return digits;
}

/** Text for a WhatsApp share of a public listing. */
export function whatsappShareText(kind: 'lost' | 'found', title: string, location: string | null, url: string): string {
  const verb = kind === 'lost' ? 'LOST' : 'FOUND';
  const where = location ? ` at ${location}` : '';
  return `${verb}: ${title}${where}. Can you help? ${url}`;
}

/** True when a public post probably contains a phone number or email, which should stay private. */
export function looksLikeContactInfo(text: string): boolean {
  return /(\+?\d[\d\s-]{8,}\d)|([^\s@]+@[^\s@]+\.[^\s@]+)/.test(text);
}

// ---------------------------------------------------------------------------
// Instant matches. Mirrors public.lf_words() and public.match_score() in
// supabase/migrations/20261223000100_matches_tags.sql. Change both together.
// ---------------------------------------------------------------------------
const STOP_WORDS = new Set(['the', 'and', 'with', 'for', 'has', 'have', 'had', 'was', 'were', 'its', 'this', 'that', 'near',
  'from', 'left', 'lost', 'found', 'item', 'one', 'some', 'very', 'not', 'but', 'are', 'you', 'your', 'his', 'her', 'they',
  'them', 'there', 'here', 'inside', 'outside', 'around', 'about', 'please', 'someone', 'anyone', 'today', 'yesterday',
  'morning', 'afternoon', 'evening', 'night', 'campus', 'afit']);

export function matchWords(text: string | null | undefined): string[] {
  const words = (text ?? '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return [...new Set(words)];
}

export interface MatchFields {
  category_id?: number | null;
  location_id?: number | null;
  colour?: string | null;
  brand?: string | null;
  occurred_on?: string | null;
  words: string[];
}

/** Default points for a match to be shown, and to trigger an email alert. */
export const MATCH_SHOW_SCORE = 45;
export const MATCH_ALERT_SCORE = 60;

const contains = (a?: string | null, b?: string | null) => {
  const x = (a ?? '').trim().toLowerCase();
  const y = (b ?? '').trim().toLowerCase();
  return x !== '' && y !== '' && (x.includes(y) || y.includes(x));
};
const dayNumber = (d: string) => Math.round(Date.parse(d + 'T00:00:00Z') / 86_400_000);

/** Points for how likely two posts describe the same item. q is the post being matched (of kind qKind), c the candidate. */
export function matchScore(qKind: 'lost' | 'found', q: MatchFields, c: MatchFields): number {
  let s = 0;
  if (q.category_id != null && q.category_id === c.category_id) s += 40;
  if (q.location_id != null && q.location_id === c.location_id) s += 20;
  if (contains(q.colour, c.colour)) s += 15;
  if (contains(q.brand, c.brand)) s += 10;
  if (q.occurred_on && c.occurred_on) {
    const qd = dayNumber(q.occurred_on);
    const cd = dayNumber(c.occurred_on);
    const gap = Math.abs(qd - cd);
    if (gap <= 2) s += 15; else if (gap <= 7) s += 10; else if (gap <= 21) s += 5;
    const [lostOn, foundOn] = qKind === 'lost' ? [qd, cd] : [cd, qd];
    if (foundOn < lostOn - 2) s -= 10;
  }
  const shared = q.words.filter((w) => c.words.includes(w)).length;
  s += Math.min(shared * 5, 20);
  return s;
}
