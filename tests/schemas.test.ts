import { describe, expect, it } from 'vitest';
import { claimInputSchema, flagInputSchema, manageInputSchema, reportInputSchema, adminActionSchema, fieldErrors } from '../supabase/functions/_shared/schemas';
import {
  canClaim, canRenew, cleanText, looksLikeContactInfo, normalisePhone, statusAfterClaim, statusAfterEdit, statusAfterRenew,
  whatsappShareText,
} from '../supabase/functions/_shared/logic';

const today = new Date().toISOString().slice(0, 10);
const bot = { turnstileToken: 'tok', deviceId: 'device-12345' };
const baseFound = {
  kind: 'found', title: 'Black Tecno phone', category_id: 1, description: 'Found near the library steps after the lecture.',
  location_id: 1, occurred_on: today, contact_name: 'Musa', contact_email: 'musa@example.com', preferred_contact: 'email',
  hidden_detail: 'Red car on the lock screen', consent: true, photos: [], ...bot,
};

describe('report validation', () => {
  it('accepts a complete found report', () => {
    const r = reportInputSchema.safeParse(baseFound);
    expect(r.success).toBe(true);
  });

  it('requires the hidden detail for found items only', () => {
    const r = reportInputSchema.safeParse({ ...baseFound, hidden_detail: '' });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).hidden_detail).toMatch(/private detail/);
    const lost = reportInputSchema.safeParse({ ...baseFound, kind: 'lost', hidden_detail: '' });
    expect(lost.success).toBe(true);
  });

  it('rejects short descriptions and future dates', () => {
    const r = reportInputSchema.safeParse({ ...baseFound, description: 'too short', occurred_on: '2099-01-01' });
    expect(r.success).toBe(false);
    if (!r.success) {
      const f = fieldErrors(r.error);
      expect(f.description).toBeDefined();
      expect(f.occurred_on).toBeDefined();
    }
  });

  it('blocks contact details in the public description', () => {
    const r = reportInputSchema.safeParse({ ...baseFound, description: 'Found a phone, call me on 08031234567 to collect it' });
    expect(r.success).toBe(false);
  });

  it('needs a contact that matches the preferred method', () => {
    const r = reportInputSchema.safeParse({ ...baseFound, contact_email: '', preferred_contact: 'email', contact_phone: '' });
    expect(r.success).toBe(false);
    const ok = reportInputSchema.safeParse({ ...baseFound, contact_email: '', preferred_contact: 'whatsapp', contact_phone: '0803 123 4567' });
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data.contact_phone).toBe('+2348031234567');
  });

  it('requires consent and limits photos', () => {
    expect(reportInputSchema.safeParse({ ...baseFound, consent: false }).success).toBe(false);
    const photos = Array.from({ length: 4 }, () => ({ type: 'image/jpeg', size: 1000 }));
    expect(reportInputSchema.safeParse({ ...baseFound, photos }).success).toBe(false);
    expect(reportInputSchema.safeParse({ ...baseFound, photos: [{ type: 'image/gif', size: 1000 }] }).success).toBe(false);
    expect(reportInputSchema.safeParse({ ...baseFound, photos: [{ type: 'image/jpeg', size: 6 * 1024 * 1024 }] }).success).toBe(false);
  });

  it('needs a location', () => {
    expect(reportInputSchema.safeParse({ ...baseFound, location_id: null, location_detail: '' }).success).toBe(false);
    expect(reportInputSchema.safeParse({ ...baseFound, location_id: null, location_detail: 'Bus stop by the gate' }).success).toBe(true);
  });
});

