import { AlertTriangle, ArrowLeft, Camera, EyeOff, Lock, MapPin, UserCheck, Wrench } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { Card, EmptyState } from '@/components/ui/Misc';
import { PageLoader } from '@/components/ui/Spinner';
import { api, type AdminIssue, type IssueCategory, type IssueStatus, type IssueUrgency } from '@/lib/api';
import { usePublicConfig } from '@/lib/config-context';
import { formatDateTime, timeAgo } from '@/lib/format';
import { useAsync } from '@/lib/hooks';
import { compressImage } from '@/lib/image';
import { ISSUE_CATEGORY, ISSUE_STATUS, ISSUE_URGENCY, IssueStatusBadge, UrgencyBadge } from '@/lib/issues';
import { AdminHeader, useStaff } from './AdminApp';
import { DevicePanel } from './Blocking';
import { StatCard } from './shared';

const canRun = (role: string) => role === 'admin' || role === 'maintenance';

function waited(hours: number) { return hours >= 48 ? `${Math.floor(hours / 24)} days` : `${hours} hours`; }

/** Issues still waiting for a first response for too long. The maintenance team also gets these by email each morning. */
export function OverdueIssues() {
  const { data } = useAsync(() => api.admin.overdueIssues(), []);
  if (!data?.length) return null;
  return (
    <Alert tone="warning" className="mb-5" title={`${data.length} campus issue${data.length === 1 ? ' is' : 's are'} still waiting for a first response`}>
      <p>Even a quick “under review” tells the reporter someone has seen it.</p>
      <ul className="mt-2 space-y-1">
        {data.slice(0, 5).map((i) => (
          <li key={i.id}>
            <Link to={`/admin/issues/${i.id}`} className="font-semibold underline">{i.urgency === 'critical' ? 'Critical: ' : ''}{i.title}</Link>
            <span className="text-sm"> ({i.ref_code}), waiting {waited(i.hours_waiting)}</span>
          </li>
        ))}
        {data.length > 5 && <li className="text-sm">…and {data.length - 5} more.</li>}
      </ul>
    </Alert>
  );
}

