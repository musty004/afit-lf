import { AlertTriangle, CheckCircle2, Clock, Film, ImagePlus, MapPin, Phone, Plus, Save, Send, ShieldCheck, UserX, Wrench, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { fieldErrors, issueSubmitSchema, MAX_ISSUE_PHOTO_BYTES, MAX_ISSUE_VIDEO_BYTES } from '@shared/schemas.ts';
import { LoadProblem } from '@/components/LoadProblem';
import { Turnstile } from '@/components/Turnstile';
import { Alert } from '@/components/ui/Alert';
import { Button, LinkButton } from '@/components/ui/Button';
import { Checkbox, Honeypot, SelectField, TextArea, TextField } from '@/components/ui/Field';
import { EmptyState, PageHeader, Section } from '@/components/ui/Misc';
import { PageLoader } from '@/components/ui/Spinner';
import { ApiError, api, type IssueCategory, type IssueFormValues, type IssueUrgency, type PublicIssue } from '@/lib/api';
import { settingString, usePublicConfig } from '@/lib/config-context';
import { deviceId } from '@/lib/device';
import { formatDate, timeAgo } from '@/lib/format';
import { useAsync, useDocumentTitle } from '@/lib/hooks';
import { compressImage } from '@/lib/image';
import { ISSUE_CATEGORY, ISSUE_DONE, ISSUE_STATUS, ISSUE_URGENCY, IssueStatusBadge, UrgencyBadge } from '@/lib/issues';
import { saveMine, useDraft } from '@/lib/local';
import { useOnline } from '@/lib/offline';

function useIssuesEnabled() {
  const { config, loading } = usePublicConfig();
  return { enabled: config?.settings.issues_enabled === true, loading };
}

function NotYet() {
  return (
    <div className="mx-auto max-w-2xl px-4 pt-10">
      <EmptyState icon={<Wrench className="h-6 w-6" />} title="Campus issue reporting is coming soon" action={<LinkButton to="/">Back to the hub</LinkButton>}>
        Reporting broken lights, plumbing and unsafe areas will open here once it is approved. For anything urgent or dangerous, contact campus security directly.
      </EmptyState>
    </div>
  );
}

// ---------------------------------------------------------------------------
// /issues
// ---------------------------------------------------------------------------
export function IssuesPage() {
  useDocumentTitle('Campus issues');
  const { enabled, loading: cfgLoading } = useIssuesEnabled();
  const { config } = usePublicConfig();
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') as 'open' | 'resolved' | 'all') || 'open';
  const category = (params.get('category') as IssueCategory) || '';
  const location_id = Number(params.get('location')) || '';
  const [attempt, setAttempt] = useState(0);
  const list = useAsync(() => (enabled ? api.listIssues({ status, category, location_id }) : Promise.resolve([])), [enabled, status, category, location_id, attempt]);
  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); };

  if (cfgLoading) return <PageLoader />;
  if (!enabled) return <NotYet />;
  return (
    <div className="mx-auto max-w-6xl px-4 pt-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader title="Campus issues" intro="Broken lights, leaks, damaged paths and unsafe spots, reported by students and followed until they are fixed." />
        <LinkButton to="/report/issue" icon={<Plus className="h-5 w-5" />} className="mb-6">Report a campus issue</LinkButton>
      </div>
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Show">
        {([['open', 'Still open'], ['resolved', 'Fixed'], ['all', 'Everything']] as const).map(([v, l]) => (
          <button key={v} role="tab" aria-selected={status === v} onClick={() => set('status', v === 'open' ? '' : v)}
            className={`min-h-10 shrink-0 rounded-full px-4 text-[15px] font-semibold ${status === v ? 'bg-ink text-on-solid' : 'border border-line bg-surface text-ink-soft'}`}>{l}</button>
        ))}
      </div>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 sm:max-w-xl">
        <SelectField label="Kind of issue" value={category} onChange={(e) => set('category', e.target.value)}>
          <option value="">All kinds</option>
          {Object.entries(ISSUE_CATEGORY).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
        </SelectField>
        <SelectField label="Where" value={location_id} onChange={(e) => set('location', e.target.value)}>
          <option value="">Anywhere</option>
          {config?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </SelectField>
      </div>
      {list.loading ? <PageLoader /> : list.error ? <LoadProblem error={list.error} retry={() => setAttempt((n) => n + 1)} /> : !list.data?.length ? (
        <EmptyState icon={<CheckCircle2 className="h-6 w-6" />} title={status === 'open' ? 'Nothing open right now' : 'No issues here yet'} action={<LinkButton to="/report/issue">Report a campus issue</LinkButton>}>
          New reports appear here once the maintenance team has looked at them.
        </EmptyState>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{list.data.map((i) => <IssueCard key={i.ref_code} issue={i} />)}</ul>
      )}
    </div>
  );
}

function IssueCard({ issue }: { issue: PublicIssue }) {
  const { Icon, label } = ISSUE_CATEGORY[issue.category];
  return (
    <li>
      <Link to={`/issues/${issue.ref_code}`} className="flex h-full flex-col gap-3 rounded-2xl border border-line bg-surface p-4 hover:border-brand/60">
        <div className="flex items-center gap-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-raised"><Icon className="h-5 w-5 text-brand" aria-hidden="true" /></span>
          <span className="text-sm text-muted">{label}</span>
          <span className="ml-auto font-mono text-[12px] text-muted">{issue.ref_code}</span>
        </div>
        <h3 className="text-[17px] font-bold leading-snug">{issue.title}</h3>
        <div className="mt-auto flex flex-wrap items-center gap-1.5"><IssueStatusBadge status={issue.status} />{issue.urgency !== 'normal' && <UrgencyBadge urgency={issue.urgency} />}</div>
        <p className="flex items-center gap-1.5 text-sm text-muted"><MapPin className="h-4 w-4" aria-hidden="true" />{[issue.location, issue.location_detail].filter(Boolean).join(', ') || 'On campus'}</p>
        <p className="flex items-center gap-1.5 text-sm text-muted"><Clock className="h-4 w-4" aria-hidden="true" />Updated {timeAgo(issue.updated_at)}</p>
      </Link>
    </li>
  );
}

// ---------------------------------------------------------------------------
// /issues/:ref — the public status page
// ---------------------------------------------------------------------------
export function IssueStatusPage() {
  const { ref = '' } = useParams();
  const { enabled, loading: cfgLoading } = useIssuesEnabled();
  const res = useAsync(() => (enabled ? api.getIssue(ref) : Promise.resolve(null)), [ref, enabled]);
  useDocumentTitle(res.data?.issue.title ?? 'Campus issue');
  if (cfgLoading || res.loading) return <PageLoader />;
  if (!enabled) return <NotYet />;
  if (res.error) return <div className="mx-auto max-w-3xl px-4 pt-10"><LoadProblem error={res.error} /></div>;
  if (!res.data) {
    return (
      <div className="mx-auto max-w-2xl px-4 pt-10">
        <EmptyState icon={<Clock className="h-6 w-6" />} title="Not on the public list yet" action={<LinkButton to="/issues">See campus issues</LinkButton>}>
          New reports appear once the maintenance team has looked at them. Check back soon. If you reported it, the reference is still valid.
        </EmptyState>
      </div>
    );
  }
  const { issue, updates } = res.data;
  const { Icon, label } = ISSUE_CATEGORY[issue.category];
  return (
    <div className="mx-auto max-w-3xl px-4 pt-6">
      <Link to="/issues" className="mb-4 inline-flex text-[15px] font-semibold text-brand">Back to campus issues</Link>
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-raised"><Icon className="h-6 w-6 text-brand" aria-hidden="true" /></span>
        <span className="text-sm text-muted">{label}<span className="block font-mono">{issue.ref_code}</span></span>
      </div>
      <h1 className="mt-4 text-[30px] font-extrabold leading-tight tracking-tight">{issue.title}</h1>
      <div className="mt-3 flex flex-wrap gap-2"><IssueStatusBadge status={issue.status} /><UrgencyBadge urgency={issue.urgency} /></div>
      {issue.duplicate_of_ref && <Alert tone="info" className="mt-4">This was already reported. Follow <Link to={`/issues/${issue.duplicate_of_ref}`} className="font-semibold underline">{issue.duplicate_of_ref}</Link> instead.</Alert>}
      <p className="mt-5 whitespace-pre-line text-[16px] leading-relaxed">{issue.description}</p>
      <p className="mt-4 flex items-center gap-1.5 text-[15px] text-muted"><MapPin className="h-4 w-4" aria-hidden="true" />{[issue.location, issue.location_detail].filter(Boolean).join(', ') || 'On campus'}</p>
      <section aria-labelledby="progress" className="mt-8 rounded-2xl border border-line bg-surface p-5">
        <h2 id="progress" className="text-lg font-bold">Progress</h2>
        <ol className="mt-4">
          {updates.map((u, i) => (
            <li key={i} className="relative flex gap-3 pb-5 last:pb-0">
              {i < updates.length - 1 && <span className="absolute left-[7px] top-5 h-full w-0.5 bg-line" aria-hidden="true" />}
              <span className={`relative z-10 mt-1 h-4 w-4 shrink-0 rounded-full ${u.status && ISSUE_DONE.includes(u.status) ? 'bg-found' : 'bg-brand'}`} aria-hidden="true" />
              <div>
                <p className="font-semibold">{u.status ? ISSUE_STATUS[u.status].label : 'Update'} <span className="ml-1 text-sm font-normal text-muted">{formatDate(u.created_at)}</span></p>
                {u.note && <p className="mt-0.5 text-[15px] text-ink-soft">{u.note}</p>}
              </div>
            </li>
          ))}
        </ol>
      </section>
      <p className="mt-6 text-sm text-muted">Photos sent with reports are seen only by the maintenance team.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// /report/issue
// ---------------------------------------------------------------------------
const emptyIssue = (): IssueFormValues => ({
  title: '', category: '', location_id: '', location_detail: '', description: '', urgency: 'normal',
  anonymous: true, contact_name: '', contact_email: '', contact_phone: '', consent: false, website: '',
});

export function ReportIssuePage() {
  useDocumentTitle('Report a campus issue');
  const { enabled, loading: cfgLoading } = useIssuesEnabled();
  const { config } = usePublicConfig();
  const online = useOnline();
  const draft = useDraft<IssueFormValues>('issue', 'issue', '/report/issue');
  const [v, setV] = useState<IssueFormValues>(emptyIssue);
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [token, setToken] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [done, setDone] = useState<{ refCode: string; uploadErrors: number } | null>(null);
  const [savedOffline, setSavedOffline] = useState(false);
  const [restoredAt, setRestoredAt] = useState<string | null>(null);
  const ready = useRef(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (draft.restored === undefined || ready.current) return;
    ready.current = true;
    if (draft.restored) {
      setV({ ...emptyIssue(), ...draft.restored.values, consent: false, website: '' });
      setFiles((draft.restored.files ?? []) as File[]);
      setRestoredAt(timeAgo(draft.restored.updatedAt));
      setSavedOffline(draft.restored.pending);
    }
  }, [draft.restored]);
  useEffect(() => {
    if (!ready.current || done) return;
    if (v.title || v.description) draft.save(v.title || 'Campus issue', v, files.filter((f) => f.type.startsWith('image/')), 0, savedOffline);
  }, [v, files]); // eslint-disable-line react-hooks/exhaustive-deps

  const similar = useAsync(() => (enabled && v.category && (v.location_id || v.location_detail)
    ? api.listIssues({ status: 'open', category: v.category, location_id: v.location_id }).then((r) => r.slice(0, 3))
    : Promise.resolve([])), [enabled, v.category, v.location_id]);
  const popular = useMemo(() => (config?.locations ?? []).slice().sort((a, b) => a.sort_order - b.sort_order).slice(0, 6), [config]);
  const set = <K extends keyof IssueFormValues>(k: K, val: IssueFormValues[K]) => {
    setV((c) => ({ ...c, [k]: val }));
    if (errors[k as string]) setErrors((e) => { const n = { ...e }; delete n[k as string]; return n; });
  };

  async function addFiles(list: FileList | null) {
    if (!list) return;
    const next = [...files];
    const problems: string[] = [];
    for (const f of Array.from(list)) {
      if (f.type.startsWith('video/')) {
        if (next.some((x) => x.type.startsWith('video/'))) { problems.push('Add only one video'); continue; }
        if (f.size > MAX_ISSUE_VIDEO_BYTES) { problems.push('Videos must be 20 MB or smaller. Try a shorter clip.'); continue; }
        if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(f.type)) { problems.push('Use an MP4 or MOV video'); continue; }
        next.push(f);
      } else if (f.type.startsWith('image/')) {
        if (next.filter((x) => x.type.startsWith('image/')).length >= 3) { problems.push('Add up to 3 photos'); continue; }
        const small = await compressImage(f);
        if (small.size > MAX_ISSUE_PHOTO_BYTES) { problems.push('That photo is too large'); continue; }
        next.push(new File([small], f.name.replace(/\.\w+$/, '.jpg'), { type: small.type || 'image/jpeg' }));
      }
    }
    setFiles(next);
    setErrors((e) => ({ ...e, media: problems[0] ?? '' }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault(); setFormError('');
    const check = issueSubmitSchema.safeParse({
      action: 'submit', ...v, location_id: v.location_id || null, category: v.category || undefined,
      media: files.map((f) => ({ type: f.type, size: f.size })), turnstileToken: token || 'pending', deviceId: deviceId(),
    });
    if (!check.success) {
      setErrors(fieldErrors(check.error)); setFormError('Please fix the highlighted fields.');
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (!navigator.onLine) {
      draft.save(v.title, v, files.filter((f) => f.type.startsWith('image/')), 0, true);
      await draft.flush(); setSavedOffline(true); return;
    }
    if (!token) { setFormError('Please wait for the security check to finish, then try again.'); return; }
    setBusy(true);
    try {
      const out = await api.submitIssue(v, files, { turnstileToken: token, deviceId: deviceId(), website: v.website },
        files.length ? (d, t) => setProgress({ done: d, total: t }) : undefined);
      await draft.clear();
      await saveMine({ key: `issue-${out.refCode}`, type: 'issue', ref: out.refCode, title: v.title, createdAt: new Date().toISOString() });
      setDone(out); window.scrollTo(0, 0);
    } catch (err) {
      const ae = err as ApiError;
      setErrors(ae.fields ?? {}); setFormError(ae.message); setResetKey((k) => k + 1); setToken('');
    } finally { setBusy(false); setProgress(null); }
  }

  if (cfgLoading || draft.restored === undefined) return <PageLoader />;
  if (!enabled) return <NotYet />;
  if (done) {
    return (
      <div className="mx-auto max-w-2xl px-4 pt-10 text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-found" aria-hidden="true" />
        <h1 className="mt-3 text-[28px] font-extrabold">Thank you. The maintenance team has it.</h1>
        <p className="mt-2 text-[16px] text-ink-soft">Your reference is <strong className="font-mono text-ink">{done.refCode}</strong>. Once the team has looked at it, you can follow its progress.</p>
        {done.uploadErrors > 0 && <Alert tone="warning" className="mt-4 text-left">{done.uploadErrors} file(s) did not upload. Your report was still sent.</Alert>}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <LinkButton to={`/issues/${done.refCode}`}>Follow this issue</LinkButton>
          <LinkButton to="/issues" variant="secondary">See campus issues</LinkButton>
        </div>
      </div>
    );
  }

  const emergency = settingString(config, 'emergency_contact');
  return (
    <div className="mx-auto max-w-3xl px-4 pt-8">
      <PageHeader title="Report a campus issue" intro="Tell the maintenance team what needs fixing. It takes a minute, and you can stay anonymous." />
      <div role="note" className="mb-5 flex gap-3 rounded-2xl border-2 border-danger/50 bg-danger-soft p-4 text-[15px]">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden="true" />
        <p><strong>Is someone in danger right now?</strong> Don’t use this form. Move away from the danger and call for help first.{emergency && <span className="mt-1 flex items-center gap-1.5 font-semibold"><Phone className="h-4 w-4" aria-hidden="true" />{emergency}</span>}</p>
      </div>
      {restoredAt && !savedOffline && <Alert tone="info" className="mb-5">We restored the report you started {restoredAt}.</Alert>}
      <form onSubmit={submit} noValidate className="space-y-5">
        {formError && <Alert tone="error">{formError}</Alert>}
        <Honeypot value={v.website} onChange={(x) => set('website', x)} />
        <Section step={1} title="What’s wrong?">
          <fieldset>
            <legend className="mb-2 text-[15px] font-semibold">Kind of issue</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(Object.entries(ISSUE_CATEGORY) as [IssueCategory, (typeof ISSUE_CATEGORY)[IssueCategory]][]).map(([k, c]) => (
                <label key={k} className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border px-3 text-[14px] font-semibold ${v.category === k ? 'border-brand bg-brand-soft text-brand-dark' : 'border-line bg-surface'}`}>
                  <input type="radio" name="category" value={k} checked={v.category === k} onChange={() => set('category', k)} className="sr-only" />
                  <c.Icon className="h-5 w-5 shrink-0" aria-hidden="true" />{c.label}
                </label>
              ))}
            </div>
            {errors.category && <p className="mt-2 text-sm font-semibold text-danger" role="alert">{errors.category}</p>}
          </fieldset>
          <TextField label="Short title" maxLength={100} placeholder="For example: Security light off behind the library" value={v.title} onChange={(e) => set('title', e.target.value)} error={errors.title} />
          <TextArea label="What did you see?" rows={4} maxLength={1500} showCount placeholder="What is wrong, since when, and how it affects people."
            hint="Leave out names and personal details." value={v.description} onChange={(e) => set('description', e.target.value)} error={errors.description} />
          <fieldset>
            <legend className="mb-2 text-[15px] font-semibold">How urgent is it?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.entries(ISSUE_URGENCY) as [IssueUrgency, (typeof ISSUE_URGENCY)[IssueUrgency]][]).map(([k, u]) => (
                <label key={k} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${v.urgency === k ? 'border-brand bg-brand-soft' : 'border-line bg-surface'}`}>
                  <input type="radio" name="urgency" value={k} checked={v.urgency === k} onChange={() => set('urgency', k)} className="mt-1 accent-brand" />
                  <span><span className="block font-bold">{u.label}</span><span className="text-sm text-muted">{u.hint}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
        </Section>

        <Section step={2} title="Where is it?">
          <div className="flex flex-wrap gap-2">
            {popular.map((l) => (
              <button key={l.id} type="button" onClick={() => set('location_id', l.id)} aria-pressed={v.location_id === l.id}
                className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${v.location_id === l.id ? 'border-brand bg-brand-soft text-brand-dark' : 'border-line bg-surface text-ink-soft'}`}>{l.name}</button>
            ))}
          </div>
          <SelectField label="Place on campus" value={v.location_id} onChange={(e) => set('location_id', e.target.value ? Number(e.target.value) : '')} error={errors.location_id}>
            <option value="">Choose a place</option>
            {config?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </SelectField>
          <TextField label="Exact spot" optional maxLength={120} placeholder="For example: path between the library and hostel B" value={v.location_detail} onChange={(e) => set('location_detail', e.target.value)} error={errors.location_detail} />
          {!!similar.data?.length && (
            <div className="rounded-xl border border-pending/50 bg-pending-soft p-4">
              <p className="font-bold">Already reported nearby</p>
              <p className="mb-2 text-sm text-ink-soft">If one of these is the same problem, the team already knows. You can still send yours.</p>
              <ul className="space-y-1">{similar.data.map((i) => <li key={i.ref_code}><Link to={`/issues/${i.ref_code}`} target="_blank" className="font-semibold text-brand hover:underline">{i.title}</Link> <span className="text-sm text-muted">({ISSUE_STATUS[i.status].label})</span></li>)}</ul>
            </div>
          )}
        </Section>

        <Section step={3} title="Photos or a short video" description="Optional, and seen only by the maintenance team. Up to 3 photos and 1 video (20 MB).">
          <input ref={input} type="file" aria-label="Add photos or a video" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" multiple className="sr-only" onChange={(e) => { void addFiles(e.target.files); e.target.value = ''; }} />
          <div className="flex flex-wrap gap-3">
            {files.map((f, i) => (
              <div key={i} className="relative h-24 w-24 overflow-hidden rounded-xl border border-line bg-raised">
                {f.type.startsWith('image/') ? <img src={URL.createObjectURL(f)} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" /> : <span className="flex h-full flex-col items-center justify-center text-xs text-muted"><Film className="h-6 w-6" aria-hidden="true" />Video</span>}
                <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white" aria-label={`Remove file ${i + 1}`}><X className="h-3.5 w-3.5" /></button>
              </div>
            ))}
            {files.length < 4 && (
              <button type="button" onClick={() => input.current?.click()} className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line text-sm font-semibold text-muted hover:border-brand hover:text-brand">
                <ImagePlus className="h-6 w-6" aria-hidden="true" />Add
              </button>
            )}
          </div>
          {errors.media && <p className="text-sm font-semibold text-danger" role="alert">{errors.media}</p>}
          <p className="text-sm text-muted">Photos are shrunk before upload to save your data. Avoid showing people’s faces.</p>
        </Section>

        <Section step={4} title="Do you want updates?">
          <div className="rounded-xl border border-line bg-raised p-4">
            <Checkbox checked={v.anonymous} onChange={(c) => set('anonymous', c)}
              label={<><UserX className="mr-1 inline h-4 w-4 align-[-2px]" aria-hidden="true" /><strong>Report anonymously.</strong> We store no name or contact. You can still follow the issue with its reference.</>} />
          </div>
          {!v.anonymous && (
            <>
              <TextField label="Your name" optional autoComplete="name" maxLength={80} value={v.contact_name} onChange={(e) => set('contact_name', e.target.value)} error={errors.contact_name} />
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField label="Email" type="email" autoComplete="email" hint="For progress updates." value={v.contact_email} onChange={(e) => set('contact_email', e.target.value)} error={errors.contact_email} />
                <TextField label="Phone" optional type="tel" autoComplete="tel" value={v.contact_phone} onChange={(e) => set('contact_phone', e.target.value)} error={errors.contact_phone} />
              </div>
              <p className="flex gap-2 text-sm text-muted"><ShieldCheck className="h-4 w-4 shrink-0 text-found" aria-hidden="true" />Only the maintenance team sees your details. They’re never shown publicly.</p>
            </>
          )}
        </Section>

        <div className="space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <Checkbox checked={v.consent} onChange={(c) => set('consent', c)} error={errors.consent}
            label={<>I agree to the <Link to="/safety" target="_blank" className="font-semibold text-brand underline">privacy notice</Link>, and this report is honest to the best of my knowledge.</>} />
          {savedOffline && !online && <Alert tone="warning" title="Saved on this phone, not sent yet">You are offline. Your draft is saved on this device and will be ready to submit when you reconnect. Videos must be added again before sending.</Alert>}
          {savedOffline && online && <Alert tone="success" title="You’re back online">Your report is ready. Tap send.</Alert>}
          {online && <Turnstile onToken={setToken} resetKey={resetKey} />}
          {progress && progress.total > 0 && (
            <div aria-live="polite">
              <div className="mb-1 flex justify-between text-sm"><span>Uploading</span><span>{Math.round((progress.done / progress.total) * 100)}%</span></div>
              <div className="h-2 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-brand" style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>
            </div>
          )}
          <Button type="submit" size="lg" loading={busy} className="w-full" icon={online ? <Send className="h-5 w-5" /> : <Save className="h-5 w-5" />}>
            {busy ? 'Sending…' : online ? 'Send to the maintenance team' : 'Save to send later'}
          </Button>
        </div>
      </form>
    </div>
  );
}