describe('claims, flags and private links', () => {
  it('validates claims and normalises the reference', () => {
    const r = claimInputSchema.safeParse({
      report_ref: 'lf-4821', claimant_name: 'Aisha', claimant_email: 'a@example.com', preferred_contact: 'email',
      description: 'It is my phone, it has a blue case and a cracked corner.', hidden_answer: 'red car', consent: true, ...bot,
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.report_ref).toBe('LF-4821');
  });

  it('rejects unknown flag reasons and bad tokens', () => {
    expect(flagInputSchema.safeParse({ report_ref: 'LF-1234', reason: 'boring', ...bot }).success).toBe(false);
    expect(manageInputSchema.safeParse({ ref: 'LF-1234', token: 'short', action: 'view' }).success).toBe(false);
    expect(manageInputSchema.safeParse({ ref: 'LF-1234', token: 'a'.repeat(43), action: 'view' }).success).toBe(true);
  });

  it('requires an ID check for handovers', () => {
    const base = { action: 'record_handover', reportId: '6f1c1f5e-2b8e-4f6e-9a7d-1d2a3b4c5d6e', handed_to_name: 'Aisha',
      id_type: 'student_id', place: 'Library', handed_over_at: new Date().toISOString() };
    expect(adminActionSchema.safeParse({ ...base, id_checked: false }).success).toBe(false);
    expect(adminActionSchema.safeParse({ ...base, id_checked: true }).success).toBe(true);
  });
});

describe('status rules', () => {
  it('moves to claimed only from approved', () => {
    expect(statusAfterClaim('approved')).toBe('claimed');
    expect(statusAfterClaim('under_review')).toBe('under_review');
    expect(canClaim('approved')).toBe(true);
    expect(canClaim('returned')).toBe(false);
    expect(canClaim('pending')).toBe(false);
  });

  it('sends edited approved posts back for review', () => {
    expect(statusAfterEdit('approved', true)).toBe('pending');
    expect(statusAfterEdit('approved', false)).toBe('approved');
    expect(statusAfterEdit('pending', true)).toBe('pending');
  });

  it('allows renewal near or after expiry', () => {
    const now = new Date('2026-12-01T00:00:00Z');
    expect(canRenew('expired', null, now)).toBe(true);
    expect(canRenew('approved', '2026-12-05T00:00:00Z', now)).toBe(true);
    expect(canRenew('approved', '2027-01-20T00:00:00Z', now)).toBe(false);
    expect(statusAfterRenew('2026-11-01T00:00:00Z')).toBe('approved');
    expect(statusAfterRenew(null)).toBe('pending');
  });
});

describe('text helpers', () => {
  it('cleans text and spots contact details', () => {
    expect(cleanText('  hi\u0007 there  ')).toBe('hi there');
    expect(looksLikeContactInfo('my number is +234 803 123 4567')).toBe(true);
    expect(looksLikeContactInfo('write to me at a@b.co')).toBe(true);
    expect(looksLikeContactInfo('Black bag with 2 books')).toBe(false);
    expect(normalisePhone('0803 123 4567')).toBe('+2348031234567');
    expect(whatsappShareText('found', 'Blue bag', 'Library', 'https://x/item/LF-1')).toBe('FOUND: Blue bag at Library. Can you help? https://x/item/LF-1');
  });
});

// ---------------------------------------------------------------------------
// Instant matches: same numbers as the SQL test (phone 110, alert 120)
// ---------------------------------------------------------------------------
import { MATCH_ALERT_SCORE, MATCH_SHOW_SCORE, matchScore, matchWords } from '../supabase/functions/_shared/logic';
import { tagCreateSchema, tagManageSchema, tagScanSchema } from '../supabase/functions/_shared/schemas';

describe('instant matches', () => {
  const foundPhone = { category_id: 1, location_id: 1, colour: 'black', brand: 'Tecno Spark', occurred_on: '2026-12-20',
    words: matchWords('Black Tecno phone Found a black Tecno phone in a clear case on the library steps. black Tecno Spark') };
  const typedLost = { category_id: 1, location_id: 1, colour: 'black', brand: '', occurred_on: '2026-12-19', words: matchWords('tecno phone clear case black') };

  it('scores a live lost search against a found phone the same as the database', () => {
    expect(matchScore('lost', typedLost, foundPhone)).toBe(110);
  });
  it('scores the alert for the full lost post the same as the database', () => {
    const lostPost = { category_id: 1, location_id: 1, colour: 'Black', brand: 'Tecno', occurred_on: '2026-12-19',
      words: matchWords('Black Tecno phone Lost my black Tecno Spark phone with a clear case near the library. Black Tecno') };
    expect(matchScore('found', foundPhone, lostPost)).toBe(120);
    expect(matchScore('found', foundPhone, lostPost)).toBeGreaterThanOrEqual(MATCH_ALERT_SCORE);
  });
  it('does not match unrelated items', () => {
    const bottle = { category_id: 13, location_id: 8, colour: 'grey', brand: null, occurred_on: '2026-12-20', words: matchWords('Grey water bottle') };
    expect(matchScore('lost', typedLost, bottle)).toBeLessThan(MATCH_SHOW_SCORE);
  });
  it('marks down a found item dated well before the loss', () => {
    const early = { ...foundPhone, occurred_on: '2026-12-10' };
    expect(matchScore('lost', typedLost, early)).toBeLessThan(matchScore('lost', typedLost, foundPhone));
  });
  it('ignores common words', () => {
    expect(matchWords('I lost the phone near the library this morning')).toEqual(['phone', 'library']);
  });
});

describe('QR tags', () => {
  const bot = { turnstileToken: 'ok', deviceId: 'device-12345' };
  it('creates a tag with a name and email', () => {
    const r = tagCreateSchema.safeParse({ action: 'create', label: 'Casio calculator', note: 'Library desk please', owner_name: 'Aisha', owner_email: 'A@Example.com', consent: true, ...bot });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.owner_email).toBe('a@example.com');
  });
  it('keeps phone numbers out of the public note', () => {
    const r = tagCreateSchema.safeParse({ action: 'create', label: 'Calculator', note: 'Call me 0803 123 4567', owner_name: 'Aisha', owner_email: 'a@example.com', consent: true, ...bot });
    expect(r.success).toBe(false);
  });
  it('needs a place and a message when a finder scans', () => {
    const r = tagScanSchema.safeParse({ action: 'scan', code: 'tg-k7m3qx', message: 'hi', ...bot });
    expect(r.success).toBe(false);
    const ok = tagScanSchema.safeParse({ action: 'scan', code: 'tg-k7m3qx', location_id: 1, message: 'Left at the library desk', ...bot });
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data.code).toBe('TG-K7M3QX');
  });
  it('rejects codes with confusing letters', () => {
    expect(tagScanSchema.safeParse({ action: 'scan', code: 'TG-O0I1L2', location_id: 1, message: 'Found it here', ...bot }).success).toBe(false);
  });
  it('checks the private link format when managing', () => {
    expect(tagManageSchema.safeParse({ action: 'view', code: 'TG-K7M3QX', token: 'short' }).success).toBe(false);
    expect(tagManageSchema.safeParse({ action: 'view', code: 'TG-K7M3QX', token: 'a'.repeat(43) }).success).toBe(true);
  });
});

