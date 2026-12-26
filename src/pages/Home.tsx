import {
  ArrowRight, BookOpen, EyeOff, HandHeart, HeartHandshake, IdCard, ImageDown, KeyRound, PackageSearch, QrCode, Search,
  ShieldCheck, Sparkles, Wrench,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ClaimBoard } from '@/components/ClaimBoard';
import { ListingCard } from '@/components/ListingCard';
import { ReturnedStamp } from '@/components/ReturnedStamp';
import { LinkButton } from '@/components/ui/Button';
import { api, type PublicReport } from '@/lib/api';
import { isDemo } from '@/lib/config';
import { usePublicConfig } from '@/lib/config-context';
import { useAsync, useDocumentTitle } from '@/lib/hooks';
import { illustrationFor } from '@/lib/illustration';
import { StickerImage } from './Tags';

const features = [
  { Icon: Sparkles, t: 'Instant matches', d: 'Describe what you lost and the hub checks every found item at once. Nothing yet? You get an email the moment one appears.', to: '/report/lost', cta: 'Check possible matches' },
  { Icon: QrCode, t: 'QR tags for your things', d: 'A free sticker for your calculator or ID holder. A finder scans it and you get an email, with no numbers shared.', to: '/tags', cta: 'Create a free QR tag' },
  { Icon: ImageDown, t: 'Share to WhatsApp', d: 'Every post becomes a status-sized picture with a QR code. One tap sends it to your class groups.', to: '/browse', cta: 'Browse items' },
];

const privacy = [
  { Icon: EyeOff, t: 'Your number stays hidden', d: 'Phone numbers and emails are never shown. They are shared only once a claim is confirmed.' },
  { Icon: KeyRound, t: 'Owners prove it', d: 'Finders keep one detail secret. Whoever claims must describe it before anything happens.' },
  { Icon: IdCard, t: 'ID cards stay private', d: 'Photos of ID and bank cards are never published. The team handles them directly.' },
  { Icon: ShieldCheck, t: 'Checked by people', d: 'A moderator reviews every post and every claim. No account or password needed.' },
];

const daysBetween = (a: string, b: string) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000));

function story(r: PublicReport) {
  const days = r.returned_at ? daysBetween(r.created_at, r.returned_at) : null;
  const where = r.location ? ` at ${r.location}` : '';
  const when = days === null ? '' : days === 0 ? ' the same day' : days === 1 ? ' the next day' : ` in ${days} days`;
  return r.kind === 'found'
    ? `“${r.title}” was found${where} and posted on the hub. Its owner proved it was theirs and collected it${when}.`
    : `“${r.title}” was lost${where}. An honest finder saw the post, and it was back with its owner${when}.`;
}

