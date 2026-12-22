import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Alert } from '@/components/ui/Alert';
import { Card } from '@/components/ui/Misc';
import { PageLoader } from '@/components/ui/Spinner';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useAsync } from '@/lib/hooks';
import { useThemeColors } from '@/lib/theme';
import { AdminHeader, useStaff } from './AdminApp';
import { StatCard } from './shared';

export function Overview() {
  const c = useThemeColors(['line', 'brand', 'found', 'muted', 'surface', 'ink']);
  const me = useStaff();
  const { data: s, loading, error } = useAsync(() => api.admin.stats(), []);
  if (loading) return <PageLoader />;
  if (error || !s) return <Alert tone="error">{error ?? 'Could not load statistics'}</Alert>;
  const st = s.by_status;
  const weekly = s.weekly.map((w) => ({ ...w, label: formatDate(w.week).replace(/ \d{4}$/, '') }));
  return (
    <>
      <AdminHeader title={`Welcome, ${me.full_name.split(' ')[0]}`} intro="What needs your attention today." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Posts to review" value={st.pending ?? 0} tone={(st.pending ?? 0) > 0 ? 'warn' : 'neutral'} to="/admin/reports?status=pending" />
        <StatCard label="Claims to check" value={s.pending_claims} tone={s.pending_claims > 0 ? 'warn' : 'neutral'} to="/admin/claims" />
        <StatCard label="Flagged posts" value={s.open_flags + (st.hidden ?? 0)} tone={s.open_flags + (st.hidden ?? 0) > 0 ? 'warn' : 'neutral'} to="/admin/flagged" />
        <StatCard label="Expiring this week" value={s.expiring_soon} to="/admin/expiring" />
        <StatCard label="Open posts" value={(st.approved ?? 0) + (st.claimed ?? 0) + (st.under_review ?? 0) + (st.handover_arranged ?? 0)} />
        <StatCard label="Handovers arranged" value={st.handover_arranged ?? 0} to="/admin/reports?status=handover_arranged" />
        <StatCard label="Items returned" value={s.returned_total} tone="good" to="/admin/handovers" />
        <StatCard label="Average days to return" value={s.avg_days_to_return ?? '–'} />
      </div>
      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-3 font-bold">Reported and returned, last 8 weeks</h2>
          <div className="h-64" role="img" aria-label="Bar chart of items reported and returned each week">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekly} margin={{ left: -20, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={c.line} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: c.muted }} tickLine={false} stroke={c.line} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: c.muted }} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: c.line, opacity: 0.4 }} contentStyle={{ background: c.surface, border: `1px solid ${c.line}`, borderRadius: 8, color: c.ink }} />
                <Legend wrapperStyle={{ fontSize: 13 }} />
                <Bar dataKey="reported" name="Reported" fill={c.brand} radius={[4, 4, 0, 0]} />
                <Bar dataKey="returned" name="Returned" fill={c.found} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-4">
          <h2 className="mb-3 font-bold">Most common categories</h2>
          <ul className="space-y-2">
            {s.by_category.slice(0, 6).map((c) => {
              const max = s.by_category[0]?.count || 1;
              return (
                <li key={c.name} className="grid grid-cols-[9rem_1fr_2rem] items-center gap-3 text-sm">
                  <span className="truncate">{c.name}</span>
                  <span className="h-2.5 rounded-full bg-paper"><span className="block h-full rounded-full bg-brand" style={{ width: `${(c.count / max) * 100}%` }} /></span>
                  <span className="text-right font-semibold tabular-nums">{c.count}</span>
                </li>
              );
            })}
            {!s.by_category.length && <p className="text-sm text-muted">No posts yet.</p>}
          </ul>
          <h2 className="mb-3 mt-6 font-bold">Busiest places</h2>
          <ul className="space-y-1.5 text-sm">
            {s.by_location.slice(0, 5).map((l) => <li key={l.name} className="flex justify-between"><span>{l.name}</span><span className="font-semibold tabular-nums">{l.count}</span></li>)}
            {!s.by_location.length && <p className="text-muted">No posts yet.</p>}
          </ul>
        </Card>
      </div>
    </>
  );
}
