import { ArrowRight, ScanLine, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { EmptyState } from '@/components/ui/Misc';
import { PageLoader } from '@/components/ui/Spinner';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { useAsync } from '@/lib/hooks';
import { illustrationFor } from '@/lib/illustration';
import { AdminHeader } from './AdminApp';

/** Strong lost/found pairs among live posts: worth a nudge to both people. */
export function MatchesAdminPage() {
  const { data, loading, error } = useAsync(() => api.getMatchPairs(50), []);
  return (
    <>
      <AdminHeader title="Possible matches" intro="Live lost and found posts that look like the same item. Owners who asked for alerts were emailed automatically. Check each pair and nudge people if they haven’t claimed yet." />
      {loading ? <PageLoader /> : error ? <Alert tone="error">{error}</Alert> : !data?.length ? (
        <EmptyState icon={<Sparkles className="h-6 w-6" />} title="No strong matches right now">New pairs appear here as posts go live.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {data.map((p) => (
            <li key={`${p.lost_ref}-${p.found_ref}`} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-surface p-4">
              <img src={p.found_photo ?? illustrationFor(p.category_slug)} alt="" className="h-14 w-14 rounded-lg object-cover" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  <Link to={`/item/${p.lost_ref}`} target="_blank" className="text-lost hover:underline">{p.lost_ref} {p.lost_title}</Link>
                  <ArrowRight className="h-4 w-4 text-muted" aria-label="may be" />
                  <Link to={`/item/${p.found_ref}`} target="_blank" className="text-found hover:underline">{p.found_ref} {p.found_title}</Link>
                </p>
                <p className="mt-0.5 text-sm text-muted">{p.location ?? 'Campus'}</p>
              </div>
              <span className={`rounded-md px-2.5 py-1 text-sm font-bold ${p.score >= 100 ? 'bg-found-soft text-found' : 'bg-brand-soft text-brand-dark'}`}>{p.score} points</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Recent QR tag scans across all tags. Finders' contact details are not shown here; they go to the owner by email. */
export function TagScansPage() {
  const { data, loading, error } = useAsync(() => api.admin.listTagScans(), []);
  return (
    <>
      <AdminHeader title="QR scans" intro="Every time a finder scanned a tag and messaged its owner. Use it to spot misuse; owners deal with scans themselves." />
      {loading ? <PageLoader /> : error ? <Alert tone="error">{error}</Alert> : !data?.length ? (
        <EmptyState icon={<ScanLine className="h-6 w-6" />} title="No scans yet">When someone scans a sticker, it shows up here.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line text-muted"><tr><th className="p-3 font-semibold">When</th><th className="p-3 font-semibold">Tag</th><th className="p-3 font-semibold">Where found</th><th className="p-3 font-semibold">Message</th></tr></thead>
            <tbody className="divide-y divide-line">
              {data.map((s, i) => (
                <tr key={i}><td className="p-3 whitespace-nowrap">{timeAgo(s.created_at)}</td><td className="p-3"><span className="font-mono">{s.code}</span><span className="block text-muted">{s.label}</span></td>
                  <td className="p-3">{s.place ?? '–'}</td><td className="p-3 text-ink-soft">{s.message ?? '–'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
