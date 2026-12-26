import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Alert } from '@/components/ui/Alert';
import { Card } from '@/components/ui/Misc';
import { PageLoader } from '@/components/ui/Spinner';
import { api, type IssueCategory } from '@/lib/api';
import { ISSUE_CATEGORY } from '@/lib/issues';
import { formatDate } from '@/lib/format';
import { useAsync } from '@/lib/hooks';
import { useThemeColors } from '@/lib/theme';
import { AdminHeader, useStaff } from './AdminApp';
import { StatCard } from './shared';
import { OverdueIssues } from './IssuesAdmin';

export function Overview() {
  const c = useThemeColors(['line', 'brand', 'found', 'muted', 'surface', 'ink']);
  const me = useStaff();
  const { data: s, loading, error } = useAsync(() => api.admin.stats(), []);
  if (loading) return <PageLoader />;
  if (error || !s) return <Alert tone="error">{error ?? 'Could not load statistics'}</Alert>;
  const st = s.by_status;
  const weekly = s.weekly.map((w) => ({ ...w, label: formatDate(w.week).replace(/ \d{4}$/, '') }));
  const mod = me.role === 'admin' || me.role === 'moderator';
  const maint = s.issues.enabled && me.role !== 'moderator';
  const link = (to: string) => (mod ? to : undefined);
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return (
    <>
      <AdminHeader title={`${hello}, ${me.full_name.split(' ')[0]}`}
        intro={me.role === 'analyst' ? 'Numbers and trends only. Nothing here identifies anyone.' : me.role === 'maintenance' ? 'Campus issues first, then how the hub is doing.' : 'What needs your attention today.'} />
      {mod && (
        <section aria-label="Needs attention" className="mb-8">
          <h2 className="mb-3 text-lg font-bold">Needs attention</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatCard label="Posts to review" value={st.pending ?? 0} tone={(st.pending ?? 0) > 0 ? 'warn' : 'neutral'} to="/admin/reports?status=pending" />
            <StatCard label="Claims to check" value={s.pending_claims} tone={s.pending_claims > 0 ? 'warn' : 'neutral'} to="/admin/claims" />
            <StatCard label="Flagged posts" value={s.open_flags + (st.hidden ?? 0)} tone={s.open_flags + (st.hidden ?? 0) > 0 ? 'warn' : 'neutral'} to="/admin/flagged" />
            <StatCard label="Expiring this week" value={s.expiring_soon} to="/admin/expiring" />
            <StatCard label="Strong possible matches" value={s.strong_matches} tone={s.strong_matches > 0 ? 'good' : 'neutral'} to="/admin/matches" />
          </div>
        </section>
      )}
      {maint && (
        <section aria-label="Maintenance" className="mb-8">
          <h2 className="mb-3 text-lg font-bold">Campus issues</h2>
          {me.role !== 'analyst' && <OverdueIssues />}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <StatCard label="Open" value={s.issues.open} to={me.role !== 'analyst' ? '/admin/issues' : undefined} />
            <StatCard label="New, not reviewed" value={s.issues.new} tone={s.issues.new ? 'warn' : 'neutral'} to={me.role !== 'analyst' ? '/admin/issues' : undefined} />
            <StatCard label="Critical open" value={s.issues.critical_open} tone={s.issues.critical_open ? 'warn' : 'neutral'} to={me.role !== 'analyst' ? '/admin/issues?urgency=critical' : undefined} />
            <StatCard label="Resolved" value={s.issues.resolved} tone="good" />
            <StatCard label="Hours to first response" value={s.issues.avg_hours_to_first_response ?? '–'} />
            <StatCard label="Days to fix" value={s.issues.avg_days_to_resolve ?? '–'} />
          </div>
        </section>
      )}
      <section aria-label="Recovery" className="mb-2">
        <h2 className="mb-3 text-lg font-bold">Lost and found</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Open posts" value={(st.approved ?? 0) + (st.claimed ?? 0) + (st.under_review ?? 0) + (st.handover_arranged ?? 0)} to={link('/admin/reports?status=approved')} />
          <StatCard label="Items returned" value={s.returned_total} tone="good" to={link('/admin/handovers')} />
          <StatCard label="Average days to return" value={s.avg_days_to_return ?? '–'} />
          <StatCard label="Approval rate" value={s.approval_rate === null ? '–' : `${s.approval_rate}%`} />
          <StatCard label="Handovers recorded" value={s.handovers_total} to={link('/admin/handovers')} />
          <StatCard label="QR tags made" value={s.tags_total} to={link('/admin/tags')} />
          <StatCard label="QR scans this week" value={s.tag_scans_week} to={link('/admin/scans')} />
          <StatCard label="Got back by QR tag" value={s.tag_recoveries} tone={s.tag_recoveries ? 'good' : 'neutral'} />
        </div>
      </section>
      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-3 font-bold">Reported and returned, last 12 weeks</h2>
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
      {s.issues.enabled && s.issues.by_category.length > 0 && (
        <Card className="mt-4 p-4">
          <h2 className="mb-3 font-bold">Campus issues by kind</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {s.issues.by_category.map((x) => {
              const max = s.issues.by_category[0]?.count || 1;
              const label = ISSUE_CATEGORY[x.name as IssueCategory]?.label ?? x.name;
              return (
                <li key={x.name} className="grid grid-cols-[10rem_1fr_2rem] items-center gap-3 text-sm">
                  <span className="truncate">{label}</span>
                  <span className="h-2.5 rounded-full bg-paper"><span className="block h-full rounded-full bg-handover" style={{ width: `${(x.count / max) * 100}%` }} /></span>
                  <span className="text-right font-semibold tabular-nums">{x.count}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}
