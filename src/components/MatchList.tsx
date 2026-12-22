import { Calendar, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { MatchItem } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { illustrationFor } from '@/lib/illustration';

export const matchStrength = (score: number) => (score >= 80 ? 'Strong match' : 'Possible match');

/** A compact list of posts that may match. newTab keeps a half-filled form safe. */
export function MatchList({ items, newTab }: { items: MatchItem[]; newTab?: boolean }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
      {items.map((m) => (
        <li key={m.id}>
          <Link to={`/item/${m.ref_code}`} target={newTab ? '_blank' : undefined} rel={newTab ? 'noopener' : undefined}
            className="flex items-center gap-3 p-3 hover:bg-raised">
            <img src={m.photos[0] ?? illustrationFor(m.category_slug)} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-lg object-cover" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold">{m.title}</span>
              <span className="mt-0.5 flex flex-wrap gap-x-3 text-[13px] text-muted">
                <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />{m.location ?? m.location_detail ?? 'On campus'}</span>
                <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" aria-hidden="true" />{formatDate(m.occurred_on)}</span>
              </span>
            </span>
            <span className={`shrink-0 rounded-md px-2 py-1 text-[12px] font-bold ${m.score >= 80 ? 'bg-found-soft text-found' : 'bg-brand-soft text-brand-dark'}`}>
              {matchStrength(m.score)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
