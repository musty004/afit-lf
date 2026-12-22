import { Calendar, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { CardItem } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { KindBadge, StatusBadge } from './ui/Badge';
import { ItemImage } from './ItemImage';
import { ReturnedStamp } from './ReturnedStamp';

export function ListingCard({ item }: { item: CardItem }) {
  return (
    <Link to={`/item/${item.ref_code}`}
      className="group flex overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-brand/60 sm:flex-col">
      <div className="relative w-32 shrink-0 sm:w-full">
        <ItemImage src={item.photos[0]} slug={item.category_slug} alt={item.title}
          className="h-full [&>span]:hidden sm:aspect-[4/3] sm:[&>span]:inline" />
        {item.status === 'returned' && <ReturnedStamp size="sm" />}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <KindBadge kind={item.kind} />
          {item.status !== 'approved' && <StatusBadge status={item.status} />}
          <span className="tag-code ml-auto rounded-r-md rounded-l-sm border border-line bg-raised py-0.5 pr-2 font-mono text-[11px] font-semibold text-ink-soft">{item.ref_code}</span>
        </div>
        <h3 className="line-clamp-2 text-[17px] font-bold leading-snug group-hover:text-brand">{item.title}</h3>
        <div className="mt-auto space-y-1 text-sm text-muted">
          <p className="flex items-center gap-1.5"><MapPin className="h-4 w-4 shrink-0" aria-hidden="true" /><span className="truncate">{item.location ?? item.location_detail ?? 'On campus'}</span></p>
          <p className="flex items-center gap-1.5"><Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />{formatDate(item.occurred_on)}</p>
        </div>
      </div>
    </Link>
  );
}
