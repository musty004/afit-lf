import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CLAIM_STATUS_LABELS } from '@shared/logic.ts';
import { Alert } from '@/components/ui/Alert';
import { KindBadge, Pill } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { TextArea } from '@/components/ui/Field';
import { Card, EmptyState } from '@/components/ui/Misc';
import { Modal } from '@/components/ui/Modal';
import { PageLoader } from '@/components/ui/Spinner';
import { api, type AdminClaim } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { useAsync } from '@/lib/hooks';
import { AdminHeader } from './AdminApp';
import { DevicePanel } from './Blocking';

export function ClaimsPage() {
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const { data, loading, error, reload } = useAsync(() => api.admin.listClaims(filter), [filter]);
  return (
    <>
      <AdminHeader title="Claims" intro="Compare each claim with the finder’s hidden detail before connecting anyone." />
      <div className="mb-4 flex gap-1.5">
        {(['open', 'all'] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`min-h-9 rounded-full px-3 text-sm font-semibold ${filter === f ? 'bg-ink text-on-solid' : 'border border-line bg-surface text-ink-soft'}`}>
            {f === 'open' ? 'Waiting for a decision' : 'All claims'}
          </button>
        ))}
      </div>
      {loading ? <PageLoader /> : error ? <Alert tone="error">{error}</Alert> : !data?.length
        ? <EmptyState title={filter === 'open' ? 'No claims waiting' : 'No claims yet'} />
        : <div className="space-y-3">{data.map((c) => <ClaimCard key={c.id} claim={c} onDone={reload} />)}</div>}
    </>
  );
}

export function ClaimCard({ claim: c, onDone, hideReport, onOpen }: { claim: AdminClaim; onDone: () => void; hideReport?: boolean; onOpen?: () => void }) {
  const [dialog, setDialog] = useState<null | 'approve' | 'reject' | 'request_info'>(null);
  const [message, setMessage] = useState('');
  const [note, setNote] = useState(c.admin_note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const open = c.status === 'pending' || c.status === 'info_requested';
  const isClaim = c.kind === 'claim';

  async function decide() {
    if (!dialog) return;
    if (dialog === 'request_info' && message.trim().length < 5) { setError('Write your question'); return; }
    setBusy(true); setError('');
    try {
      await api.admin.action({ action: 'decide_claim', claimId: c.id, decision: dialog, message: message.trim() || undefined, note: note.trim() || undefined });
      setDialog(null); onDone();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  function openDialog(d: typeof dialog) { setDialog(d); setError(''); onOpen?.(); }

  const titles = { approve: isClaim ? 'Approve this claim' : 'Confirm this finder', reject: 'Reject this claim', request_info: 'Ask for more information' };

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Pill tone={open ? 'brand' : 'neutral'}>{CLAIM_STATUS_LABELS[c.status]}</Pill>
        <span className="font-semibold">{c.ref_code}</span>
        <span className="text-muted">{isClaim ? 'Claim' : 'Says they found it'} · {timeAgo(c.created_at)}</span>
        {!hideReport && c.report && (
          <Link to={`/admin/reports/${c.report_id}`} className="ml-auto inline-flex items-center gap-2 font-semibold text-brand">
            <KindBadge kind={c.report.kind} />{c.report.title} ({c.report.ref_code})
          </Link>
        )}
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl bg-paper p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-muted">{isClaim ? 'Their description' : 'What they said'}</p>
          <p className="mt-1 whitespace-pre-line text-[15px]">{c.description}</p>
          {isClaim && <>
            <p className="mt-3 text-xs font-bold uppercase tracking-wide text-muted">Their answer to the hidden question</p>
            <p className="mt-1 text-[15px] font-semibold">{c.hidden_answer || '—'}</p>
          </>}
        </div>
        <div className="rounded-xl border-2 border-dashed border-brand/30 p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-brand">{isClaim ? 'What the finder told us (private)' : 'What the owner told us (private)'}</p>
          {isClaim && <p className="mt-1 text-[15px] font-semibold">Hidden detail: {c.report?.hidden_detail || '—'}</p>}
          {c.report?.private_details && <p className="mt-1 whitespace-pre-line text-[15px]">{c.report.private_details}</p>}
          <p className="mt-3 text-xs font-bold uppercase tracking-wide text-muted">Contact (shared only if approved)</p>
          <p className="mt-1 text-[15px]">{c.claimant_name ?? 'Removed'} · prefers {c.preferred_contact}</p>
          <p className="text-sm text-muted">{[c.claimant_email, c.claimant_phone].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      {c.info_request && <p className="mt-3 text-sm"><span className="font-semibold">You asked:</span> {c.info_request}</p>}
      {c.admin_note && <p className="mt-1 text-sm"><span className="font-semibold">Internal note:</span> {c.admin_note}</p>}
      <DevicePanel type="claim" id={c.id} refCode={c.ref_code} />

      {open && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" variant="found" onClick={() => openDialog('approve')}>{isClaim ? 'It matches, approve' : 'Confirm finder'}</Button>
          <Button size="sm" variant="secondary" onClick={() => openDialog('request_info')}>Ask for more</Button>
          <Button size="sm" variant="ghost" className="text-danger hover:bg-danger-soft" onClick={() => openDialog('reject')}>Reject</Button>
        </div>
      )}

      <Modal open={dialog !== null} onClose={() => setDialog(null)} title={dialog ? titles[dialog] : ''}>
        <div className="space-y-4">
          {dialog === 'approve' && <Alert tone="info">Both people get an email with the other’s name and preferred contact, and the safe handover places. The post shows “Handover arranged”.</Alert>}
          {dialog !== 'approve' && (
            <TextArea label={dialog === 'request_info' ? 'Your question (emailed to them)' : 'Message to them'} optional={dialog === 'reject'} rows={3} maxLength={500}
              value={message} onChange={(e) => { setMessage(e.target.value); setError(''); }} error={error && dialog === 'request_info' ? error : undefined}
              placeholder={dialog === 'request_info' ? 'For example: what colour is the phone case?' : 'For example: the details did not match the item.'} />
          )}
          <TextArea label="Internal note" optional rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          {error && dialog !== 'request_info' && <Alert tone="error">{error}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button>
            <Button variant={dialog === 'reject' ? 'danger' : dialog === 'approve' ? 'found' : 'primary'} loading={busy} onClick={decide}>
              {dialog === 'approve' ? 'Approve and connect' : dialog === 'reject' ? 'Reject' : 'Send question'}
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
}
