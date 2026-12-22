import { ExternalLink, Printer } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { EmptyState } from '@/components/ui/Misc';
import { PageLoader } from '@/components/ui/Spinner';
import { api } from '@/lib/api';
import { usePublicConfig } from '@/lib/config-context';
import { formatDate, timeAgo } from '@/lib/format';
import { useAsync } from '@/lib/hooks';
import { AdminHeader, useStaff } from './AdminApp';

export function TagsAdminPage() {
  const me = useStaff();
  const [n, setN] = useState(0);
  const { data, loading, error } = useAsync(() => api.admin.listTags(), [n]);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');

  async function toggle(id: string, active: boolean) {
    setBusy(id); setMsg('');
    try { await api.admin.setTagActive(id, active); setN((x) => x + 1); } catch (e) { setMsg((e as Error).message); } finally { setBusy(''); }
  }

  return (
    <>
      <AdminHeader title="QR tags" intro="Stickers students made for their things. Owners manage their own tags. Switch one off if its name or note is abusive." />
      {msg && <Alert tone="error" className="mb-4">{msg}</Alert>}
      {loading ? <PageLoader /> : error ? <Alert tone="error">{error}</Alert> : !data?.length ? <EmptyState title="No tags yet">Share the QR tags page so students can make one.</EmptyState> : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-line text-muted"><tr>
              <th className="p-3 font-semibold">Code</th><th className="p-3 font-semibold">Item</th><th className="p-3 font-semibold">Owner</th>
              <th className="p-3 font-semibold">Scans</th><th className="p-3 font-semibold">Made</th><th className="p-3 font-semibold">Status</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {data.map((t) => (
                <tr key={t.id}>
                  <td className="p-3 font-mono">{t.code}</td>
                  <td className="p-3 font-semibold">{t.label}</td>
                  <td className="p-3">{t.owner_name}<span className="block text-muted">{t.owner_email}</span></td>
                  <td className="p-3">{t.scan_count}{t.last_scanned_at && <span className="block text-muted">last {timeAgo(t.last_scanned_at)}</span>}</td>
                  <td className="p-3">{formatDate(t.created_at)}</td>
                  <td className="p-3">
                    {me.role === 'admin' ? (
                      <button disabled={busy === t.id} onClick={() => toggle(t.id, !t.is_active)}
                        className={`rounded-md px-2.5 py-1 text-[13px] font-semibold ${t.is_active ? 'bg-found-soft text-found' : 'bg-neutral-soft text-muted'}`}>
                        {t.is_active ? 'On, tap to switch off' : 'Off, tap to switch on'}
                      </button>
                    ) : <span>{t.is_active ? 'On' : 'Off'}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function PostersAdminPage() {
  const { config } = usePublicConfig();
  return (
    <>
      <AdminHeader title="Drop-point posters" intro="Print an A4 poster for each busy place. Scanning it opens the found-item form with that place already filled in, so posts arrive with the right location." />
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {config?.locations.map((l) => (
          <li key={l.id}>
            <Link to={`/poster?location=${l.id}`} target="_blank" className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4 font-semibold hover:border-brand">
              <span className="flex items-center gap-2"><Printer className="h-4 w-4 text-brand" aria-hidden="true" />{l.name}</span>
              <ExternalLink className="h-4 w-4 text-muted" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
