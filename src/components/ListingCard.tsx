import { Calendar, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PublicReport } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { KindBadge, StatusBadge } from './ui/Badge';
import { CategoryIcon } from './CategoryIcon';

export function ListingCard({ item }: { item: PublicReport }) {
  const photo = item.photos[0];
  return (
    <Link to={`/item/${item.ref_code}`}
      className="group flex overflow-hidden rounded-2xl border border-line bg-white transition hover:border-brand/40 hover:shadow-md sm:flex-col">
      <div className="relative w-28 shrink-0 bg-brand-soft sm:aspect-[4/3] sm:w-full">
        {photo
          ? <img src={photo} alt="" loading="lazy" className="h-full w-full object-cover" />
          : <div className="flex h-full min-h-28 w-full items-center justify-center text-brand/70"><CategoryIcon slug={item.category_slug} className="h-10 w-10" /></div>}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <KindBadge kind={item.kind} />
          {item.status !== 'approved' && <StatusBadge status={item.status} />}
        </div>
        <h3 className="line-clamp-2 font-bold leading-snug group-hover:text-brand">{item.title}</h3>
        <div className="mt-auto space-y-1 text-sm text-muted">
          <p className="flex items-center gap-1.5"><MapPin className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="truncate">{item.location ?? item.location_detail ?? 'On campus'}</span></p>
          <p className="flex items-center gap-1.5"><Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />{formatDate(item.occurred_on)}<span className="ml-auto text-xs">{item.ref_code}</span></p>
        </div>
      </div>
    </Link>
  );
}