describe('form selects', () => {
  const bot = { turnstileToken: 'ok', deviceId: 'device-12345' };
  it('treats an empty category on a QR tag as none', () => {
    const r = tagCreateSchema.safeParse({ action: 'create', label: 'Calculator', category_id: '', owner_name: 'Aisha', owner_email: 'a@example.com', consent: true, ...bot });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.category_id ?? null).toBeNull();
  });
});

describe('blocking repeat offenders', () => {
  const id = '9b2f4a5e-1c3d-4e6f-8a9b-0c1d2e3f4a5b';
  it('accepts a block with a set length or until lifted', () => {
    for (const days of [7, 30, 90, null]) {
      expect(adminActionSchema.safeParse({ action: 'block', source_type: 'claim', source_id: id, reason: 'False claim on a phone', days }).success).toBe(true);
    }
  });
  it('blocks the email too unless told not to', () => {
    const r = adminActionSchema.safeParse({ action: 'block', source_type: 'report', source_id: id, reason: 'Fake post', days: 30 });
    expect(r.success && r.data.action === 'block' && r.data.include_email).toBe(true);
  });
  it('rejects odd lengths, unknown sources and missing reasons', () => {
    expect(adminActionSchema.safeParse({ action: 'block', source_type: 'claim', source_id: id, reason: 'False claim', days: 14 }).success).toBe(false);
    expect(adminActionSchema.safeParse({ action: 'block', source_type: 'tag', source_id: id, reason: 'False claim', days: 7 }).success).toBe(false);
    expect(adminActionSchema.safeParse({ action: 'block', source_type: 'issue', source_id: id, reason: 'no', days: 7 }).success).toBe(false);
  });
  it('lifts a block by its id', () => {
    expect(adminActionSchema.safeParse({ action: 'unblock', blockId: id }).success).toBe(true);
    expect(adminActionSchema.safeParse({ action: 'unblock', blockId: 'abc' }).success).toBe(false);
  });
});
