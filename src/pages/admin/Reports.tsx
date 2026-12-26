import { ArrowLeft, Download, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ACTIVE_STATUSES, FLAG_REASON_LABELS, ID_TYPES, ID_TYPE_LABELS, OCCURRED_TIME_LABELS, STATUS_LABELS,
  looksLikeContactInfo, type IdType, type LfStatus, type OccurredTime,
} from '@shared/logic.ts';
import type { AdminAction } from '@shared/schemas.ts';
import { Alert } from '@/components/ui/Alert';
import { KindBadge, Pill, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox, SelectField, TextArea, TextField } from '@/components/ui/Field';
import { Card, Dl } from '@/components/ui/Misc';
import { ConfirmModal, Modal } from '@/components/ui/Modal';
import { PageLoader } from '@/components/ui/Spinner';
import { api, type AdminReportDetail, type Kind } from '@/lib/api';
import { formatDate, formatDateTime, timeAgo } from '@/lib/format';
import { useAsync } from '@/lib/hooks';
import { AdminHeader, useStaff } from './AdminApp';
import { ClaimCard } from './Claims';
import { ReportTable, download, toCsv } from './shared';
import { DevicePanel } from './Blocking';

const TABS: (LfStatus | 'all')[] = ['pending', 'approved', 'claimed', 'under_review', 'handover_arranged', 'hidden', 'returned', 'rejected', 'expired', 'closed', 'all'];

