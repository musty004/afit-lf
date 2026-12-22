import { Link } from 'react-router-dom';
import { KindBadge, Pill, StatusBadge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/Misc';
import type { AdminReportRow } from '@/lib/api';
import { formatDate, timeAgo } from '@/lib/format';

export function ReportTable({ rows, empty, extra }: { rows: AdminReportRow[]; empty: string; extra?: (r: AdminReportRow) => React.ReactNode }) {
  if (!rows.length) return <EmptyState title={empty} />;
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.id}>
            <Link to={`/admin/reports/${r.id}`} className="flex flex-col gap-1.5 p-4 hover:bg-paper sm:flex-row sm:items-center sm:gap-4">
              <div className="flex shrink-0 items-center gap-2 sm:w-44"><KindBadge kind={r.kind} /><StatusBadge status={r.status} /></div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{r.title}</p>
                <p className="truncate text-sm text-muted">{r.ref_code} · {r.category} · {r.location ?? r.location_detail ?? 'No place'} · {formatDate(r.occurred_on)}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2 text-sm text-muted">
                {(r.open_flags ?? 0) > 0 && <Pill tone="danger">{r.open_flags} report{r.open_flags === 1 ? '' : 's'}</Pill>}
                {extra?.(r)}
                <span>{timeAgo(r.created_at)}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StatCard({ label, value, tone = 'neutral', to }: { label: string; value: number | string; tone?: 'neutral' | 'warn' | 'good'; to?: string }) {
  const color = tone === 'warn' ? 'text-pending' : tone === 'good' ? 'text-found' : 'text-ink';
  const inner = (
    <>
      <p className="text-sm font-semibold text-muted">{label}</p>
      <p className={`mt-1 text-3xl font-extrabold tabular-nums ${color}`}>{value}</p>
    </>
  );
  const cls = 'block rounded-2xl border border-line bg-surface p-4';
  return to ? <Link to={to} className={`${cls} hover:border-brand/40`}>{inner}</Link> : <div className={cls}>{inner}</div>;
}

export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    // Prevent spreadsheet formula injection.
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}
