import { Alert } from '@/components/ui/Alert';
import { EmptyState } from '@/components/ui/Misc';
import { PageLoader } from '@/components/ui/Spinner';
import { Link } from 'react-router-dom';
import { ID_TYPE_LABELS } from '@shared/logic.ts';
import { api } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/format';
import { useAsync } from '@/lib/hooks';
import { AdminHeader } from './AdminApp';
import { ReportTable } from './shared';

export function FlaggedPage() {
  const { data, loading, error } = useAsync(() => api.admin.listFlagged(), []);
  return (
    <>
      <AdminHeader title="Flagged posts" intro="Posts reported by visitors. Posts with several reports are hidden automatically until you check them." />
      {loading ? <PageLoader /> : error ? <Alert tone="error">{error}</Alert> : <ReportTable rows={data ?? []} empty="No flagged posts." />}
    </>
  );
}

export function ExpiringPage() {
  const { data, loading, error } = useAsync(() => api.admin.listExpiring(), []);
  return (
    <>
      <AdminHeader title="Expiring this week" intro="These posts close soon. The person who posted gets a reminder email and can renew from their private link." />
      {loading ? <PageLoader /> : error ? <Alert tone="error">{error}</Alert>
        : <ReportTable rows={data ?? []} empty="Nothing expires in the next 7 days." extra={(r) => <span>expires {formatDate(r.expires_at)}</span>} />}
    </>
  );
}

export function HandoversPage() {
  const { data, loading, error } = useAsync(() => api.admin.listHandovers(), []);
  return (
    <>
      <AdminHeader title="Handovers" intro="Every item returned through the hub, with who checked the ID." />
      {loading ? <PageLoader /> : error ? <Alert tone="error">{error}</Alert> : !data?.length ? <EmptyState title="No handovers recorded yet" /> : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line bg-paper text-xs uppercase tracking-wide text-muted">
              <tr><th className="p-3">When</th><th className="p-3">Item</th><th className="p-3">Handed to</th><th className="p-3">ID checked</th><th className="p-3">Where</th><th className="p-3">Recorded by</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.map((h) => (
                <tr key={h.id}>
                  <td className="p-3 whitespace-nowrap">{formatDateTime(h.handed_over_at)}</td>
                  <td className="p-3"><Link to={`/admin/reports/${h.report_id}`} className="font-semibold text-brand">{h.report_title} ({h.report_ref})</Link></td>
                  <td className="p-3">{h.handed_to_name}</td>
                  <td className="p-3">{ID_TYPE_LABELS[h.id_type]}</td>
                  <td className="p-3">{h.place}</td>
                  <td className="p-3">{h.recorded_by_name ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
