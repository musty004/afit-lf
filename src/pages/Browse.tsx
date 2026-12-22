import { PackageSearch, Search, SlidersHorizontal } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ListingCard } from '@/components/ListingCard';
import { Button, LinkButton } from '@/components/ui/Button';
import { EmptyState, PageHeader } from '@/components/ui/Misc';
import { PageLoader } from '@/components/ui/Spinner';
import { api, type Kind, type ListFilters, type PublicReport } from '@/lib/api';
import { usePublicConfig } from '@/lib/config-context';
import { useDocumentTitle } from '@/lib/hooks';

const PAGE = 12;
const select = 'min-h-11 w-full rounded-lg border border-line bg-surface px-3 text-[15px] focus:border-brand focus:outline-none';

export function Browse() {
  useDocumentTitle('Browse items');
  const [params, setParams] = useSearchParams();
  const { config } = usePublicConfig();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [items, setItems] = useState<PublicReport[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const filters: ListFilters = {
    kind: (params.get('kind') as Kind) || undefined,
    category_id: Number(params.get('category')) || undefined,
    location_id: Number(params.get('location')) || undefined,
    status: (params.get('status') as ListFilters['status']) || 'active',
    from: params.get('from') || undefined,
    q: params.get('q') || undefined,
  };
  const key = params.toString();

  useEffect(() => {
    let live = true;
    setLoading(true); setError(''); setPage(0);
    api.listReports({ ...filters, page: 0, pageSize: PAGE })
      .then((r) => { if (live) { setItems(r.items); setTotal(r.total); } })
      .catch((e: Error) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  async function more() {
    const next = page + 1;
    setLoading(true);
    try {
      const r = await api.listReports({ ...filters, page: next, pageSize: PAGE });
      setItems((cur) => [...cur, ...r.items]); setPage(next);
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }

  function set(name: string, value: string) {
    const p = new URLSearchParams(params);
    if (value) p.set(name, value); else p.delete(name);
    setParams(p, { replace: true });
  }
  function submit(e: FormEvent) { e.preventDefault(); set('q', q.trim()); }
  const activeFilters = ['category', 'location', 'from', 'status'].filter((k) => params.get(k)).length;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8">
      <PageHeader title="Browse lost and found items" intro="Search everything that has been reported on campus. Posts are checked by a moderator before they appear." />

      <div className="mb-5 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Show">
        {[['', 'Everything'], ['found', 'Found items'], ['lost', 'Lost items']].map(([v, l]) => (
          <button key={l} role="tab" aria-selected={(filters.kind ?? '') === v} onClick={() => set('kind', v)}
            className={`min-h-10 shrink-0 rounded-full px-4 text-[15px] font-semibold ${(filters.kind ?? '') === v ? 'bg-ink text-on-solid' : 'border border-line bg-surface text-ink-soft'}`}>
            {l}
          </button>
        ))}
      </div>

      <form onSubmit={submit} role="search" className="flex gap-2">
        <label htmlFor="browse-q" className="sr-only">Search</label>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input id="browse-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Item, colour, brand or reference code"
            className="block min-h-11 w-full rounded-lg border border-line bg-surface pl-10 pr-3 text-[16px] focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20" />
        </div>
        <Button type="submit">Search</Button>
        <Button type="button" variant="secondary" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters} aria-controls="filters"
          icon={<SlidersHorizontal className="h-4 w-4" />}>
          <span className="hidden sm:inline">Filters</span>{activeFilters > 0 && <span className="rounded-full bg-brand px-1.5 text-xs text-on-solid">{activeFilters}</span>}
        </Button>
      </form>

      {showFilters && (
        <div id="filters" className="mt-3 grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-4">
          <label className="text-sm font-semibold">Category
            <select className={`${select} mt-1`} value={params.get('category') ?? ''} onChange={(e) => set('category', e.target.value)}>
              <option value="">All categories</option>
              {config?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">Where
            <select className={`${select} mt-1`} value={params.get('location') ?? ''} onChange={(e) => set('location', e.target.value)}>
              <option value="">Anywhere</option>
              {config?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">Since
            <input type="date" className={`${select} mt-1`} value={params.get('from') ?? ''} onChange={(e) => set('from', e.target.value)} />
          </label>
          <label className="text-sm font-semibold">Status
            <select className={`${select} mt-1`} value={params.get('status') ?? ''} onChange={(e) => set('status', e.target.value)}>
              <option value="">Still open</option>
              <option value="returned">Returned</option>
              <option value="all">All</option>
            </select>
          </label>
        </div>
      )}

      <div className="mt-6" aria-live="polite">
        {!loading && !error && <p className="mb-3 text-sm text-muted">{total} {total === 1 ? 'post' : 'posts'}</p>}
        {error && <p className="rounded-xl bg-danger-soft p-4 text-danger">{error}</p>}
        {!error && items.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">{items.map((i) => <ListingCard key={i.id} item={i} />)}</div>
        )}
        {loading && <PageLoader />}
        {!loading && !error && items.length === 0 && (
          <EmptyState icon={<PackageSearch className="h-6 w-6" />} title="Nothing matches yet"
            action={<div className="flex flex-wrap justify-center gap-2"><LinkButton to="/report/lost" variant="lost">Report a lost item</LinkButton><LinkButton to="/report/found" variant="found">Report a found item</LinkButton></div>}>
            Try fewer words or clear the filters. If you can’t find your item, post it so people can look out for it.
          </EmptyState>
        )}
        {!loading && items.length < total && (
          <div className="mt-6 text-center"><Button variant="secondary" onClick={more}>Show more</Button></div>
        )}
      </div>
    </div>
  );
}
