import { KeyRound, RefreshCw, XCircle } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { OCCURRED_TIMES, OCCURRED_TIME_LABELS, REPORT_REF } from '@shared/logic.ts';
import { Alert } from '@/components/ui/Alert';
import { KindBadge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { Card, Dl, PageHeader } from '@/components/ui/Misc';
import { ConfirmModal } from '@/components/ui/Modal';
import { PageLoader } from '@/components/ui/Spinner';
import { ApiError, api, type ManageView } from '@/lib/api';
import { usePublicConfig } from '@/lib/config-context';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';

const NEXT_STEP: Partial<Record<ManageView['report']['status'], string>> = {
  pending: 'A moderator is checking your post. It will appear on the site once approved.',
  approved: 'Your post is live. Share it to reach more people.',
  claimed: 'Someone has responded. A moderator is checking it and will contact you.',
  under_review: 'A moderator is checking a response to your post.',
  handover_arranged: 'A match has been confirmed. Check your email or phone for the other person’s contact, and meet in a public place.',
  returned: 'This item has been returned. Thank you.',
  hidden: 'Your post was hidden for review after reports. A moderator will check it.',
  expired: 'Your post has expired. Renew it if you still need it.',
  closed: 'You closed this post.',
};

export function ManagePage() {
  useDocumentTitle('Manage my post');
  const { ref } = useParams();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('t') ?? '';
  const [view, setView] = useState<ManageView | null>(null);
  const [loading, setLoading] = useState(Boolean(ref && token));
  const [error, setError] = useState('');
  const [link, setLink] = useState('');

  useEffect(() => {
    if (!ref || !token) return;
    setLoading(true); setError(''); setView(null);
    api.manage(ref, token, 'view').then(setView).catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
  }, [ref, token]);

  function openLink(e: FormEvent) {
    e.preventDefault();
    const m = link.trim().match(/manage\/(LF-\d{4,6})#t=([A-Za-z0-9_-]{43})/i);
    if (!m) { setError('That doesn’t look like a private link. Copy the whole link from your email.'); return; }
    navigate(`/manage/${m[1].toUpperCase()}#t=${m[2]}`);
  }

  if (!ref || !token || !REPORT_REF.test(ref.toUpperCase())) {
    return (
      <div className="mx-auto max-w-2xl px-4 pt-8">
        <PageHeader title="Manage my post" intro="Paste the private link you got when you posted. It was also emailed to you if you gave an email address." />
        <form onSubmit={openLink} className="space-y-4 rounded-2xl border border-line bg-surface p-5">
          {error && <Alert tone="error">{error}</Alert>}
          <TextField label="Private link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…/manage/LF-1234#t=…" />
          <Button type="submit" icon={<KeyRound className="h-4 w-4" />}>Open my post</Button>
          <p className="text-sm text-muted">Lost your link? <Link to="/contact" className="font-semibold text-brand">Contact the team</Link> with your reference code.</p>
        </form>
      </div>
    );
  }
  if (loading) return <PageLoader />;
  if (error && !view) return <div className="mx-auto max-w-2xl px-4 pt-10"><Alert tone="error" title="We couldn’t open this post">{error}</Alert></div>;
  if (!view) return null;
  return <ManageBody refCode={ref.toUpperCase()} token={token} view={view} setView={setView} />;
}

function ManageBody({ refCode, token, view, setView }: { refCode: string; token: string; view: ManageView; setView: (v: ManageView) => void }) {
  const { config } = usePublicConfig();
  const r = view.report;
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<null | 'close'>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({
    title: r.title, description: r.description, colour: r.colour ?? '', brand: r.brand ?? '',
    location_id: r.location_id ?? '', location_detail: r.location_detail ?? '', occurred_on: r.occurred_on,
    occurred_time: r.occurred_time ?? 'unknown', private_details: view.private.private_details ?? '',
    hidden_detail: view.private.hidden_detail ?? '', contact_name: view.private.contact_name ?? '',
    contact_email: view.private.contact_email ?? '', contact_phone: view.private.contact_phone ?? '',
  });

  async function run(action: 'update' | 'close' | 'renew', data?: Record<string, unknown>, success?: string) {
    setBusy(true); setMsg(null); setErrors({});
    try {
      const next = await api.manage(refCode, token, action, data);
      setView(next); setEditing(false); setConfirm(null);
      setMsg({ tone: 'success', text: success ?? 'Saved' });
    } catch (e) {
      const ae = e as ApiError;
      setErrors(ae.fields ?? {}); setMsg({ tone: 'error', text: ae.message });
    } finally { setBusy(false); }
  }

  function save(e: FormEvent) {
    e.preventDefault();
    const data: Record<string, unknown> = { ...form, location_id: form.location_id || null };
    if (r.kind !== 'found') delete data.hidden_detail;
    run('update', data, r.status === 'approved' ? 'Saved. Because you changed the post, a moderator will check it again before it goes back up.' : 'Your changes are saved.');
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pt-8">
      <div className="flex flex-wrap items-center gap-2"><KindBadge kind={r.kind} /><StatusBadge status={r.status} /><span className="text-sm text-muted">{refCode}</span></div>
      <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-tight">{r.title}</h1>
      <p className="mt-2 text-[16px] text-ink-soft">{NEXT_STEP[r.status]}</p>
      {r.status === 'rejected' && r.rejection_reason && <Alert tone="warning" className="mt-4" title="Why it was not approved">{r.rejection_reason} You can edit your post and it will be checked again.</Alert>}
      {msg && <Alert tone={msg.tone} className="mt-4">{msg.text}</Alert>}

      <div className="mt-5 flex flex-wrap gap-2">
        {view.can.edit && !editing && <Button variant="secondary" onClick={() => setEditing(true)}>Edit my post</Button>}
        {view.can.renew && <Button variant="secondary" loading={busy} onClick={() => run('renew', undefined, 'Renewed. Your post will stay up for another 60 days.')} icon={<RefreshCw className="h-4 w-4" />}>Renew</Button>}
        {['approved', 'claimed', 'under_review', 'handover_arranged', 'returned'].includes(r.status) && <Link to={`/item/${refCode}`} className="inline-flex min-h-11 items-center rounded-lg px-4 font-semibold text-brand hover:bg-brand-soft">View public post</Link>}
        {view.can.close && <Button variant="ghost" className="text-danger hover:bg-danger-soft" onClick={() => setConfirm('close')} icon={<XCircle className="h-4 w-4" />}>Close post</Button>}
      </div>

      {editing ? (
        <form onSubmit={save} noValidate className="mt-6 space-y-5 rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <TextField label="Item name" maxLength={80} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} error={errors.title} />
          <TextArea label="Public description" maxLength={1000} showCount value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} error={errors.description} />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Colour" optional value={form.colour} onChange={(e) => setForm({ ...form, colour: e.target.value })} />
            <TextField label="Brand or model" optional value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
          </div>
          <SelectField label="Place on campus" value={form.location_id} onChange={(e) => setForm({ ...form, location_id: e.target.value ? Number(e.target.value) : '' })}>
            <option value="">Choose a place</option>
            {config?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </SelectField>
          <TextField label="More detail about the place" optional value={form.location_detail} onChange={(e) => setForm({ ...form, location_detail: e.target.value })} />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Date" type="date" value={form.occurred_on} onChange={(e) => setForm({ ...form, occurred_on: e.target.value })} error={errors.occurred_on} />
            <SelectField label="Time of day" value={form.occurred_time} onChange={(e) => setForm({ ...form, occurred_time: e.target.value as typeof form.occurred_time })}>
              {OCCURRED_TIMES.map((t) => <option key={t} value={t}>{OCCURRED_TIME_LABELS[t]}</option>)}
            </SelectField>
          </div>
          {r.kind === 'found' && <TextField label="Hidden detail (private)" value={form.hidden_detail} onChange={(e) => setForm({ ...form, hidden_detail: e.target.value })} />}
          <TextArea label={r.kind === 'lost' ? 'Identifying marks (private)' : 'Other private details'} optional rows={3} value={form.private_details} onChange={(e) => setForm({ ...form, private_details: e.target.value })} />
          <TextField label="Your name" value={form.contact_name} onChange={(e) => setForm({ ...form, contact_name: e.target.value })} error={errors.contact_name} />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Email" type="email" value={form.contact_email} onChange={(e) => setForm({ ...form, contact_email: e.target.value })} error={errors.contact_email} />
            <TextField label="Phone or WhatsApp" type="tel" value={form.contact_phone} onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} error={errors.contact_phone} />
          </div>
          {r.status === 'approved' && <Alert tone="info">If you change what the public sees, your post goes back for a quick review.</Alert>}
          <div className="flex gap-2"><Button type="submit" loading={busy}>Save changes</Button><Button type="button" variant="secondary" onClick={() => setEditing(false)}>Cancel</Button></div>
        </form>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <Card className="px-4">
            <Dl items={[
              ['Category', r.category],
              ['Where', [r.location, r.location_detail].filter(Boolean).join(', ')],
              ['Date', formatDate(r.occurred_on)],
              ['Colour', r.colour],
              ['Brand', r.brand],
              ['Expires', r.expires_at ? formatDate(r.expires_at) : ''],
              ['Responses', String(view.claimCount)],
            ]} />
          </Card>
          <Card className="p-4">
            <p className="text-sm font-semibold text-muted">Private, only you and the moderators see this</p>
            <Dl items={[
              ['Name', view.private.contact_name],
              ['Email', view.private.contact_email],
              ['Phone', view.private.contact_phone],
              ['Hidden detail', view.private.hidden_detail],
              ['Private notes', view.private.private_details],
            ]} />
          </Card>
          <Card className="p-4 md:col-span-2">
            <p className="whitespace-pre-line text-[15px]">{r.description}</p>
            {view.photos.length > 0 && <div className="mt-3 flex gap-2">{view.photos.map((p) => <img key={p} src={p} alt="" className="h-20 w-20 rounded-lg object-cover" />)}</div>}
          </Card>
        </div>
      )}

      <ConfirmModal open={confirm === 'close'} onClose={() => setConfirm(null)} loading={busy} danger confirmLabel="Close my post"
        title="Close this post?" body="It will be taken off the site. Do this if you got your item back or no longer need the post."
        onConfirm={() => run('close', undefined, 'Your post is closed.')} />
    </div>
  );
}
