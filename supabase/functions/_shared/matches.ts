// Match alerts. When a found item goes live, owners of similar lost posts are emailed once.
import { db, must } from './db.ts';
import { listingUrl, sendEmail } from './email.ts';

export async function alertLostOwners(found: { id: string; ref_code: string; title: string }): Promise<number> {
  const { data, error } = await db().rpc('lost_matches_for_alert', { p_found_id: found.id });
  if (error) { console.error('lost_matches_for_alert', error); return 0; }
  const rows = (data ?? []) as { lost_id: string; ref_code: string; title: string; contact_name: string | null; contact_email: string; score: number }[];
  for (const r of rows) {
    // Record first, so a retry never emails the same person twice.
    const { error: dup } = await db().from('match_alerts').insert({ lost_id: r.lost_id, found_id: found.id, score: r.score });
    if (dup) continue;
    await sendEmail({
      to: r.contact_email, template: 'match_alert', reportId: r.lost_id,
      subject: `A found item may be yours: ${found.title}`,
      heading: 'Someone may have found your item',
      paragraphs: [
        `${r.contact_name ? `Hello ${r.contact_name}, a` : 'A'} found item was just posted that looks like your "${r.title}" (${r.ref_code}).`,
        'Open it and check the photo and details. If it is yours, tap "This is mine" and answer the question about it.',
        'If it is not yours, you do not need to do anything. We will tell you if another match appears.',
      ],
      button: { label: 'See the found item', url: listingUrl(found.ref_code) },
    });
  }
  return rows.length;
}

/** Found items already on the hub that look like a lost post, for its approval email. */
export async function existingMatches(lostId: string): Promise<{ ref_code: string; title: string }[]> {
  const r = must(await db().from('lf_reports')
    .select('ref_code, category_id, location_id, colour, brand, occurred_on, title, description').eq('id', lostId).maybeSingle());
  if (!r) return [];
  const { data, error } = await db().rpc('match_candidates', {
    p: {
      kind: 'lost', category_id: r.category_id, location_id: r.location_id, colour: r.colour, brand: r.brand,
      occurred_on: r.occurred_on, text: `${r.title} ${r.description}`, exclude_ref: r.ref_code, limit: 3, min_score: 60,
    },
  });
  if (error) { console.error('match_candidates', error); return []; }
  return (data ?? []) as { ref_code: string; title: string }[];
}
