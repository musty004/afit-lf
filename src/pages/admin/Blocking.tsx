// Repeat offenders: what else came from the same phone, blocking it, and the list of blocks.
import { Ban, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Pill } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox, SelectField, TextArea } from '@/components/ui/Field';
import { EmptyState } from '@/components/ui/Misc';
import { Modal } from '@/components/ui/Modal';
import { PageLoader } from '@/components/ui/Spinner';
import { api, type BlockRow, type DeviceHistory } from '@/lib/api';
import { formatDate, timeAgo } from '@/lib/format';
import { useAsync } from '@/lib/hooks';
import { AdminHeader, useStaff } from './AdminApp';

type Source = BlockRow['source_type'];

const DURATIONS = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: 'forever', label: 'Until someone lifts it' },
];

const DEFAULT_REASON: Record<Source, string> = {
  claim: 'False claim on an item that was not theirs',
  report: 'Fake or abusive post',
  issue: 'Fake or abusive campus issue report',
};

function plural(n: number, one: string, many = `${one}s`) { return `${n} ${n === 1 ? one : many}`; }

function historyLine(h: DeviceHistory): string {
  const parts: string[] = [];
  if (h.claims) parts.push(`${plural(h.claims, 'claim')}${h.rejected_claims ? ` (${h.rejected_claims} rejected)` : ''}`);
  if (h.reports) parts.push(`${plural(h.reports, 'post')}${h.rejected_reports ? ` (${h.rejected_reports} rejected)` : ''}`);
  if (h.flags_sent) parts.push(`${plural(h.flags_sent, 'report')} of other posts`);
  return parts.length ? `From this phone: ${parts.join(', ')}.` : 'Nothing else has come from this phone.';
}

/**
 * Shows moderators what else came from the same phone and lets them block it.
 * Hidden from maintenance managers and analysts, who cannot block.
 */
export function DevicePanel({ type, id, refCode }: { type: Source; id: string; refCode: string }) {
  const me = useStaff();
  const allowed = me.role === 'admin' || me.role === 'moderator';
  const { data, reload } = useAsync(() => allowed ? api.admin.deviceHistory(type, id) : Promise.resolve(null), [type, id, allowed]);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(DEFAULT_REASON[type]);
  const [days, setDays] = useState('30');
  const [withEmail, setWithEmail] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  if (!allowed || !data) return null;
  const repeat = (data.rejected_claims ?? 0) + (data.rejected_reports ?? 0) >= 2;

  async function block() {
    if (reason.trim().length < 5) { setError('Write a short reason, at least 5 characters'); return; }
    setBusy(true); setError('');
    try {
      await api.admin.action({
        action: 'block', source_type: type, source_id: id, reason: reason.trim(),
        days: days === 'forever' ? null : (Number(days) as 7 | 30 | 90), include_email: withEmail,
      });
      setOpen(false); setDone(true); reload();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className={`mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-2.5 text-sm ${repeat && !data.blocked ? 'border-danger/40 bg-danger-soft' : 'border-line bg-paper'}`}>
      {data.blocked
        ? <Pill tone="danger"><Ban className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />Blocked</Pill>
        : repeat && <Pill tone="danger">Possible repeat offender</Pill>}
      <span className="min-w-0 flex-1 text-ink-soft">
        {data.known ? historyLine(data) : 'No phone details are kept for this one, but you can still block the email address.'}
      </span>
      {done && <span className="font-semibold text-found">Blocked. They will be told we can’t accept anything from them.</span>}
      {!data.blocked && (
        <Button size="sm" variant="ghost" className="text-danger hover:bg-danger-soft" onClick={() => { setOpen(true); setError(''); }}>
          <Ban className="h-4 w-4" aria-hidden="true" />Block this person
        </Button>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={`Block the person behind ${refCode}`}>
        <div className="space-y-4">
          <Alert tone="info">
            Their phone{withEmail ? ' and email address' : ''} won’t be able to post, claim, report a campus issue or make QR tags.
            They see a polite message asking them to speak to the team. What they already sent is not changed.
            Networks are never blocked, because a whole hostel can share one.
          </Alert>
          <TextArea label="Reason (team only)" rows={2} maxLength={300} value={reason}
            onChange={(e) => { setReason(e.target.value); setError(''); }} error={error || undefined} />
          <SelectField label="For how long" value={days} onChange={(e) => setDays(e.target.value)}>
            {DURATIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
          </SelectField>
          <Checkbox label="Also block their email address" checked={withEmail} onChange={setWithEmail} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="danger" loading={busy} onClick={block}>Block</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function state(b: BlockRow): 'active' | 'expired' | 'lifted' {
  if (b.lifted_at) return 'lifted';
  if (b.expires_at && b.expires_at <= new Date().toISOString()) return 'expired';
  return 'active';
}

const SOURCE_LABEL: Record<Source, string> = { claim: 'Claim', report: 'Post', issue: 'Campus issue' };

export function BlockedPage() {
  const [filter, setFilter] = useState<'active' | 'all'>('active');
  const { data, loading, error, reload } = useAsync(() => api.admin.listBlocks(), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const rows = (data ?? []).filter((b) => filter === 'all' || state(b) === 'active');

  async function lift(id: string) {
    setBusy(id); setErr('');
    try { await api.admin.action({ action: 'unblock', blockId: id }); reload(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  }

  return (
    <>
      <AdminHeader title="Blocked"
        intro="Phones and email addresses that can’t send posts, claims or campus issues. Block from a claim, post or issue; lift a block here." />
      <div className="mb-4 flex gap-1.5">
        {(['active', 'all'] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}
            className={`min-h-9 rounded-full px-3 text-sm font-semibold ${filter === f ? 'bg-ink text-on-solid' : 'border border-line bg-surface text-ink-soft'}`}>
            {f === 'active' ? 'Blocked now' : 'Everything, with past blocks'}
          </button>
        ))}
      </div>
      {err && <div className="mb-3"><Alert tone="error">{err}</Alert></div>}
      {loading ? <PageLoader /> : error ? <Alert tone="error">{error}</Alert> : !rows.length
        ? (
          <EmptyState title={filter === 'active' ? 'Nobody is blocked' : 'No blocks yet'}>
            When a claim, post or campus issue looks fake, open it and choose “Block this person”.
          </EmptyState>
        )
        : (
          <div className="overflow-hidden rounded-2xl border border-line bg-surface">
            <ul className="divide-y divide-line">
              {rows.map((b) => {
                const s = state(b);
                return (
                  <li key={b.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-4">
                    <div className="shrink-0 sm:w-28">
                      <Pill tone={s === 'active' ? 'danger' : 'neutral'}>{s === 'active' ? 'Blocked' : s === 'expired' ? 'Ended' : 'Lifted'}</Pill>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{b.reason}</p>
                      <p className="text-sm text-muted">
                        {SOURCE_LABEL[b.source_type]} {b.source_ref ?? ''} · by {b.created_by_name ?? 'a former team member'} {timeAgo(b.created_at)} ·{' '}
                        {s === 'lifted' ? `lifted ${timeAgo(b.lifted_at!)}` : b.expires_at ? `${s === 'active' ? 'ends' : 'ended'} ${formatDate(b.expires_at)}` : 'until lifted'}
                      </p>
                    </div>
                    {s === 'active' && (
                      <Button size="sm" variant="secondary" loading={busy === b.id} onClick={() => lift(b.id)}>
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />Lift block
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
    </>
  );
}
