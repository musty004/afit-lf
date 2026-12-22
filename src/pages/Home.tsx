import { ArrowRight, BadgeCheck, HandHeart, PackageSearch, Search, ShieldCheck, Smartphone } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ListingCard } from '@/components/ListingCard';
import { LinkButton } from '@/components/ui/Button';
import { PageLoader } from '@/components/ui/Spinner';
import { api } from '@/lib/api';
import { PARTNER_NOTICE } from '@/lib/config';
import { useAsync, useDocumentTitle } from '@/lib/hooks';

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
      <section className="border-b border-line bg-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-10 pt-8 sm:pb-14 sm:pt-14 lg:grid-cols-[1.5fr_1fr]">
          <div>
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1 text-[13px] font-semibold text-brand-dark">
            <BadgeCheck className="h-4 w-4" aria-hidden="true" /> In partnership with AFIT News
          </p>
          <h1 className="max-w-3xl text-[32px] font-extrabold leading-[1.1] tracking-tight sm:text-5xl">
            Lost something on campus? Found something?
          </h1>
          <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-ink-soft">
            Post it here, search what others have found, and get it back safely. Free, and no account needed.
          </p>
          <div className="mt-7 grid gap-3 sm:max-w-xl sm:grid-cols-2">
            <LinkButton to="/report/lost" variant="lost" size="lg" icon={<PackageSearch className="h-5 w-5" />}>I lost something</LinkButton>
            <LinkButton to="/report/found" variant="found" size="lg" icon={<HandHeart className="h-5 w-5" />}>I found something</LinkButton>
          </div>
          <form onSubmit={search} role="search" className="mt-5 flex max-w-xl gap-2">
            <label htmlFor="home-search" className="sr-only">Search lost and found items</label>
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input id="home-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search, for example: black phone"
                className="block min-h-12 w-full rounded-lg border border-line bg-white pl-10 pr-3 text-[16px] focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20" />
            </div>
            <button className="min-h-12 rounded-lg bg-ink px-4 font-semibold text-white hover:bg-brand-dark">Search</button>
          </form>
          {stats.data && (
            <p className="mt-5 text-sm text-muted">
              <strong className="text-ink">{stats.data.active}</strong> open {stats.data.active === 1 ? 'post' : 'posts'} · <strong className="text-ink">{stats.data.returned}</strong> {stats.data.returned === 1 ? 'item' : 'items'} returned to {stats.data.returned === 1 ? 'its owner' : 'their owners'}
            </p>
          )}
          </div>
          <aside className="hidden rounded-2xl border border-line bg-paper p-6 lg:block" aria-label="Why use the hub">
            <p className="text-sm font-bold uppercase tracking-wide text-muted">Why use the hub</p>
            <ul className="mt-4 space-y-4">
              {[
                ['No account needed', 'Post in two minutes. You get a private link to manage your post.'],
                ['Your contacts stay private', 'Phone numbers and emails are never shown. The team connects you.'],
                ['Owners prove it’s theirs', 'A hidden detail and an ID check at handover stop false claims.'],
                ['Shared with AFIT News', 'Approved posts reach the whole campus.'],
              ].map(([t, d]) => (
                <li key={t} className="flex gap-3">
                  <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-found" aria-hidden="true" />
                  <span><span className="block font-semibold">{t}</span><span className="text-[15px] text-ink-soft">{d}</span></span>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4">
        <section className="pt-10" aria-labelledby="found-heading">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <h2 id="found-heading" className="text-2xl font-extrabold tracking-tight">Recently found</h2>
              <p className="text-[15px] text-muted">Is one of these yours? Open it and tap “This is mine”.</p>
            </div>
            <Link to="/browse?kind=found" className="hidden shrink-0 items-center gap-1 font-semibold text-brand sm:inline-flex">See all <ArrowRight className="h-4 w-4" /></Link>
          </div>
          {found.loading ? <PageLoader /> : found.error ? <p className="text-danger">{found.error}</p> : found.data && found.data.items.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">{found.data.items.map((i) => <ListingCard key={i.id} item={i} />)}</div>
          ) : <p className="rounded-2xl border border-dashed border-line bg-white p-6 text-muted">No found items posted yet.</p>}
          <Link to="/browse?kind=found" className="mt-4 inline-flex items-center gap-1 font-semibold text-brand sm:hidden">See all found items <ArrowRight className="h-4 w-4" /></Link>
        </section>

        <section className="pt-12" aria-labelledby="lost-heading">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <h2 id="lost-heading" className="text-2xl font-extrabold tracking-tight">People are looking for</h2>
              <p className="text-[15px] text-muted">Seen one of these? Tap “I found this” to tell the owner.</p>
            </div>
            <Link to="/browse?kind=lost" className="hidden shrink-0 items-center gap-1 font-semibold text-brand sm:inline-flex">See all <ArrowRight className="h-4 w-4" /></Link>
          </div>
          {lost.data && lost.data.items.length > 0
            ? <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">{lost.data.items.map((i) => <ListingCard key={i.id} item={i} />)}</div>
            : !lost.loading && <p className="rounded-2xl border border-dashed border-line bg-white p-6 text-muted">No lost items posted yet.</p>}
        </section>

        <section className="pt-14" aria-labelledby="how-heading">
          <h2 id="how-heading" className="text-2xl font-extrabold tracking-tight">How it works</h2>
          <ol className="mt-5 grid gap-4 sm:grid-cols-3">
            {[
              { Icon: Smartphone, t: 'Post in two minutes', d: 'Describe the item and where it was. Add a photo if you have one. You get a reference code and a private link.' },
              { Icon: ShieldCheck, t: 'We check every post', d: 'A moderator approves each post before it goes live. Your phone number and email are never shown.' },
              { Icon: HandHeart, t: 'Safe handover', d: 'The owner proves it is theirs with a detail only they know, then collects it in person with their ID.' },
            ].map(({ Icon, t, d }, i) => (
              <li key={t} className="rounded-2xl border border-line bg-white p-5">
                <div className="mb-3 flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                  <span className="text-sm font-bold text-muted">Step {i + 1}</span>
                </div>
                <p className="font-bold">{t}</p>
                <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">{d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-12 rounded-2xl bg-ink p-6 text-white sm:p-8">
          <h2 className="text-xl font-bold">Stay safe</h2>
          <ul className="mt-3 grid gap-2 text-[15px] text-white/85 sm:grid-cols-3">
            <li>Never pay anyone to get your item back.</li>
            <li>Meet in a busy public place on campus.</li>
            <li>Owners show their student or staff ID at handover.</li>
          </ul>
          <p className="mt-5 text-sm text-white/60">{PARTNER_NOTICE}</p>
        </section>
      </div>
    </>
  );
}