export function Home() {
  useDocumentTitle('');
  const navigate = useNavigate();
  const { config } = usePublicConfig();
  const issues = config?.settings.issues_enabled === true;
  const [q, setQ] = useState('');
  const stats = useAsync(() => api.getStats(), []);
  const found = useAsync(() => api.listReports({ kind: 'found', pageSize: 3 }), []);
  const lost = useAsync(() => api.listReports({ kind: 'lost', pageSize: 3 }), []);
  const returned = useAsync(() => api.listReports({ status: 'returned', pageSize: 3, sort: 'updated' }), []);
  const pairs = useAsync(() => api.getMatchPairs(3), []);

  function search(e: FormEvent) {
    e.preventDefault();
    navigate(`/browse${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`);
  }

  const s = stats.data;
  const numbers = s ? [
    [s.active, 'Open reports'], [s.found_total, 'Items found'], [s.returned, 'Items returned'],
    [s.active_locations, 'Active campus locations'], [s.returned + s.tag_recoveries, 'People helped'], [s.resolved, 'Reports resolved'],
  ] as const : null;

  return (
    <>
      <section className="border-b border-line">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-12 pt-10 sm:pb-16 sm:pt-16 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
          <div>
            <h1 className="text-[40px] font-extrabold leading-[1.02] tracking-[-0.02em] sm:text-[58px]">Lost something on campus? Start here.</h1>
            <p className="mt-5 max-w-[34rem] text-[17px] leading-relaxed text-ink-soft sm:text-lg">
              Report it, find possible matches, and get it back safely while your personal information stays protected.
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
            <nav aria-label="More ways in" className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[15px] font-semibold">
              <Link to="/browse" className="inline-flex items-center gap-1.5 text-ink-soft hover:text-brand"><Search className="h-4 w-4" aria-hidden="true" />Browse items</Link>
              <Link to="/tags" className="inline-flex items-center gap-1.5 text-ink-soft hover:text-brand"><QrCode className="h-4 w-4" aria-hidden="true" />Create a QR tag</Link>
              {issues && <Link to="/report/issue" className="inline-flex items-center gap-1.5 text-ink-soft hover:text-brand"><Wrench className="h-4 w-4" aria-hidden="true" />Report a campus issue</Link>}
              <Link to="/how-it-works" className="inline-flex items-center gap-1.5 text-ink-soft hover:text-brand"><BookOpen className="h-4 w-4" aria-hidden="true" />See how it works</Link>
            </nav>
          </div>
          <ClaimBoard />
        </div>
      </section>

      {numbers && (
        <section aria-labelledby="activity-heading" className="border-b border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-8">
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="activity-heading" className="text-lg font-bold">Campus activity</h2>
              {isDemo
                ? <p className="rounded-md bg-pending-soft px-2.5 py-1 text-[13px] font-semibold text-pending">Sample data. Real numbers appear once the hub goes live.</p>
                : <p className="text-[13px] text-muted">Live from the hub</p>}
            </div>
            <dl className="grid grid-cols-2 gap-y-6 sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-line">
              {numbers.map(([n, label]) => (
                <div key={label} className="flex flex-col-reverse lg:px-5 lg:first:pl-0">
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="text-[32px] font-extrabold leading-tight tabular-nums">{n}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      )}

      <div className="mx-auto max-w-6xl px-4">
        <section className="pt-14" aria-labelledby="features-heading">
          <h2 id="features-heading" className="text-[26px] font-extrabold tracking-tight">Three ways the hub gets your things back</h2>
          <ul className="mt-6 grid sm:grid-cols-3 sm:divide-x sm:divide-line">
            {features.map(({ Icon, t, d, to, cta }) => (
              <li key={t} className="border-t border-line py-5 first:border-t-0 first:pt-0 sm:border-t-0 sm:px-6 sm:py-0 sm:first:pl-0 sm:last:pr-0">
                <Icon className="h-7 w-7 text-brand" aria-hidden="true" />
                <h3 className="mt-3 text-lg font-bold">{t}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-ink-soft">{d}</p>
                <Link to={to} className="mt-3 inline-block font-semibold text-brand hover:underline">{cta}</Link>
              </li>
            ))}
          </ul>
        </section>

        <ItemsSection id="found" title="Recently found" sub="Is one of these yours? Open it and tap “This is mine”." more="/browse?kind=found" moreLabel="See all found items"
          state={found} empty={<>Nothing has been handed in yet. Found something? <Link to="/report/found" className="font-semibold text-brand">Post it here</Link>.</>} />

        {pairs.data && pairs.data.length > 0 && (
          <section className="pt-16" aria-labelledby="pairs-heading">
            <div className="mb-5 flex items-end justify-between gap-4">
              <div>
                <h2 id="pairs-heading" className="text-[26px] font-extrabold tracking-tight">Strong possible matches</h2>
                <p className="mt-1 text-[15px] text-muted">A lost post and a found post that look like the same item. If one is yours, open it.</p>
              </div>
              <Link to="/browse?matched=1" className="hidden shrink-0 font-semibold text-brand hover:underline sm:inline">Check possible matches</Link>
            </div>
            <ul className="grid gap-3 lg:grid-cols-3">
              {pairs.data.map((p) => (
                <li key={`${p.lost_ref}${p.found_ref}`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
                  <img src={p.found_photo ?? illustrationFor(p.category_slug)} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
                  <div className="min-w-0 flex-1 text-[15px]">
                    <Link to={`/item/${p.lost_ref}`} className="block truncate font-semibold text-lost hover:underline">Lost: {p.lost_title}</Link>
                    <Link to={`/item/${p.found_ref}`} className="block truncate font-semibold text-found hover:underline">Found: {p.found_title}</Link>
                    <span className="text-[13px] text-muted">{p.location ?? 'On campus'}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <ItemsSection id="lost" title="Still looking" sub="Seen one of these? Open it and tap “I found this”." more="/browse?kind=lost" moreLabel="See all lost items"
          state={lost} empty={<>No one is looking for anything right now.</>} />

        {returned.data && returned.data.items.length > 0 && (
          <section className="pt-16" aria-labelledby="returned-heading">
            <div className="mb-5 flex items-end justify-between gap-4">
              <div>
                <h2 id="returned-heading" className="text-[26px] font-extrabold tracking-tight">Recently returned</h2>
                <p className="mt-1 text-[15px] text-muted">Real recoveries, told without names.</p>
              </div>
              <Link to="/browse?status=returned" className="hidden shrink-0 font-semibold text-brand hover:underline sm:inline">View recovery stories</Link>
            </div>
            <ul className="grid gap-4 lg:grid-cols-3">
              {returned.data.items.map((r) => (
                <li key={r.id}>
                  <Link to={`/item/${r.ref_code}`} className="flex h-full gap-4 rounded-2xl border border-line bg-surface p-4 hover:border-handover/60">
                    <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl">
                      <img src={r.photos[0] ?? illustrationFor(r.category_slug)} alt="" className="h-full w-full object-cover" />
                      <ReturnedStamp size="sm" />
                    </span>
                    <span className="text-[15px] leading-relaxed text-ink-soft">{story(r)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <section aria-labelledby="tag-heading" className="mt-20 border-y border-line bg-surface">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 md:grid-cols-[280px_1fr] md:gap-16">
          <Link to="/tags" className="mx-auto block w-56 rotate-[-4deg] md:w-full" aria-label="Make your own QR tag">
            <StickerImage code="TG-K7M3QX" target={`${location.origin}/tags`} className="w-full drop-shadow-[0_30px_40px_rgb(0_0_0/0.45)]" />
          </Link>
          <div>
            <h2 id="tag-heading" className="text-[30px] font-extrabold leading-tight tracking-tight sm:text-[36px]">Tag your things before you lose them</h2>
            <p className="mt-3 max-w-xl text-[17px] leading-relaxed text-ink-soft">
              Print a free QR sticker for your calculator, ID holder, laptop or keys. Whoever finds it scans the code with their camera, tells you where it is, and you get an email. Neither of you shares a phone number.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <LinkButton to="/tags" size="lg" icon={<QrCode className="h-5 w-5" />}>Create a free QR tag</LinkButton>
              <span className="text-sm text-muted">Download a PDF sheet and print it anywhere.</span>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4">
        <section className="grid gap-10 pt-16 lg:grid-cols-[1.3fr_1fr]" aria-labelledby="privacy-heading">
          <div>
            <h2 id="privacy-heading" className="text-[26px] font-extrabold tracking-tight">How your privacy is protected</h2>
            <ul className="mt-6 grid gap-6 sm:grid-cols-2">
              {privacy.map(({ Icon, t, d }) => (
                <li key={t} className="flex gap-3">
                  <Icon className="mt-0.5 h-6 w-6 shrink-0 text-found" aria-hidden="true" />
                  <span><span className="block font-bold">{t}</span><span className="text-[15px] leading-relaxed text-ink-soft">{d}</span></span>
                </li>
              ))}
            </ul>
            <Link to="/safety" className="mt-6 inline-flex items-center gap-1.5 font-semibold text-brand hover:underline">See how your privacy is protected<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
          </div>
          <div className="rounded-2xl border border-line bg-raised p-6">
            <HeartHandshake className="h-8 w-8 text-brand" aria-hidden="true" />
            <h2 className="mt-3 text-xl font-extrabold">Why honesty matters here</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
              Every claim is checked against a detail only the real owner knows, and every handover needs an ID. A false claim gets nowhere, and repeat offenders are blocked. Honest reports are what get things home, and the next lost item could be yours.
            </p>
          </div>
        </section>

        <section aria-labelledby="help-heading" className="mt-16 rounded-3xl bg-board px-6 py-10 text-center sm:px-10 sm:py-14">
          <h2 id="help-heading" className="mx-auto max-w-2xl text-[28px] font-extrabold leading-tight tracking-tight text-[#e9eff8] sm:text-[36px]">Found something today? Someone is looking for it.</h2>
          <p className="mx-auto mt-3 max-w-xl text-[16px] text-[#c2cee0]">It takes two minutes to post, and you never have to share your number.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <LinkButton to="/report/found" variant="found" size="lg" icon={<HandHeart className="h-5 w-5" />}>Help return an item</LinkButton>
            <Link to="/how-it-works" className="inline-flex min-h-12 items-center rounded-lg border border-white/20 px-5 font-semibold text-[#e9eff8] hover:bg-white/5">See how it works</Link>
          </div>
        </section>
      </div>
    </>
  );
}

function ItemsSection({ id, title, sub, more, moreLabel, state, empty }: {
  id: string; title: string; sub: string; more: string; moreLabel: string;
  state: { data: { items: PublicReport[] } | null; loading: boolean; error: string | null }; empty: React.ReactNode;
}) {
  return (
    <section className="pt-16" aria-labelledby={`${id}-heading`}>
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 id={`${id}-heading`} className="text-[26px] font-extrabold tracking-tight">{title}</h2>
          <p className="mt-1 text-[15px] text-muted">{sub}</p>
        </div>
        <Link to={more} className="hidden shrink-0 font-semibold text-brand hover:underline sm:inline">{moreLabel}</Link>
      </div>
      {state.loading ? (
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3" aria-hidden="true">
          {[0, 1, 2].map((i) => <div key={i} className="h-36 animate-pulse rounded-xl border border-line bg-surface sm:h-72" />)}
        </div>
      ) : state.data && state.data.items.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">{state.data.items.map((i) => <ListingCard key={i.id} item={i} />)}</div>
      ) : <p className="rounded-xl border border-dashed border-line p-6 text-muted">{state.error ? 'Could not load items right now.' : empty}</p>}
      <Link to={more} className="mt-4 inline-block font-semibold text-brand sm:hidden">{moreLabel}</Link>
    </section>
  );
}