export function IssuesAdminPage() {
  const me = useStaff();
  const { config } = usePublicConfig();
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') as 'open' | 'resolved' | 'all') || 'open';
  const urgency = (params.get('urgency') as IssueUrgency) || '';
  const category = (params.get('category') as IssueCategory) || '';
  const location_id = Number(params.get('location')) || '';
  const q = params.get('q') ?? '';
  const group = params.get('group') === 'place';
  const list = useAsync(() => api.admin.listIssues({ status, urgency, category, location_id, q }), [status, urgency, category, location_id, q]);
  const stats = useAsync(() => api.admin.stats(), []);
  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); };
  const critical = (list.data ?? []).filter((i) => i.urgency === 'critical' && !['resolved', 'closed', 'duplicate'].includes(i.status));
  const groups = useMemo(() => {
    const m = new Map<string, AdminIssue[]>();
    for (const i of list.data ?? []) { const k = i.location ?? 'Elsewhere'; m.set(k, [...(m.get(k) ?? []), i]); }
    return [...m].sort((a, b) => b[1].length - a[1].length);
  }, [list.data]);
  const is = stats.data?.issues;

  return (
    <>
      <AdminHeader title="Campus issues" intro="Maintenance reports from students and staff. Update the status as work moves along; reporters who left an email are told about progress." />
      {is && !is.enabled && (
        <Alert tone="warning" className="mb-5" title="Campus Issues is switched off">
          The public cannot see or report issues yet. {me.role === 'admin' ? <>Turn it on in <Link to="/admin/settings" className="font-semibold underline">Settings</Link> once AFIT approves it.</> : 'The main administrator can turn it on once AFIT approves it.'}
        </Alert>
      )}
      <OverdueIssues />
      {critical.length > 0 && (
        <div className="mb-5 space-y-2" role="alert">
          {critical.map((i) => (
            <Link key={i.id} to={`/admin/issues/${i.id}`} className="flex items-center gap-3 rounded-2xl border-2 border-danger/60 bg-danger-soft p-4">
              <AlertTriangle className="h-5 w-5 shrink-0 text-danger" aria-hidden="true" />
              <span className="flex-1"><strong className="text-danger">Critical:</strong> {i.title} <span className="text-sm text-muted">({i.location ?? 'campus'}, {timeAgo(i.created_at)})</span></span>
              <IssueStatusBadge status={i.status} />
            </Link>
          ))}
        </div>
      )}
      {is && (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-6">
          <StatCard label="Open" value={is.open} />
          <StatCard label="New, not reviewed" value={is.new} tone={is.new ? 'warn' : 'neutral'} />
          <StatCard label="Critical open" value={is.critical_open} tone={is.critical_open ? 'warn' : 'neutral'} />
          <StatCard label="Resolved" value={is.resolved} tone="good" />
          <StatCard label="Hours to first response" value={is.avg_hours_to_first_response ?? '–'} />
          <StatCard label="Days to fix" value={is.avg_days_to_resolve ?? '–'} />
        </div>
      )}
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Show">
        {([['open', 'Open'], ['resolved', 'Resolved'], ['all', 'All']] as const).map(([v, l]) => (
          <button key={v} role="tab" aria-selected={status === v} onClick={() => set('status', v === 'open' ? '' : v)}
            className={`min-h-9 rounded-full px-4 text-sm font-semibold ${status === v ? 'bg-ink text-on-solid' : 'border border-line bg-surface text-ink-soft'}`}>{l}</button>
        ))}
        <button onClick={() => set('group', group ? '' : 'place')} aria-pressed={group}
          className={`ml-auto min-h-9 rounded-full px-4 text-sm font-semibold ${group ? 'bg-brand-soft text-brand-dark' : 'border border-line bg-surface text-ink-soft'}`}>
          <MapPin className="mr-1 inline h-4 w-4" aria-hidden="true" />Group by place
        </button>
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <TextField label="Search" placeholder="Title or IS-1234" defaultValue={q} onKeyDown={(e) => { if (e.key === 'Enter') set('q', (e.target as HTMLInputElement).value.trim()); }} />
        <SelectField label="Urgency" value={urgency} onChange={(e) => set('urgency', e.target.value)}>
          <option value="">Any urgency</option>
          {Object.entries(ISSUE_URGENCY).map(([k, u]) => <option key={k} value={k}>{u.label}</option>)}
        </SelectField>
        <SelectField label="Kind" value={category} onChange={(e) => set('category', e.target.value)}>
          <option value="">All kinds</option>
          {Object.entries(ISSUE_CATEGORY).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
        </SelectField>
        <SelectField label="Place" value={location_id} onChange={(e) => set('location', e.target.value)}>
          <option value="">Anywhere</option>
          {config?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </SelectField>
      </div>
      {list.loading ? <PageLoader /> : list.error ? <Alert tone="error">{list.error}</Alert> : !list.data?.length ? (
        <EmptyState icon={<Wrench className="h-6 w-6" />} title="No issues here">Nothing matches these filters.</EmptyState>
      ) : group ? (
        <div className="space-y-6">
          {groups.map(([place, items]) => (
            <section key={place}>
              <h2 className="mb-2 flex items-center gap-2 font-bold"><MapPin className="h-4 w-4 text-brand" aria-hidden="true" />{place}<span className="text-sm font-normal text-muted">{items.length}</span></h2>
              <IssueTable items={items} />
            </section>
          ))}
        </div>
      ) : <IssueTable items={list.data} />}
    </>
  );
}

function IssueTable({ items }: { items: AdminIssue[] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="border-b border-line text-muted"><tr>
          <th className="p-3 font-semibold">Issue</th><th className="p-3 font-semibold">Place</th><th className="p-3 font-semibold">Urgency</th>
          <th className="p-3 font-semibold">Status</th><th className="p-3 font-semibold">Assigned</th><th className="p-3 font-semibold">Reported</th>
        </tr></thead>
        <tbody className="divide-y divide-line">
          {items.map((i) => {
            const C = ISSUE_CATEGORY[i.category];
            return (
              <tr key={i.id} className={i.hidden ? 'opacity-60' : ''}>
                <td className="p-3">
                  <Link to={`/admin/issues/${i.id}`} className="flex items-center gap-2 font-semibold hover:text-brand">
                    <C.Icon className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />{i.title}
                  </Link>
                  <span className="font-mono text-xs text-muted">{i.ref_code}{i.hidden ? ' · hidden' : ''}</span>
                </td>
                <td className="p-3">{i.location ?? i.location_detail ?? '–'}</td>
                <td className="p-3"><UrgencyBadge urgency={i.urgency} /></td>
                <td className="p-3"><IssueStatusBadge status={i.status} /></td>
                <td className="p-3">{i.assigned_name ?? <span className="text-muted">Nobody</span>}</td>
                <td className="p-3 whitespace-nowrap">{timeAgo(i.created_at)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function IssueAdminDetailPage() {
  const { id = '' } = useParams();
  const me = useStaff();
  const [n, setN] = useState(0);
  const { data: issue, loading, error } = useAsync(() => api.admin.getIssue(id), [id, n]);
  const team = useAsync(() => (canRun(me.role) ? api.admin.listAssignable() : Promise.resolve([])), []);
  const [status, setStatus] = useState<IssueStatus | ''>('');
  const [note, setNote] = useState('');
  const [internal, setInternal] = useState('');
  const [dup, setDup] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const files = useRef<HTMLInputElement>(null);

  async function act(name: string, fn: () => Promise<void>, ok: string) {
    setBusy(name); setMsg(null);
    try { await fn(); setMsg({ tone: 'success', text: ok }); setN((x) => x + 1); }
    catch (e) { setMsg({ tone: 'error', text: (e as Error).message }); } finally { setBusy(''); }
  }

  if (loading && !issue) return <PageLoader />;
  if (error || !issue) return <Alert tone="error">{error ?? 'Issue not found'}</Alert>;
  const C = ISSUE_CATEGORY[issue.category];
  const run = canRun(me.role);

  return (
    <>
      <Link to="/admin/issues" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand"><ArrowLeft className="h-4 w-4" />All campus issues</Link>
      <AdminHeader title={issue.title} intro={<span className="font-mono">{issue.ref_code}</span>} />
      {msg && <Alert tone={msg.tone} className="mb-4">{msg.text}</Alert>}
      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-5">
          <Card className="p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm text-muted"><C.Icon className="h-4 w-4 text-brand" aria-hidden="true" />{C.label}</span>
              <IssueStatusBadge status={issue.status} /><UrgencyBadge urgency={issue.urgency} />
              {issue.hidden && <span className="rounded-md bg-neutral-soft px-2 py-0.5 text-[12px] font-bold text-muted">Hidden from the public</span>}
            </div>
            <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed">{issue.description}</p>
            <dl className="mt-4 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
              <dt className="text-muted">Place</dt><dd>{[issue.location, issue.location_detail].filter(Boolean).join(', ') || '–'}</dd>
              <dt className="text-muted">Reported</dt><dd>{formatDateTime(issue.created_at)}</dd>
              <dt className="text-muted">First response</dt><dd>{issue.first_response_at ? formatDateTime(issue.first_response_at) : 'Not yet'}</dd>
              <dt className="text-muted">Resolved</dt><dd>{issue.resolved_at ? formatDateTime(issue.resolved_at) : '–'}</dd>
              <dt className="text-muted">Assigned to</dt><dd>{issue.assigned_name ?? 'Nobody'}</dd>
              {issue.duplicate_of_ref && <><dt className="text-muted">Duplicate of</dt><dd className="font-mono">{issue.duplicate_of_ref}</dd></>}
              <dt className="text-muted">Reporter</dt>
              <dd>{!issue.private ? <span className="text-muted">Visible to the maintenance team only</span> : issue.private.anonymous ? 'Anonymous' :
                [issue.private.contact_name, issue.private.contact_email, issue.private.contact_phone].filter(Boolean).join(', ')}</dd>
            </dl>
            <DevicePanel type="issue" id={issue.id} refCode={issue.ref_code} />
          </Card>

          {issue.media.length > 0 && (
            <Card className="p-5">
              <h2 className="mb-3 font-bold">Photos and video</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {issue.media.map((m, i) => (
                  <figure key={i}>
                    {m.kind === 'video'
                      ? (m.url ? <video src={m.url} controls className="aspect-video w-full rounded-lg bg-black" /> : <div className="flex aspect-video items-center justify-center rounded-lg bg-raised text-sm text-muted">Video (not stored in demo)</div>)
                      : <a href={m.url} target="_blank" rel="noopener noreferrer"><img src={m.url} alt={`Issue ${m.kind} ${i + 1}`} className="aspect-square w-full rounded-lg object-cover" /></a>}
                    <figcaption className="mt-1 text-xs text-muted">{m.kind === 'evidence' ? 'Resolution evidence' : 'From the reporter'}</figcaption>
                  </figure>
                ))}
              </div>
            </Card>
          )}

          <Card className="p-5">
            <h2 className="mb-4 font-bold">Timeline</h2>
            <ol className="space-y-4">
              {issue.updates.map((u, i) => (
                <li key={u.id ?? i} className={`rounded-xl p-3 ${u.is_internal ? 'border border-dashed border-line bg-raised' : 'bg-paper'}`}>
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    {u.status && <IssueStatusBadge status={u.status} />}
                    {u.is_internal && <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted"><Lock className="h-3 w-3" aria-hidden="true" />Team only</span>}
                    <span className="text-muted">{formatDateTime(u.created_at)}{u.actor_name ? `, ${u.actor_name}` : ''}</span>
                  </p>
                  {u.note && <p className="mt-1.5 text-[15px]">{u.note}</p>}
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-5">
          {run && (
            <>
              <Card className="space-y-4 p-5">
                <h2 className="font-bold">Update the status</h2>
                <SelectField label="New status" value={status || issue.status} onChange={(e) => setStatus(e.target.value as IssueStatus)}>
                  {Object.entries(ISSUE_STATUS).filter(([k]) => k !== 'duplicate').map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
                </SelectField>
                <TextArea label="Public note" optional rows={2} maxLength={1000} hint="Shown on the public timeline, and emailed to the reporter for big steps." value={note} onChange={(e) => setNote(e.target.value)} />
                <Button loading={busy === 'status'} disabled={!status || status === issue.status}
                  onClick={() => act('status', () => api.admin.issueAction({ action: 'set_status', issueId: issue.id, status: status as IssueStatus, note: note.trim() || undefined }), 'Status updated').then(() => { setNote(''); setStatus(''); })}>
                  Update status
                </Button>
              </Card>
              <Card className="space-y-4 p-5">
                <h2 className="font-bold">Assign and prioritise</h2>
                <SelectField label="Assigned to" value={issue.assigned_to ?? ''} onChange={(e) => act('assign', () => api.admin.issueAction({ action: 'assign', issueId: issue.id, userId: e.target.value || null }), e.target.value ? 'Assigned' : 'Unassigned')}>
                  <option value="">Nobody</option>
                  {team.data?.map((t) => <option key={t.user_id} value={t.user_id}>{t.full_name}</option>)}
                </SelectField>
                <SelectField label="Urgency" value={issue.urgency} onChange={(e) => act('urgency', () => api.admin.issueAction({ action: 'set_urgency', issueId: issue.id, urgency: e.target.value as IssueUrgency }), 'Urgency changed')}>
                  {Object.entries(ISSUE_URGENCY).map(([k, u]) => <option key={k} value={k}>{u.label}</option>)}
                </SelectField>
              </Card>
              <Card className="space-y-3 p-5">
                <h2 className="font-bold">Internal note</h2>
                <TextArea label="Note for the team" rows={2} maxLength={1000} hint="Never shown publicly." value={internal} onChange={(e) => setInternal(e.target.value)} />
                <Button variant="secondary" loading={busy === 'note'} disabled={internal.trim().length < 2}
                  onClick={() => act('note', () => api.admin.issueAction({ action: 'note', issueId: issue.id, note: internal.trim() }), 'Note added').then(() => setInternal(''))}>Add note</Button>
              </Card>
              <Card className="space-y-3 p-5">
                <h2 className="font-bold">Resolution evidence</h2>
                <p className="text-sm text-muted">Photos of the finished repair. Seen by the team only.</p>
                <input ref={files} type="file" accept="image/*" multiple className="sr-only" onChange={async (e) => {
                  const picked = Array.from(e.target.files ?? []).slice(0, 4);
                  e.target.value = '';
                  if (!picked.length) return;
                  const small = await Promise.all(picked.map(async (f) => { const b = await compressImage(f); return new File([b], f.name.replace(/\.\w+$/, '.jpg'), { type: b.type || 'image/jpeg' }); }));
                  await act('evidence', () => api.admin.addIssueEvidence(issue.id, small), 'Evidence added');
                }} />
                <Button variant="secondary" loading={busy === 'evidence'} onClick={() => files.current?.click()} icon={<Camera className="h-4 w-4" />}>Add photos</Button>
              </Card>
              <Card className="space-y-3 p-5">
                <h2 className="font-bold">Already reported?</h2>
                <TextField label="Original reference" placeholder="IS-1234" value={dup} onChange={(e) => setDup(e.target.value)} />
                <Button variant="secondary" loading={busy === 'dup'} disabled={!/^IS-\d{4}$/i.test(dup.trim())}
                  onClick={() => act('dup', () => api.admin.issueAction({ action: 'mark_duplicate', issueId: issue.id, duplicateOf: dup.trim().toUpperCase() }), 'Marked as a duplicate')}>Mark as duplicate</Button>
              </Card>
            </>
          )}
          <Card className="space-y-3 p-5">
            <h2 className="font-bold">Visibility</h2>
            <p className="text-sm text-muted">Hide spam or abusive reports from the public list. The team still sees them.</p>
            <Button variant="secondary" loading={busy === 'hide'} icon={issue.hidden ? <UserCheck className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              onClick={() => act('hide', () => api.admin.issueAction({ action: 'hide', issueId: issue.id, hidden: !issue.hidden }), issue.hidden ? 'Shown again' : 'Hidden')}>
              {issue.hidden ? 'Show to the public' : 'Hide from the public'}
            </Button>
          </Card>
        </div>
      </div>
    </>
  );
}
