import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Pill } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox, SelectField, TextArea, TextField } from '@/components/ui/Field';
import { Card, EmptyState } from '@/components/ui/Misc';
import { Modal } from '@/components/ui/Modal';
import { PageLoader } from '@/components/ui/Spinner';
import { api, type SettingRow, type StaffMember, type StaffRole } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useAsync } from '@/lib/hooks';
import { AdminHeader, useStaff } from './AdminApp';

export const ROLE_INFO: Record<StaffRole, { label: string; does: string }> = {
  admin: { label: 'Main administrator', does: 'Everything, including settings, the team and the audit log.' },
  moderator: { label: 'Moderator', does: 'Approves posts, checks claims, records handovers. Can hide spam issues.' },
  maintenance: { label: 'Maintenance manager', does: 'Runs Campus Issues: status, assignment, notes and evidence. No lost-and-found contact details.' },
  analyst: { label: 'Read-only analyst', does: 'Sees the dashboard numbers and charts only. No names or contact details.' },
};

export function StaffPage() {
  const me = useStaff();
  const { data, loading, error, reload } = useAsync(() => api.admin.listStaff(), []);
  const [invite, setInvite] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  async function update(s: StaffMember, change: Partial<StaffMember>) {
    setMsg(null);
    try { await api.admin.updateStaff({ user_id: s.user_id, ...change }); reload(); } catch (e) { setMsg({ tone: 'error', text: (e as Error).message }); }
  }

  return (
    <>
      <AdminHeader title="Team" intro="Give each person their own account and the smallest role that fits what they do."
        actions={<Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setInvite(true)}>Invite someone</Button>} />
      {msg && <Alert tone={msg.tone} className="mb-4">{msg.text}</Alert>}
      {loading ? <PageLoader /> : error ? <Alert tone="error">{error}</Alert> : (
        <div className="space-y-3">
          {(data ?? []).map((s) => (
            <Card key={s.user_id} className="p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{s.full_name}</p><span className="text-sm text-muted">{s.email}</span>
                <Pill tone={s.role === 'admin' ? 'brand' : 'neutral'}>{ROLE_INFO[s.role].label}</Pill>
                {!s.is_active && <Pill tone="danger">No access</Pill>}
                {s.user_id === me.user_id && <Pill>You</Pill>}
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <Checkbox id={`h-${s.user_id}`} checked={s.can_record_handover} onChange={(c) => update(s, { can_record_handover: c })} label="Can record handovers" />
                <Checkbox id={`n-${s.user_id}`} checked={s.notify_new_reports} onChange={(c) => update(s, { notify_new_reports: c })} label="Email alerts" />
                {s.user_id !== me.user_id && <Checkbox id={`a-${s.user_id}`} checked={s.is_active} onChange={(c) => update(s, { is_active: c })} label="Has access" />}
              </div>
              {s.user_id !== me.user_id && (
                <div className="mt-3 max-w-xs">
                  <SelectField label="Role" value={s.role} onChange={(e) => update(s, { role: e.target.value as StaffRole })}>
                    {(Object.keys(ROLE_INFO) as StaffRole[]).map((r) => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}
                  </SelectField>
                </div>
              )}
              <p className="mt-2 text-xs text-muted">{ROLE_INFO[s.role].does}</p>
            </Card>
          ))}
        </div>
      )}
      {invite && <InviteModal onClose={() => setInvite(false)} onDone={() => { setInvite(false); setMsg({ tone: 'success', text: 'Invite sent. They will get an email to set a password.' }); reload(); }} />}
    </>
  );
}

function InviteModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState({ email: '', full_name: '', role: 'moderator' as StaffRole, can_record_handover: true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (v.full_name.trim().length < 2 || !/^\S+@\S+\.\S+$/.test(v.email.trim())) { setError('Enter their name and a valid email'); return; }
    setBusy(true); setError('');
    try { await api.admin.inviteStaff({ ...v, email: v.email.trim().toLowerCase(), full_name: v.full_name.trim() }); onDone(); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} title="Invite a team member">
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <TextField label="Full name" value={v.full_name} onChange={(e) => setV({ ...v, full_name: e.target.value })} />
        <TextField label="Email" type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
        <SelectField label="Role" value={v.role} hint={ROLE_INFO[v.role].does} onChange={(e) => setV({ ...v, role: e.target.value as StaffRole })}>
          {(Object.keys(ROLE_INFO) as StaffRole[]).map((r) => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}
        </SelectField>
        <Checkbox checked={v.can_record_handover} onChange={(c) => setV({ ...v, can_record_handover: c })} label="Can record handovers" />
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>Send invite</Button></div>
      </form>
    </Modal>
  );
}

const LABELS: Record<string, string> = {
  site_name: 'Site name', expiry_days: 'Days before posts expire', retention_days: 'Days to keep personal details after a post ends',
  flag_threshold: 'Reports needed to hide a post', max_reports_per_day: 'Posts per device per day', max_claims_per_day: 'Claims per device per day',
  require_found_photo: 'Require a photo for found items', contact_email: 'Public contact email', contact_whatsapp: 'Public WhatsApp number',
  announcement: 'Announcement banner', handover_places: 'Safe handover places (one per line)',
  max_tags_per_day: 'QR tags per device per day', max_tag_scans_per_day: 'Tag messages per device per day',
  match_alert_min_score: 'Match points needed for an email alert', issues_enabled: 'Campus Issues is switched on',
  max_issues_per_day: 'Campus issues per device per day', emergency_contact: 'Emergency contact on the issue form',
  site_paused: 'Show the temporary maintenance page', site_paused_message: 'Maintenance page message',
};
const SWITCHES = ['issues_enabled', 'site_paused'];

export function SettingsPage() {
  const { data, loading, error, reload } = useAsync(() => api.admin.listSettings(), []);
  if (loading) return <PageLoader />;
  if (error || !data) return <Alert tone="error">{error ?? 'Could not load settings'}</Alert>;
  return (
    <>
      <AdminHeader title="Settings" intro="Changes take effect straight away and are recorded in the audit log." />
      <h2 className="mb-3 text-lg font-bold">Big switches</h2>
      <div className="mb-8 grid gap-3 lg:grid-cols-2">
        {data.filter((s) => SWITCHES.includes(s.key)).map((s) => <SwitchCard key={s.key} row={s} onSaved={reload} />)}
      </div>
      <h2 className="mb-3 text-lg font-bold">Everything else</h2>
      <div className="space-y-3">{data.filter((s) => !SWITCHES.includes(s.key)).map((s) => <SettingRowEditor key={s.key} row={s} onSaved={reload} />)}</div>
    </>
  );
}

function SwitchCard({ row, onSaved }: { row: SettingRow; onSaved: () => void }) {
  const on = row.value === true;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const text = row.key === 'issues_enabled'
    ? { title: 'Campus Issues', on: 'Students can report campus problems, and the public issue list is visible.', off: 'Hidden from the public until AFIT formally approves maintenance reporting.' }
    : { title: 'Temporary maintenance page', on: 'The public sees a “back shortly” page. The team dashboard still works.', off: 'The public site is open as normal.' };
  async function flip() {
    setBusy(true); setError('');
    try { await api.admin.saveSetting(row.key, !on); onSaved(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <Card className={`p-5 ${on && row.key === 'site_paused' ? 'border-pending' : ''}`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-bold">{text.title}</p>
          <p className="mt-1 text-sm text-muted">{on ? text.on : text.off}</p>
        </div>
        <button type="button" role="switch" aria-checked={on} aria-label={text.title} disabled={busy} onClick={flip}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-found' : 'bg-line'}`}>
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-[left] ${on ? 'left-6' : 'left-1'}`} />
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </Card>
  );
}

function SettingRowEditor({ row, onSaved }: { row: SettingRow; onSaved: () => void }) {
  const kind = typeof row.value === 'boolean' ? 'bool' : typeof row.value === 'number' ? 'number' : Array.isArray(row.value) ? 'list' : 'text';
  const [v, setV] = useState<string | boolean>(kind === 'bool' ? Boolean(row.value) : kind === 'list' ? (row.value as string[]).join('\n') : String(row.value ?? ''));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function save() {
    setBusy(true); setMsg('');
    let value: unknown = v;
    if (kind === 'number') { value = Number(v); if (!Number.isFinite(value) || (value as number) < 1) { setMsg('Enter a number of 1 or more'); setBusy(false); return; } }
    if (kind === 'list') value = String(v).split('\n').map((x) => x.trim()).filter(Boolean);
    if (kind === 'text') value = String(v).trim();
    try { await api.admin.saveSetting(row.key, value); setMsg('Saved'); onSaved(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-60 flex-1">
          {kind === 'bool' ? <Checkbox checked={Boolean(v)} onChange={(c) => setV(c)} label={<span className="font-semibold">{LABELS[row.key] ?? row.key}</span>} />
            : kind === 'list' ? <TextArea label={LABELS[row.key] ?? row.key} rows={3} value={String(v)} onChange={(e) => setV(e.target.value)} />
            : <TextField label={LABELS[row.key] ?? row.key} type={kind === 'number' ? 'number' : 'text'} value={String(v)} onChange={(e) => setV(e.target.value)} />}
          <p className="mt-1 text-xs text-muted">{row.description}{row.is_public ? ' · visible to the public' : ''}</p>
        </div>
        <Button size="sm" variant="secondary" loading={busy} onClick={save}>Save</Button>
      </div>
      {msg && <p className={`mt-2 text-sm ${msg === 'Saved' ? 'text-found' : 'text-danger'}`}>{msg}</p>}
    </Card>
  );
}

export function AuditPage() {
  const [page, setPage] = useState(0);
  const { data, loading, error } = useAsync(() => api.admin.listAudit(page), [page]);
  return (
    <>
      <AdminHeader title="Audit log" intro="Every action taken by the team." />
      {loading ? <PageLoader /> : error ? <Alert tone="error">{error}</Alert> : !data?.length ? <EmptyState title="No actions recorded yet" /> : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line bg-paper text-xs uppercase tracking-wide text-muted"><tr><th className="p-3">When</th><th className="p-3">Who</th><th className="p-3">Action</th><th className="p-3">What</th></tr></thead>
            <tbody className="divide-y divide-line">
              {data.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap p-3">{formatDateTime(a.created_at)}</td>
                  <td className="p-3">{a.actor_email ?? 'System'}</td>
                  <td className="p-3 font-semibold">{a.action.replace(/_/g, ' ')}</td>
                  <td className="p-3 text-muted">{a.entity}{a.details && 'ref' in a.details ? ` ${String(a.details.ref)}` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-4 flex justify-center gap-2">
        <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Newer</Button>
        <Button size="sm" variant="secondary" disabled={(data?.length ?? 0) < 50} onClick={() => setPage((p) => p + 1)}>Older</Button>
      </div>
    </>
  );
}

export function EmailsPage() {
  const { data, loading, error } = useAsync(() => api.admin.listEmails(), []);
  return (
    <>
      <AdminHeader title="Email log" intro="Emails the hub tried to send. “Skipped” means the email service is not set up yet." />
      {loading ? <PageLoader /> : error ? <Alert tone="error">{error}</Alert> : !data?.length ? <EmptyState title="No emails yet" /> : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {data.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
              <Pill tone={m.status === 'sent' ? 'brand' : m.status === 'failed' ? 'danger' : 'neutral'}>{m.status}</Pill>
              <span className="min-w-0 flex-1 truncate">{m.subject}</span>
              <span className="text-muted">{m.recipient}</span><span className="text-muted">{formatDateTime(m.created_at)}</span>
              {m.error && <p className="w-full text-xs text-danger">{m.error}</p>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
