import { LayoutGrid, List, PackageSearch, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ListingCard } from '@/components/ListingCard';
import { LoadProblem } from '@/components/LoadProblem';
import { Button, LinkButton } from '@/components/ui/Button';
import { KindBadge, StatusBadge } from '@/components/ui/Badge';
import { EmptyState, PageHeader } from '@/components/ui/Misc';
import { api, type CardItem, type Kind, type ListFilters, type PublicReport } from '@/lib/api';
import { usePublicConfig } from '@/lib/config-context';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { illustrationFor } from '@/lib/illustration';

const PAGE = 12;
const select = 'min-h-11 w-full rounded-lg border border-line bg-surface px-3 text-[15px] focus:border-brand focus:outline-none';
const TABS = [['', 'Everything'], ['lost', 'Lost'], ['found', 'Found'], ['claimed', 'Being claimed'], ['returned', 'Returned']] as const;
const SORTS = [['newest', 'Newest first'], ['updated', 'Recently updated'], ['oldest', 'Oldest first'], ['match', 'Strongest match']] as const;
const VIEW_KEY = 'lfhub-browse-view';

const daysAgoIso = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

export function Browse() {
  useDocumentTitle('Browse items');
  const [params, setParams] = useSearchParams();
  const { config } = usePublicConfig();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [items, setItems] = useState<PublicReport[]>([]);
  const [scores, setScores] = useState<Map<string, number>>(new Map());
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<'cards' | 'list'>(() => { try { return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'cards'; } catch { return 'cards'; } });
  const [drawer, setDrawer] = useState(false);
  const sheet = useRef<HTMLDialogElement>(null);

  // Older links used ?status=returned; tabs use ?kind= and ?status=.
  const tab = params.get('kind') || (['claimed', 'returned'].includes(params.get('status') ?? '') ? params.get('status')! : '');
  const sort = (params.get('sort') as (typeof SORTS)[number][0]) || 'newest';
  const matched = params.get('matched') === '1' || sort === 'match';
  const filters: ListFilters = {
    kind: (params.get('kind') as Kind) || undefined,
    category_id: Number(params.get('category')) || undefined,
    location_id: Number(params.get('location')) || undefined,
    status: tab === 'claimed' ? 'claimed' : tab === 'returned' ? 'returned' : params.get('status') === 'all' ? 'all' : 'active',
    from: params.get('from') || undefined,
    q: params.get('q') || undefined,
    sort: sort === 'match' ? 'newest' : sort,
    matched,
  };
  const key = params.toString();

  useEffect(() => {
    let live = true;
    setLoading(true); setError(''); setPage(0);
    Promise.all([
      api.listReports({ ...filters, page: 0, pageSize: PAGE }),
      matched ? api.getMatchPairs(50) : Promise.resolve([]),
    ]).then(([r, pairs]) => {
      if (!live) return;
      const m = new Map<string, number>();
      for (const p of pairs) for (const ref of [p.lost_ref, p.found_ref]) m.set(ref, Math.max(m.get(ref) ?? 0, p.score));
      setScores(m);
      setItems(sort === 'match' ? [...r.items].sort((a, b) => (m.get(b.ref_code) ?? 0) - (m.get(a.ref_code) ?? 0)) : r.items);
      setTotal(r.total);
    }).catch((e: Error) => live && setError(e.message)).finally(() => live && setLoading(false));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  useEffect(() => {
    const d = sheet.current;
    if (!d) return;
    if (drawer && !d.open) d.showModal();
    if (!drawer && d.open) d.close();
  }, [drawer]);

  async function more() {
    const next = page + 1;
    setLoading(true);
    try {
      const r = await api.listReports({ ...filters, page: next, pageSize: PAGE });
      setItems((cur) => [...cur, ...r.items]); setPage(next);
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }

  function update(changes: Record<string, string>) {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) { if (v) p.set(k, v); else p.delete(k); }
    setParams(p, { replace: true });
  }
  function chooseTab(t: string) {
    update({ kind: t === 'lost' || t === 'found' ? t : '', status: t === 'claimed' || t === 'returned' ? t : '' });
  }
  function submit(e: FormEvent) { e.preventDefault(); update({ q: q.trim() }); }
  function chooseView(v: 'cards' | 'list') { setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* ignore */ } }

  const chips = useMemo(() => {
    const out: { label: string; clear: Record<string, string> }[] = [];
    const c = config?.categories.find((x) => x.id === Number(params.get('category')));
    if (c) out.push({ label: c.name, clear: { category: '' } });
    const l = config?.locations.find((x) => x.id === Number(params.get('location')));
    if (l) out.push({ label: l.name, clear: { location: '' } });
    if (params.get('from')) out.push({ label: `Since ${formatDate(params.get('from')!)}`, clear: { from: '' } });
    if (params.get('matched') === '1') out.push({ label: 'Strong matches only', clear: { matched: '' } });
    if (params.get('q')) out.push({ label: `“${params.get('q')}”`, clear: { q: '' } });
    return out;
  }, [params, config]);

  const filterFields = (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <label className="text-sm font-semibold">Category
        <select className={`${select} mt-1`} value={params.get('category') ?? ''} onChange={(e) => update({ category: e.target.value })}>
          <option value="">All categories</option>
          {config?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label className="text-sm font-semibold">Where
        <select className={`${select} mt-1`} value={params.get('location') ?? ''} onChange={(e) => update({ location: e.target.value })}>
          <option value="">Anywhere on campus</option>
          {config?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </label>
      <div className="text-sm font-semibold">
        <span>When</span>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {[['', 'Any time'], [daysAgoIso(7), 'Past week'], [daysAgoIso(30), 'Past month']].map(([v, l]) => (
            <button key={l} type="button" onClick={() => update({ from: v })} aria-pressed={(params.get('from') ?? '') === v}
              className={`min-h-9 rounded-full border px-3 text-[13px] ${(params.get('from') ?? '') === v ? 'border-brand bg-brand-soft text-brand-dark' : 'border-line bg-surface text-ink-soft'}`}>{l}</button>
          ))}
        </div>
        <input type="date" aria-label="Since a date" className={`${select} mt-2 min-h-10`} value={params.get('from') ?? ''} onChange={(e) => update({ from: e.target.value })} />
      </div>
      <div className="text-sm font-semibold">
        <label>Sort
          <select className={`${select} mt-1`} value={sort} onChange={(e) => update({ sort: e.target.value === 'newest' ? '' : e.target.value })}>
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="mt-3 flex min-h-10 cursor-pointer items-center gap-2 font-medium">
          <input type="checkbox" className="h-5 w-5 accent-brand" checked={params.get('matched') === '1'} onChange={(e) => update({ matched: e.target.checked ? '1' : '' })} />
          Only items with a strong possible match
        </label>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8">
      <PageHeader title="Browse lost and found items" intro="Everything reported on campus, checked by a moderator before it appears." />

      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Show">
        {TABS.map(([v, l]) => (
          <button key={l} role="tab" aria-selected={tab === v} onClick={() => chooseTab(v)}
            className={`min-h-10 shrink-0 rounded-full px-4 text-[15px] font-semibold ${tab === v ? 'bg-ink text-on-solid' : 'border border-line bg-surface text-ink-soft hover:border-brand'}`}>
            {l}
          </button>
        ))}
      </div>

      <form onSubmit={submit} role="search" className="flex gap-2">
        <label htmlFor="browse-q" className="sr-only">Search</label>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input id="browse-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Item, colour, brand or reference"
            className="block min-h-11 w-full rounded-lg border border-line bg-surface pl-10 pr-3 text-[16px] focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20" />
        </div>
        <Button type="submit" className="hidden sm:inline-flex">Search</Button>
        <Button type="button" variant="secondary" onClick={() => setDrawer(true)} aria-haspopup="dialog" className="lg:hidden" icon={<SlidersHorizontal className="h-4 w-4" />}>
          <span className="sr-only sm:not-sr-only">Filters</span>{chips.length > 0 && <span className="rounded-full bg-brand px-1.5 text-xs text-on-solid">{chips.length}</span>}
        </Button>
      </form>

      <div className="mt-4 hidden rounded-2xl border border-line bg-surface p-4 lg:block">{filterFields}</div>

      <dialog ref={sheet} onClose={() => setDrawer(false)} aria-labelledby="filters-title"
        className="m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border-t border-line p-0 backdrop:bg-black/60 lg:hidden">
        <div className="px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" aria-hidden="true" />
          <div className="mb-4 flex items-center justify-between">
            <h2 id="filters-title" className="text-lg font-extrabold">Filter and sort</h2>
            <button type="button" onClick={() => setDrawer(false)} className="rounded-lg p-2 text-muted hover:bg-raised" aria-label="Close"><X className="h-5 w-5" /></button>
          </div>
          {filterFields}
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => update({ category: '', location: '', from: '', matched: '', sort: '' })}>Clear all</Button>
            <Button onClick={() => setDrawer(false)}>Show {total} {total === 1 ? 'item' : 'items'}</Button>
          </div>
        </div>
      </dialog>

      {chips.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Active filters">
          {chips.map((c) => (
            <li key={c.label}>
              <button type="button" onClick={() => update(c.clear)} className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand-dark">
                {c.label}<X className="h-3.5 w-3.5" aria-label="Remove" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6" aria-live="polite" aria-busy={loading}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-sm text-muted">{loading ? 'Loading…' : error ? '' : `${total} ${total === 1 ? 'item' : 'items'}`}</p>
          <div className="flex rounded-lg border border-line bg-surface p-0.5" role="group" aria-label="Layout">
            <button type="button" onClick={() => chooseView('cards')} aria-pressed={view === 'cards'} className={`rounded-md p-1.5 ${view === 'cards' ? 'bg-raised text-ink' : 'text-muted'}`} title="Cards"><LayoutGrid className="h-4 w-4" aria-hidden="true" /><span className="sr-only">Cards</span></button>
            <button type="button" onClick={() => chooseView('list')} aria-pressed={view === 'list'} className={`rounded-md p-1.5 ${view === 'list' ? 'bg-raised text-ink' : 'text-muted'}`} title="List"><List className="h-4 w-4" aria-hidden="true" /><span className="sr-only">List</span></button>
          </div>
        </div>
        {error && <LoadProblem error={error} retry={() => setAttempt((n) => n + 1)} />}
        {!error && items.length > 0 && (view === 'cards'
          ? <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">{items.map((i) => <ListingCard key={i.id} item={i} />)}</div>
          : <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">{items.map((i) => <ListingRow key={i.id} item={i} score={scores.get(i.ref_code)} />)}</ul>)}
        {loading && items.length === 0 && <Skeletons view={view} />}
        {!loading && !error && items.length === 0 && (
          <EmptyState icon={matched ? <Sparkles className="h-6 w-6" /> : <PackageSearch className="h-6 w-6" />} title={matched ? 'No strong matches right now' : 'Nothing matches yet'}
            action={<div className="flex flex-wrap justify-center gap-2"><LinkButton to="/report/lost" variant="lost">Report a lost item</LinkButton><LinkButton to="/report/found" variant="found">Report a found item</LinkButton></div>}>
            {matched ? 'The hub checks every new post for matches. Clear this filter to see everything.' : 'Try fewer words or clear the filters. If you can’t find your item, post it so people can look out for it.'}
          </EmptyState>
        )}
        {!loading && items.length < total && (
          <div className="mt-6 text-center"><Button variant="secondary" onClick={more}>Show more</Button></div>
        )}
      </div>
    </div>
  );
}

function ListingRow({ item, score }: { item: CardItem; score?: number }) {
  return (
    <li>
      <Link to={`/item/${item.ref_code}`} className="flex items-center gap-3 p-3 hover:bg-raised">
        <img src={item.photos[0] ?? illustrationFor(item.category_slug)} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-lg object-cover" />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5"><KindBadge kind={item.kind} />{item.status !== 'approved' && <StatusBadge status={item.status} />}
            {score !== undefined && <span className="rounded-md bg-found-soft px-1.5 py-0.5 text-[11px] font-bold text-found">Strong match</span>}</span>
          <span className="mt-1 block truncate font-bold">{item.title}</span>
          <span className="block truncate text-[13px] text-muted">{item.location ?? item.location_detail ?? 'On campus'}, {formatDate(item.occurred_on)}</span>
        </span>
        <span className="hidden font-mono text-[12px] text-muted sm:block">{item.ref_code}</span>
      </Link>
    </li>
  );
}

function Skeletons({ view }: { view: 'cards' | 'list' }) {
  if (view === 'list') {
    return (
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface" aria-hidden="true">
        {Array.from({ length: 6 }).map((_, i) => (
          <li key={i} className="flex items-center gap-3 p-3"><span className="h-14 w-14 animate-pulse rounded-lg bg-raised" /><span className="flex-1 space-y-2"><span className="block h-3 w-1/4 animate-pulse rounded bg-raised" /><span className="block h-4 w-2/3 animate-pulse rounded bg-raised" /></span></li>
        ))}
      </ul>
    );
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex overflow-hidden rounded-xl border border-line bg-surface sm:flex-col">
          <div className="w-32 animate-pulse bg-raised sm:aspect-[4/3] sm:w-full" />
          <div className="flex-1 space-y-3 p-4"><div className="h-4 w-16 animate-pulse rounded bg-raised" /><div className="h-5 w-3/4 animate-pulse rounded bg-raised" /><div className="h-3 w-1/2 animate-pulse rounded bg-raised" /></div>
        </div>
      ))}
    </div>
  );
}
