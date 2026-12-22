import { HandHeart, PackageSearch, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ClaimBoard } from '@/components/ClaimBoard';
import { ListingCard } from '@/components/ListingCard';
import { LinkButton } from '@/components/ui/Button';
import { PageLoader } from '@/components/ui/Spinner';
import { api } from '@/lib/api';
import { useAsync, useDocumentTitle } from '@/lib/hooks';

const steps = [
  { t: 'Post in two minutes', d: 'Say what it is and where it was. Add a photo if you have one. You get a reference code and a private link to manage your post.' },
  { t: 'Every post is checked', d: 'Nothing goes live until it has been reviewed. Your phone number and email are never shown to anyone.' },
  { t: 'Hand over safely', d: 'The owner answers a question only they could know, then collects the item in a public place, showing their ID.' },
];

export function Home() {
  useDocumentTitle('');
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const stats = useAsync(() => api.getStats(), []);
  const found = useAsync(() => api.listReports({ kind: 'found', pageSize: 6 }), []);
  const lost = useAsync(() => api.listReports({ kind: 'lost', pageSize: 3 }), []);

  function search(e: FormEvent) {
    e.preventDefault();
    navigate(`/browse${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`);
  }

  return (
    <>
      <section className="border-b border-line">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-12 pt-10 sm:pb-16 sm:pt-16 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
          <div>
            <h1 className="text-[38px] font-extrabold leading-[1.04] tracking-[-0.02em] sm:text-[56px]">
              Lost it on campus? It may already be here.
            </h1>
            <p className="mt-5 max-w-[34rem] text-[17px] leading-relaxed text-ink-soft sm:text-lg">
              Search what people have handed in, or post what you lost or found. It’s free, there’s no account, and your number stays private.
            </p>
            <div className="mt-8 grid gap-3 sm:max-w-lg sm:grid-cols-2">
              <LinkButton to="/report/lost" variant="lost" size="lg" icon={<PackageSearch className="h-5 w-5" />}>I lost something</LinkButton>
              <LinkButton to="/report/found" variant="found" size="lg" icon={<HandHeart className="h-5 w-5" />}>I found something</LinkButton>
            </div>
            <form onSubmit={search} role="search" className="mt-4 flex gap-2 sm:max-w-lg">
              <label htmlFor="home-search" className="sr-only">Search lost and found items</label>
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input id="home-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Try “black phone”"
                  className="block min-h-13 w-full rounded-lg border border-line bg-surface pl-11 pr-3 text-[16px] placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30" />
              </div>
              <button className="min-h-13 rounded-lg border border-line bg-raised px-5 font-semibold text-ink hover:border-brand">Search</button>
            </form>
            {stats.data && (
              <p className="mt-6 text-[15px] text-muted">
                <strong className="font-bold text-ink">{stats.data.active}</strong> open {stats.data.active === 1 ? 'post' : 'posts'}, and{' '}
                <strong className="font-bold text-ink">{stats.data.returned}</strong> {stats.data.returned === 1 ? 'item' : 'items'} back with {stats.data.returned === 1 ? 'its owner' : 'their owners'}.
              </p>
            )}
          </div>
          <ClaimBoard />
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4">
        <section className="pt-14" aria-labelledby="found-heading">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <h2 id="found-heading" className="text-[26px] font-extrabold tracking-tight">Recently found</h2>
              <p className="mt-1 text-[15px] text-muted">Is one of these yours? Open it and tap “This is mine”.</p>
            </div>
            <Link to="/browse?kind=found" className="hidden shrink-0 font-semibold text-brand hover:underline sm:inline">See all found items</Link>
          </div>
          {found.loading ? <PageLoader /> : found.error ? <p className="text-danger">{found.error}</p> : found.data && found.data.items.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">{found.data.items.map((i) => <ListingCard key={i.id} item={i} />)}</div>
          ) : <p className="rounded-xl border border-dashed border-line p-6 text-muted">Nothing has been handed in yet. Found something? <Link to="/report/found" className="font-semibold text-brand">Post it here</Link>.</p>}
          <Link to="/browse?kind=found" className="mt-4 inline-block font-semibold text-brand sm:hidden">See all found items</Link>
        </section>

        <section className="pt-14" aria-labelledby="lost-heading">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <h2 id="lost-heading" className="text-[26px] font-extrabold tracking-tight">People are looking for</h2>
              <p className="mt-1 text-[15px] text-muted">Seen one of these? Open it and tap “I found this”.</p>
            </div>
            <Link to="/browse?kind=lost" className="hidden shrink-0 font-semibold text-brand hover:underline sm:inline">See all lost items</Link>
          </div>
          {lost.data && lost.data.items.length > 0
            ? <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">{lost.data.items.map((i) => <ListingCard key={i.id} item={i} />)}</div>
            : !lost.loading && <p className="rounded-xl border border-dashed border-line p-6 text-muted">No one is looking for anything right now.</p>}
        </section>

        <section className="pt-16" aria-labelledby="how-heading">
          <h2 id="how-heading" className="text-[26px] font-extrabold tracking-tight">How it works</h2>
          <ol className="mt-6 grid overflow-hidden rounded-xl border border-line bg-surface sm:grid-cols-3">
            {steps.map(({ t, d }, i) => (
              <li key={t} className="border-line p-5 not-last:border-b sm:p-6 sm:not-last:border-r sm:not-last:border-b-0 sm:not-last:border-dashed">
                <span className="font-mono text-sm font-semibold text-brand">Step {i + 1}</span>
                <p className="mt-2 text-lg font-bold">{t}</p>
                <p className="mt-1.5 text-[15px] leading-relaxed text-ink-soft">{d}</p>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-[15px] text-muted">
            Never pay anyone to get an item back. <Link to="/safety" className="font-semibold text-brand hover:underline">Read the safety rules</Link>
          </p>
        </section>
      </div>
    </>
  );
}