export function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') as LfStatus | 'all') ?? 'pending';
  const kind = (params.get('kind') as Kind) || undefined;
  const qParam = params.get('q') ?? '';
  const [q, setQ] = useState(qParam);
  const [page, setPage] = useState(0);
  const { data, loading, error } = useAsync(() => api.admin.listReports({ status, kind, q: qParam, page }), [status, kind, qParam, page]);
  const [exporting, setExporting] = useState(false);

  function set(k: string, v: string) {
    const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); setPage(0);
  }
  async function exportCsv() {
    setExporting(true);
    try {
      const all = [];
      for (let p = 0; p < 40; p++) {
        const r = await api.admin.listReports({ status, kind, q: qParam, page: p });
        all.push(...r.items);
        if (all.length >= r.total || !r.items.length) break;
      }
      // Public fields only: contact details are deliberately left out of exports.
      download(`posts-${status}-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(all.map((r) => ({
        reference: r.ref_code, kind: r.kind, status: r.status, title: r.title, category: r.category, place: r.location,
        place_detail: r.location_detail, date: r.occurred_on, posted: r.created_at, approved: r.approved_at, returned: r.returned_at,
      }))));
    } finally { setExporting(false); }
  }

  return (
    <>
      <AdminHeader title="Posts" intro="Approve new posts and manage everything that has been reported."
        actions={<Button variant="secondary" size="sm" loading={exporting} onClick={exportCsv} icon={<Download className="h-4 w-4" />}>Export CSV</Button>} />
      <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button key={t} onClick={() => set('status', t === 'pending' ? '' : t)}
            className={`min-h-9 shrink-0 rounded-full px-3 text-sm font-semibold ${status === t ? 'bg-ink text-on-solid' : 'border border-line bg-surface text-ink-soft'}`}>
            {t === 'all' ? 'All' : t === 'pending' ? 'To review' : STATUS_LABELS[t]}
          </button>
        ))}
      </div>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); set('q', q.trim()); }} className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search or enter LF- code" aria-label="Search posts"
            className="min-h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-[15px]" />
        </div>
        <select value={kind ?? ''} onChange={(e) => set('kind', e.target.value)} aria-label="Lost or found" className="min-h-10 rounded-lg border border-line bg-surface px-3 text-[15px]">
          <option value="">Lost and found</option><option value="lost">Lost only</option><option value="found">Found only</option>
        </select>
        <Button type="submit" size="sm">Search</Button>
      </form>
      {loading ? <PageLoader /> : error ? <Alert tone="error">{error}</Alert> : data && (
        <>
          <p className="mb-2 text-sm text-muted">{data.total} post{data.total === 1 ? '' : 's'}</p>
          <ReportTable rows={data.items} empty={status === 'pending' ? 'Nothing waiting for review. Nice work.' : 'No posts here.'} />
          {data.total > 25 && (
            <div className="mt-4 flex items-center justify-center gap-2">
              <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <span className="text-sm text-muted">Page {page + 1} of {Math.ceil(data.total / 25)}</span>
              <Button size="sm" variant="secondary" disabled={(page + 1) * 25 >= data.total} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          )}
        </>
      )}
    </>
  );
}

type Dialog = null | 'reject' | 'hide' | 'close' | 'delete' | 'edit' | 'handover';

export function ReportDetailPage() {
  const { id = '' } = useParams();
  const me = useStaff();
  const navigate = useNavigate();
  const { data: r, loading, error, reload } = useAsync(() => api.admin.getReport(id), [id]);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  async function act(a: AdminAction, success: string, after?: () => void) {
    setBusy(true); setMsg(null);
    try { await api.admin.action(a); setDialog(null); setMsg({ tone: 'success', text: success }); after ? after() : reload(); }
    catch (e) { setMsg({ tone: 'error', text: (e as Error).message }); }
    finally { setBusy(false); }
  }

  if (loading && !r) return <PageLoader />;
  if (error || !r) return <Alert tone="error">{error ?? 'Not found'}</Alert>;
  const canHandover = me.role === 'admin' || me.can_record_handover;
  const contactInText = looksLikeContactInfo(`${r.title} ${r.description}`);

  return (
    <>
      <Link to="/admin/reports" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand"><ArrowLeft className="h-4 w-4" />All posts</Link>
      <div className="flex flex-wrap items-center gap-2"><KindBadge kind={r.kind} /><StatusBadge status={r.status} /><span className="text-sm text-muted">{r.ref_code} · posted {timeAgo(r.created_at)}</span></div>
      <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight">{r.title}</h1>
      {msg && <Alert tone={msg.tone} className="mt-4">{msg.text}</Alert>}
      {contactInText && <Alert tone="warning" className="mt-4">The public text may contain a phone number or email. Edit it before approving.</Alert>}

      <div className="mt-4 flex flex-wrap gap-2">
        {['pending', 'rejected', 'expired'].includes(r.status) && <Button loading={busy} onClick={() => act({ action: 'approve_report', reportId: r.id }, 'Approved. The post is now live.')}>Approve and publish</Button>}
        {['pending', 'hidden', 'approved'].includes(r.status) && <Button variant="secondary" onClick={() => setDialog('reject')}>Reject</Button>}
        {r.status === 'hidden' && <Button variant="secondary" loading={busy} onClick={() => act({ action: 'restore_report', reportId: r.id }, 'Restored and reports cleared.')}>Restore</Button>}
        {r.status !== 'hidden' && !['rejected', 'closed', 'returned'].includes(r.status) && <Button variant="secondary" onClick={() => setDialog('hide')}>Hide</Button>}
        {canHandover && ACTIVE_STATUSES.includes(r.status) && <Button variant="found" onClick={() => setDialog('handover')}>Record handover</Button>}
        <Button variant="secondary" onClick={() => setDialog('edit')}>Edit public text</Button>
        {!['closed', 'returned'].includes(r.status) && <Button variant="ghost" onClick={() => setDialog('close')}>Close</Button>}
        {me.role === 'admin' && <Button variant="ghost" className="text-danger hover:bg-danger-soft" onClick={() => setDialog('delete')}>Delete</Button>}
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-1 font-bold">Public details</h2>
          <p className="mb-2 whitespace-pre-line text-[15px]">{r.description}</p>
          <Dl items={[
            ['Category', <>{r.category}{r.category_sensitive && <Pill tone="danger">photos private</Pill>}</>],
            ['Place', [r.location, r.location_detail].filter(Boolean).join(', ')],
            ['Date', `${formatDate(r.occurred_on)}${r.occurred_time ? `, ${OCCURRED_TIME_LABELS[r.occurred_time as OccurredTime]?.toLowerCase() ?? ''}` : ''}`],
            ['Colour', r.colour], ['Brand', r.brand],
            ['Approved', formatDateTime(r.approved_at)], ['Expires', formatDate(r.expires_at)], ['Returned', formatDateTime(r.returned_at)],
            ['Rejection reason', r.rejection_reason],
          ]} />
        </Card>
        <Card className="p-4">
          <h2 className="mb-1 font-bold">Private details <span className="text-sm font-normal text-muted">(staff only)</span></h2>
          {r.private ? (
            <Dl items={[
              ['Name', r.private.contact_name], ['Email', r.private.contact_email], ['Phone', r.private.contact_phone],
              ['Prefers', r.private.preferred_contact], ['Hidden detail', r.private.hidden_detail],
              [r.kind === 'lost' ? 'Identifying marks' : 'Other details', r.private.private_details],
            ]} />
          ) : <p className="text-sm text-muted">Personal details have been removed under the retention policy.</p>}
          <DevicePanel type="report" id={r.id} refCode={r.ref_code} />
        </Card>
      </div>

      {r.photos.length > 0 && (
        <Card className="mt-4 p-4">
          <h2 className="mb-3 font-bold">Photos</h2>
          <div className="flex flex-wrap gap-3">
            {r.photos.map((p, i) => (
              <a key={i} href={p.url} target="_blank" rel="noreferrer" className="relative block">
                <img src={p.url} alt={`Photo ${i + 1}`} className="h-32 w-32 rounded-xl object-cover" />
                <span className="absolute bottom-1.5 left-1.5"><Pill tone={p.public ? 'brand' : 'neutral'}>{p.public ? 'Public' : 'Private'}</Pill></span>
              </a>
            ))}
          </div>
        </Card>
      )}

      <section className="mt-6">
        <h2 className="mb-3 text-lg font-bold">{r.kind === 'found' ? 'Claims' : 'People who say they found it'} ({r.claims.length})</h2>
        {r.claims.length === 0 ? <p className="text-sm text-muted">None yet.</p> : (
          <div className="space-y-3">
            {r.claims.map((c) => <ClaimCard key={c.id} claim={{ ...c, report: { ref_code: r.ref_code, title: r.title, kind: r.kind, status: r.status, hidden_detail: r.private?.hidden_detail ?? null, private_details: r.private?.private_details ?? null } }} onDone={reload} hideReport
              onOpen={() => r.status === 'claimed' && api.admin.action({ action: 'mark_under_review', reportId: r.id }).catch(() => undefined)} />)}
          </div>
        )}
      </section>

      {r.flags.length > 0 && (
        <section className="mt-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Reports from visitors ({r.flags.filter((f) => !f.resolved_at).length} open)</h2>
            {r.flags.some((f) => !f.resolved_at) && <Button size="sm" variant="secondary" loading={busy} onClick={() => act({ action: 'resolve_flags', reportId: r.id }, 'Reports marked as dealt with.')}>Mark as dealt with</Button>}
          </div>
          <Card className="divide-y divide-line">
            {r.flags.map((f) => (
              <div key={f.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
                <Pill tone={f.resolved_at ? 'neutral' : 'danger'}>{FLAG_REASON_LABELS[f.reason]}</Pill>
                <span className="flex-1">{f.details}</span><span className="text-muted">{timeAgo(f.created_at)}</span>
              </div>
            ))}
          </Card>
        </section>
      )}

      {r.handovers.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-3 text-lg font-bold">Handover</h2>
          {r.handovers.map((h) => (
            <Card key={h.id} className="px-4"><Dl items={[
              ['Handed to', h.handed_to_name], ['ID checked', ID_TYPE_LABELS[h.id_type]], ['Where', h.place],
              ['When', formatDateTime(h.handed_over_at)], ['Recorded by', h.recorded_by_name], ['Notes', h.notes],
            ]} /></Card>
          ))}
        </section>
      )}

      <ReasonModal open={dialog === 'reject'} title="Reject this post" label="Reason (sent to the person who posted)" required busy={busy} onClose={() => setDialog(null)}
        confirm="Reject" onSubmit={(reason) => act({ action: 'reject_report', reportId: r.id, reason }, 'Rejected. The person has been told why.')} />
      <ReasonModal open={dialog === 'hide'} title="Hide this post" label="Internal note" busy={busy} onClose={() => setDialog(null)}
        confirm="Hide" onSubmit={(reason) => act({ action: 'hide_report', reportId: r.id, reason: reason || undefined }, 'Hidden from the public.')} />
      <ReasonModal open={dialog === 'close'} title="Close this post" label="Internal note" busy={busy} onClose={() => setDialog(null)}
        confirm="Close post" onSubmit={(reason) => act({ action: 'close_report', reportId: r.id, reason: reason || undefined }, 'Closed.')} />
      <ConfirmModal open={dialog === 'delete'} onClose={() => setDialog(null)} danger loading={busy} confirmLabel="Delete post" title="Delete this post?"
        body="It will be removed from the site, its photos deleted and it will no longer appear in the dashboard. This cannot be undone."
        onConfirm={() => act({ action: 'delete_report', reportId: r.id }, 'Deleted.', () => navigate('/admin/reports'))} />
      <EditModal open={dialog === 'edit'} report={r} busy={busy} onClose={() => setDialog(null)}
        onSubmit={(fields) => act({ action: 'edit_report', reportId: r.id, fields }, 'Public text updated.')} />
      <HandoverModal open={dialog === 'handover'} report={r} busy={busy} onClose={() => setDialog(null)}
        onSubmit={(h) => act({ action: 'record_handover', reportId: r.id, ...h }, 'Handover recorded. The post is marked as returned.')} />
    </>
  );
}

function ReasonModal({ open, title, label, required, busy, confirm, onClose, onSubmit }:
  { open: boolean; title: string; label: string; required?: boolean; busy: boolean; confirm: string; onClose: () => void; onSubmit: (v: string) => void }) {
  const [v, setV] = useState('');
  const [err, setErr] = useState('');
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <form onSubmit={(e) => { e.preventDefault(); if (required && v.trim().length < 5) { setErr('Write a short reason'); return; } onSubmit(v.trim()); }} className="space-y-4">
        <TextArea label={label} rows={3} maxLength={500} value={v} onChange={(e) => { setV(e.target.value); setErr(''); }} error={err} optional={!required} />
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>{confirm}</Button></div>
      </form>
    </Modal>
  );
}

function EditModal({ open, report, busy, onClose, onSubmit }: { open: boolean; report: AdminReportDetail; busy: boolean; onClose: () => void; onSubmit: (f: { title: string; description: string; colour?: string; brand?: string; location_detail?: string }) => void }) {
  const [f, setF] = useState({ title: report.title, description: report.description, colour: report.colour ?? '', brand: report.brand ?? '', location_detail: report.location_detail ?? '' });
  return (
    <Modal open={open} onClose={onClose} title="Edit public text" wide>
      <form onSubmit={(e) => { e.preventDefault(); onSubmit({ ...f, colour: f.colour || undefined, brand: f.brand || undefined, location_detail: f.location_detail || undefined }); }} className="space-y-4">
        <p className="text-sm text-muted">Use this to remove personal information or fix mistakes. The change is logged.</p>
        <TextField label="Item name" maxLength={80} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <TextArea label="Public description" maxLength={1000} rows={5} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Colour" optional value={f.colour} onChange={(e) => setF({ ...f, colour: e.target.value })} />
          <TextField label="Brand" optional value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} />
          <TextField label="Place detail" optional value={f.location_detail} onChange={(e) => setF({ ...f, location_detail: e.target.value })} />
        </div>
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>Save</Button></div>
      </form>
    </Modal>
  );
}

function localNow(): string {
  const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
}

function HandoverModal({ open, report, busy, onClose, onSubmit }: {
  open: boolean; report: AdminReportDetail; busy: boolean; onClose: () => void;
  onSubmit: (h: { claimId: string | null; handed_to_name: string; id_checked: true; id_type: IdType; place: string; handed_over_at: string; notes?: string }) => void;
}) {
  const approved = report.claims.filter((c) => c.status === 'approved');
  const [claimId, setClaimId] = useState(approved[0]?.id ?? '');
  const [name, setName] = useState(approved[0]?.claimant_name ?? '');
  const [idType, setIdType] = useState<IdType>('student_id');
  const [checked, setChecked] = useState(false);
  const [place, setPlace] = useState('');
  const [when, setWhen] = useState(localNow());
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (name.trim().length < 2) errs.name = 'Enter the name of the person who collected it';
    if (place.trim().length < 2) errs.place = 'Where did the handover happen?';
    if (!checked) errs.checked = 'You must check their ID before handing over';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    onSubmit({ claimId: claimId || null, handed_to_name: name.trim(), id_checked: true, id_type: idType, place: place.trim(), handed_over_at: new Date(when).toISOString(), notes: notes.trim() || undefined });
  }

  return (
    <Modal open={open} onClose={onClose} title="Record the handover">
      <form onSubmit={submit} noValidate className="space-y-4">
        {approved.length > 0 && (
          <SelectField label="Approved claim" value={claimId} onChange={(e) => { setClaimId(e.target.value); setName(approved.find((c) => c.id === e.target.value)?.claimant_name ?? ''); }}>
            {approved.map((c) => <option key={c.id} value={c.id}>{c.ref_code} – {c.claimant_name}</option>)}
            <option value="">Someone else</option>
          </SelectField>
        )}
        <TextField label="Handed to" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
        <SelectField label="ID shown" hint="Never write down the ID number." value={idType} onChange={(e) => setIdType(e.target.value as IdType)}>
          {ID_TYPES.map((t) => <option key={t} value={t}>{ID_TYPE_LABELS[t]}</option>)}
        </SelectField>
        <Checkbox checked={checked} onChange={setChecked} error={errors.checked} label="I saw their ID and the name matches the person collecting." />
        <TextField label="Where" placeholder="For example: in front of the library" value={place} onChange={(e) => setPlace(e.target.value)} error={errors.place} />
        <TextField label="When" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        <TextArea label="Notes" optional rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" variant="found" loading={busy}>Mark as returned</Button></div>
      </form>
    </Modal>
  );
}

