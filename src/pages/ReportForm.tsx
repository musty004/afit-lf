import { ArrowLeft, ArrowRight, BellRing, CheckCircle2, KeyRound, Lock, RotateCcw, Save, Send, ShieldCheck, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { OCCURRED_TIMES, OCCURRED_TIME_LABELS } from '@shared/logic.ts';
import { fieldErrors, reportInputSchema } from '@shared/schemas.ts';
import { CopyButton } from '@/components/CopyButton';
import { ImageCard } from '@/components/ImageCard';
import { MatchList } from '@/components/MatchList';
import { PhotoPicker } from '@/components/PhotoPicker';
import { Turnstile } from '@/components/Turnstile';
import { Alert } from '@/components/ui/Alert';
import { Button, LinkButton } from '@/components/ui/Button';
import { Checkbox, Honeypot, SelectField, TextArea, TextField } from '@/components/ui/Field';
import { PageHeader, Section } from '@/components/ui/Misc';
import { PageLoader } from '@/components/ui/Spinner';
import { ApiError, api, type Kind, type MatchItem, type ReportFormValues, type SubmitReportResult } from '@/lib/api';
import { drawTicket } from '@/lib/cards';
import { usePublicConfig } from '@/lib/config-context';
import { deviceId } from '@/lib/device';
import { formatDate, timeAgo, todayIso } from '@/lib/format';
import { saveMine, useDraft } from '@/lib/local';
import { useOnline } from '@/lib/offline';
import { LoadProblem } from '@/components/LoadProblem';
import { useDocumentTitle } from '@/lib/hooks';

const empty = (kind: Kind): ReportFormValues => ({
  kind, title: '', category_id: '', description: '', colour: '', brand: '', location_id: '', location_detail: '',
  occurred_on: todayIso(), occurred_time: 'unknown', private_details: '', hidden_detail: '',
  contact_name: '', contact_email: '', contact_phone: '', preferred_contact: 'email', notify_matches: true, consent: false, website: '',
});

/** Looks for matching posts while the form is filled in, after a short pause in typing. */
function useLiveMatches(v: ReportFormValues) {
  const [items, setItems] = useState<MatchItem[]>([]);
  const text = `${v.title} ${v.description}`.trim();
  useEffect(() => {
    if (!v.category_id) { setItems([]); return; }
    let alive = true;
    const t = setTimeout(() => {
      api.findMatches({
        kind: v.kind, category_id: v.category_id || null, location_id: v.location_id || null, colour: v.colour,
        brand: v.brand, occurred_on: v.occurred_on, text,
      }).then((m) => { if (alive) setItems(m); }).catch(() => { /* offline or busy: no hint */ });
    }, 500);
    return () => { alive = false; clearTimeout(t); };
  }, [v.kind, v.category_id, v.location_id, v.colour, v.brand, v.occurred_on, text]);
  return items;
}

const STEPS = ['What is it?', 'Where and when', 'Photos and private details', 'Contact and privacy', 'Review and send'] as const;
/** Which step each field lives on, so errors send people to the right place. */
const FIELD_STEP: Record<string, number> = {
  title: 0, category_id: 0, colour: 0, brand: 0, description: 0,
  location_id: 1, location_detail: 1, occurred_on: 1, occurred_time: 1,
  photos: 2, private_details: 2, hidden_detail: 2,
  contact_name: 3, contact_email: 3, contact_phone: 3, preferred_contact: 3,
  consent: 4,
};

/** A shown-once confirmation that something was saved on this phone. */
function SavedHint({ at }: { at: string | null }) {
  if (!at) return null;
  return <p className="flex items-center gap-1.5 text-[13px] text-muted"><Save className="h-3.5 w-3.5" aria-hidden="true" />Draft saved on this phone {at}</p>;
}

export function ReportForm({ kind }: { kind: Kind }) {
  const lost = kind === 'lost';
  useDocumentTitle(lost ? 'Report a lost item' : 'Report a found item');
  const { config, loading: configLoading, error: configError } = usePublicConfig();
  const online = useOnline();
  const [params] = useSearchParams();
  const fromPoster = Number(params.get('location')) || 0;
  const draft = useDraft<ReportFormValues>(`report-${kind}`, kind, `/report/${kind}`);
  const [v, setV] = useState<ReportFormValues>(() => ({ ...empty(kind), ...(fromPoster > 0 ? { location_id: fromPoster } : {}) }));
  const [photos, setPhotos] = useState<Blob[]>([]);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [token, setToken] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<SubmitReportResult | null>(null);
  const [restoredAt, setRestoredAt] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [savedOffline, setSavedOffline] = useState(false);
  const [duplicates, setDuplicates] = useState<MatchItem[]>([]);
  const ready = useRef(false);
  const top = useRef<HTMLDivElement>(null);
  const matches = useLiveMatches(v);

  // Restore a draft once, when the form opens.
  useEffect(() => {
    if (draft.restored === undefined || ready.current) return;
    ready.current = true;
    const d = draft.restored;
    if (d && d.values.title !== undefined) {
      setV({ ...empty(kind), ...d.values, consent: false, website: '', ...(fromPoster > 0 ? { location_id: fromPoster } : {}) });
      setPhotos(d.files ?? []);
      setStep(Math.min(d.step ?? 0, 4));
      setRestoredAt(timeAgo(d.updatedAt));
      setSavedOffline(Boolean(d.pending));
    }
  }, [draft.restored, kind, fromPoster]);

  // Save as people type.
  useEffect(() => {
    if (!ready.current || result) return;
    const touched = v.title || v.description || v.category_id || photos.length || v.contact_name;
    if (!touched) return;
    draft.save(v.title || (lost ? 'Lost item' : 'Found item'), v, photos, step, savedOffline);
    setSavedAt('just now');
  }, [v, photos, step]); // eslint-disable-line react-hooks/exhaustive-deps

  const sensitive = useMemo(() => Boolean(config?.categories.find((c) => c.id === v.category_id)?.is_sensitive), [config, v.category_id]);
  const popular = useMemo(() => (config?.locations ?? []).slice().sort((a, b) => a.sort_order - b.sort_order).slice(0, 6), [config]);
  const set = <K extends keyof ReportFormValues>(k: K, val: ReportFormValues[K]) => {
    setV((cur) => ({ ...cur, [k]: val }));
    if (errors[k as string]) setErrors((e) => { const n = { ...e }; delete n[k as string]; return n; });
  };

  function validate(): Record<string, string> {
    const check = reportInputSchema.safeParse({
      ...v, category_id: v.category_id || 0, location_id: v.location_id || null, photos: photos.map((p) => ({ type: p.type, size: p.size })),
      turnstileToken: token || 'pending', deviceId: deviceId(),
    });
    const errs = check.success ? {} : fieldErrors(check.error);
    if (!lost && config?.settings.require_found_photo === true && photos.length === 0) errs.photos = 'Add at least one photo of the item';
    return errs;
  }

  function stepErrors(n: number) {
    return Object.fromEntries(Object.entries(validate()).filter(([k]) => (FIELD_STEP[k] ?? 4) === n && k !== 'consent'));
  }

  function go(n: number) {
    setStep(n); setFormError('');
    requestAnimationFrame(() => { top.current?.scrollIntoView({ block: 'start' }); document.getElementById('step-heading')?.focus(); });
  }

  function next() {
    const errs = stepErrors(step);
    if (Object.keys(errs).length) {
      setErrors(errs);
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (step === 3) {
      // Before the review: is this post already up? (same kind, near-identical)
      api.findMatches({ kind, same_kind: true, category_id: v.category_id || null, location_id: v.location_id || null, colour: v.colour,
        brand: v.brand, occurred_on: v.occurred_on, text: `${v.title} ${v.description}` }).then(setDuplicates).catch(() => setDuplicates([]));
    }
    go(step + 1);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    if (step < 4) { next(); return; }
    const errs = validate();
    if (Object.keys(errs).length) {
      setErrors(errs);
      const first = Math.min(...Object.keys(errs).map((k) => FIELD_STEP[k] ?? 4));
      if (first < 4) { go(first); setFormError('Please fix the highlighted fields.'); return; }
      setFormError('Please fix the highlighted fields.');
      return;
    }
    if (!navigator.onLine) {
      // Never pretend it was sent: keep it on this phone, ready for when the connection returns.
      draft.save(v.title, v, photos, 4, true);
      await draft.flush();
      setSavedOffline(true);
      setFormError('');
      return;
    }
    if (!token) { setFormError('Please wait for the security check to finish, then try again.'); return; }
    setBusy(true); setProgress(null);
    try {
      const out = await api.submitReport(v, photos, { turnstileToken: token, deviceId: deviceId(), website: v.website },
        photos.length ? (done, total) => setProgress({ done, total }) : undefined);
      await draft.clear();
      await saveMine({ key: `post-${out.refCode}`, type: 'post', ref: out.refCode, title: v.title, kind, manageUrl: out.manageUrl, createdAt: new Date().toISOString() });
      setResult(out);
      window.scrollTo(0, 0);
    } catch (err) {
      const ae = err as ApiError;
      setErrors(ae.fields ?? {});
      setFormError(navigator.onLine ? ae.message : 'The connection dropped. Your report is saved on this phone. Send it when you are back online.');
      if (!navigator.onLine) { draft.save(v.title, v, photos, 4, true); setSavedOffline(true); }
      setResetKey((k) => k + 1); setToken('');
    } finally {
      setBusy(false); setProgress(null);
    }
  }

  async function startOver() {
    await draft.clear();
    setV(empty(kind)); setPhotos([]); setStep(0); setErrors({}); setRestoredAt(null); setSavedAt(null); setSavedOffline(false);
  }

  if (configLoading || draft.restored === undefined) return <PageLoader />;
  if (configError || !config) return <div className="mx-auto max-w-3xl px-4 pt-10"><LoadProblem error={configError ?? 'Could not load the form'} /></div>;
  if (result) {
    const place = [config.locations.find((l) => l.id === v.location_id)?.name, v.location_detail].filter(Boolean).join(', ') || null;
    return <Success kind={kind} result={result} email={Boolean(v.contact_email)} values={v} place={place} />;
  }
  const catName = config.categories.find((c) => c.id === v.category_id)?.name;
  const placeName = config.locations.find((l) => l.id === v.location_id)?.name;

  return (
    <div ref={top} className="mx-auto max-w-3xl scroll-mt-20 px-4 pt-8">
      <PageHeader
        title={lost ? 'Report a lost item' : 'Report a found item'}
        intro={lost
          ? 'Five short steps. We check for matches as you go, and your contact details are never shown publicly.'
          : 'Thank you for helping. Five short steps. Keep one detail private so we can check that whoever claims it is the real owner.'}
      />

      {restoredAt && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-raised p-3 pl-4 text-[15px]">
          <RotateCcw className="h-4 w-4 text-brand" aria-hidden="true" />
          <span className="flex-1">We restored your draft from {restoredAt}.</span>
          <button type="button" onClick={startOver} className="font-semibold text-brand hover:underline">Start over</button>
        </div>
      )}

      <ol className="mb-6 grid grid-cols-5 gap-1.5" aria-label="Progress">
        {STEPS.map((label, i) => (
          <li key={label} className="min-w-0">
            <button type="button" disabled={i > step} onClick={() => go(i)} aria-current={i === step ? 'step' : undefined}
              className="group block w-full text-left disabled:cursor-default">
              <span className={`block h-1.5 rounded-full ${i < step ? 'bg-found' : i === step ? 'bg-brand' : 'bg-line'}`} />
              <span className={`mt-1.5 hidden truncate text-[12px] font-semibold sm:block ${i === step ? 'text-ink' : 'text-muted'}`}>{label}</span>
            </button>
          </li>
        ))}
      </ol>

      <form onSubmit={submit} noValidate className="space-y-5">
        {formError && <Alert tone="error">{formError}</Alert>}
        <Honeypot value={v.website} onChange={(x) => set('website', x)} />
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="step-heading" tabIndex={-1} className="text-[22px] font-extrabold tracking-tight outline-none">
            <span className="mr-2 font-mono text-sm font-semibold text-brand">Step {step + 1} of 5</span><br className="sm:hidden" />{STEPS[step]}
          </h2>
          <SavedHint at={savedAt} />
        </div>

        {step === 0 && (
          <Section title={lost ? 'Describe what you lost' : 'Describe what you found'}>
            <TextField label="Item name" placeholder={lost ? 'For example: Blue backpack' : 'For example: Black Tecno phone'} maxLength={80}
              value={v.title} onChange={(e) => set('title', e.target.value)} error={errors.title} />
            <SelectField label="Category" value={v.category_id} onChange={(e) => set('category_id', e.target.value ? Number(e.target.value) : '')} error={errors.category_id}>
              <option value="">Choose a category</option>
              {config.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </SelectField>
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField label="Colour" optional maxLength={40} placeholder="For example: black" value={v.colour} onChange={(e) => set('colour', e.target.value)} error={errors.colour} />
              <TextField label="Brand or model" optional maxLength={60} placeholder="For example: Tecno Spark 10" value={v.brand} onChange={(e) => set('brand', e.target.value)} error={errors.brand} />
            </div>
            <TextArea label={lost ? 'Description' : 'Public description'} showCount maxLength={1000} rows={4}
              placeholder={lost ? 'For example: Black phone in a clear case, cracked corner, lost between the library and the cafeteria.' : 'For example: Black phone in a clear case, found on the library steps.'}
              hint={lost
                ? 'Describe it so others can recognise it. Leave out your phone number and email.'
                : 'Shown to everyone. Keep it general. Leave out names, ID numbers and anything only the owner should know.'}
              value={v.description} onChange={(e) => set('description', e.target.value)} error={errors.description} />
          </Section>
        )}

        {step === 1 && (
          <Section title={lost ? 'Where and when did you lose it?' : 'Where and when did you find it?'} description="Not sure? Choose the most likely place and add what you remember.">
            <div>
              <p className="mb-2 text-[15px] font-semibold">Common places</p>
              <div className="flex flex-wrap gap-2">
                {popular.map((l) => (
                  <button key={l.id} type="button" onClick={() => set('location_id', l.id)} aria-pressed={v.location_id === l.id}
                    className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${v.location_id === l.id ? 'border-brand bg-brand-soft text-brand-dark' : 'border-line bg-surface text-ink-soft hover:border-brand'}`}>{l.name}</button>
                ))}
              </div>
            </div>
            <SelectField label="Place on campus" value={v.location_id} onChange={(e) => set('location_id', e.target.value ? Number(e.target.value) : '')} error={errors.location_id}>
              <option value="">Choose a place</option>
              {config.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </SelectField>
            <TextField label="More detail about the place" optional maxLength={120} placeholder="For example: second-floor reading area, near the window"
              value={v.location_detail} onChange={(e) => set('location_detail', e.target.value)} error={errors.location_detail} />
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField label="Date" type="date" max={todayIso()} value={v.occurred_on} onChange={(e) => set('occurred_on', e.target.value)} error={errors.occurred_on} />
              <SelectField label="Time of day" value={v.occurred_time} onChange={(e) => set('occurred_time', e.target.value as ReportFormValues['occurred_time'])}>
                {OCCURRED_TIMES.map((t) => <option key={t} value={t}>{OCCURRED_TIME_LABELS[t]}</option>)}
              </SelectField>
            </div>
          </Section>
        )}

        {step === 2 && (
          <>
            <Section title="Photos" description={lost ? 'A photo of the item, or one like it, helps people recognise it.' : 'A clear photo helps the owner find it. We shrink photos before upload to save your data.'}>
              <PhotoPicker photos={photos} onChange={setPhotos} error={errors.photos} sensitive={sensitive} />
            </Section>
            <Section title="Private details" description="Only moderators see this. It is never shown publicly.">
              {lost ? (
                <TextArea label="Identifying marks" optional rows={3} maxLength={1000} showCount
                  placeholder="For example: sticker of a football club on the back, my initials inside the case"
                  hint="Anything that proves it is yours. It helps us confirm the right owner."
                  value={v.private_details} onChange={(e) => set('private_details', e.target.value)} error={errors.private_details} />
              ) : (
                <>
                  <div className="flex gap-3 rounded-xl bg-brand-soft p-4 text-[15px] text-brand-dark">
                    <KeyRound className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                    <p>Write one detail only the real owner would know, such as the lock-screen picture, what is inside, or a mark on the back. Anyone who claims the item must describe it.</p>
                  </div>
                  <TextField label="Hidden detail" maxLength={300} placeholder="For example: lock screen shows a red car"
                    value={v.hidden_detail} onChange={(e) => set('hidden_detail', e.target.value)} error={errors.hidden_detail} />
                  <TextArea label="Anything else we should know" optional rows={3} maxLength={1000}
                    hint="For example, where the item is now." value={v.private_details} onChange={(e) => set('private_details', e.target.value)} error={errors.private_details} />
                </>
              )}
            </Section>
          </>
        )}

        {step === 3 && (
          <Section title="How can we reach you?" description="Never shown publicly. Shared only with the other person once a claim is confirmed.">
            <TextField label="Your name" autoComplete="name" maxLength={80} value={v.contact_name} onChange={(e) => set('contact_name', e.target.value)} error={errors.contact_name} />
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField label="Email" type="email" autoComplete="email" inputMode="email" hint="We send your private link here."
                value={v.contact_email} onChange={(e) => set('contact_email', e.target.value)} error={errors.contact_email} />
              <TextField label="Phone or WhatsApp" type="tel" autoComplete="tel" inputMode="tel" placeholder="0803 123 4567"
                value={v.contact_phone} onChange={(e) => set('contact_phone', e.target.value)} error={errors.contact_phone} />
            </div>
            <fieldset>
              <legend className="mb-2 text-[15px] font-semibold">Best way to contact you</legend>
              <div className="flex flex-wrap gap-2">
                {(['email', 'whatsapp', 'phone'] as const).map((m) => (
                  <label key={m} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 text-[15px] font-medium ${v.preferred_contact === m ? 'border-brand bg-brand-soft' : 'border-line bg-surface'}`}>
                    <input type="radio" name="preferred" value={m} checked={v.preferred_contact === m} onChange={() => set('preferred_contact', m)} className="accent-brand" />
                    {m === 'email' ? 'Email' : m === 'whatsapp' ? 'WhatsApp' : 'Phone call'}
                  </label>
                ))}
              </div>
            </fieldset>
            {lost && (
              <div className="rounded-xl border border-line bg-raised p-4">
                <Checkbox checked={v.notify_matches} onChange={(c) => set('notify_matches', c)}
                  label={<><BellRing className="mr-1 inline h-4 w-4 align-[-2px] text-brand" aria-hidden="true" /><strong>Email me if a matching found item is posted.</strong> Needs an email address above. We email once per match, and stop when your post closes.</>} />
              </div>
            )}
            <p className="flex gap-2 rounded-xl bg-raised p-3 text-sm text-ink-soft"><ShieldCheck className="h-4 w-4 shrink-0 text-found" aria-hidden="true" />The hub never asks for passwords, PINs or money, and nobody from the team will.</p>
          </Section>
        )}

        {step === 4 && (
          <>
            {duplicates.length > 0 && (
              <div role="status" className="rounded-2xl border-2 border-pending/50 bg-pending-soft p-4 sm:p-5">
                <p className="text-[17px] font-bold">Is this already posted?</p>
                <p className="mb-3 mt-1 text-[15px] text-ink-soft">A very similar {lost ? 'lost' : 'found'}-item post is already up. If it is yours, you don’t need a second one. If it’s a different item, carry on.</p>
                <MatchList items={duplicates} newTab />
              </div>
            )}
            <section className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface" aria-label="Your report">
              <Review title="What is it?" onEdit={() => go(0)} rows={[['Item', v.title], ['Category', catName], ['Colour', v.colour], ['Brand', v.brand], ['Description', v.description]]} />
              <Review title="Where and when" onEdit={() => go(1)} rows={[['Place', [placeName, v.location_detail].filter(Boolean).join(', ')], ['Date', formatDate(v.occurred_on)], ['Time', OCCURRED_TIME_LABELS[v.occurred_time]]]} />
              <Review title="Photos and private details" onEdit={() => go(2)} rows={[['Photos', photos.length ? `${photos.length} added${sensitive ? ' (kept private)' : ''}` : 'None'], [lost ? 'Identifying marks' : 'Hidden detail', lost ? v.private_details || 'None' : v.hidden_detail], ...(!lost && v.private_details ? [['Notes', v.private_details] as [string, string]] : [])]} privateNote />
              <Review title="Contact" onEdit={() => go(3)} rows={[['Name', v.contact_name], ['Email', v.contact_email], ['Phone', v.contact_phone], ['Prefers', v.preferred_contact === 'whatsapp' ? 'WhatsApp' : v.preferred_contact === 'phone' ? 'Phone call' : 'Email'], ...(lost ? [['Match alerts', v.notify_matches ? 'On' : 'Off'] as [string, string]] : [])]} privateNote />
            </section>
            {savedOffline && !online && (
              <Alert tone="warning" title="Saved on this phone, not sent yet">
                You are offline. Your draft is saved on this device and will be ready to submit when you reconnect.
              </Alert>
            )}
            {savedOffline && online && (
              <Alert tone="success" title="You’re back online">Your report is ready. Tap “Send for review” to post it.</Alert>
            )}
            <div className="space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <Checkbox checked={v.consent} onChange={(c) => set('consent', c)} error={errors.consent}
                label={<>I agree to the <Link to="/safety" target="_blank" className="font-semibold text-brand underline">privacy notice</Link>. My contact details are kept private and shared only with the other person once a claim is confirmed.</>} />
              {online && <Turnstile onToken={setToken} resetKey={resetKey} />}
              {progress && progress.total > 0 && (
                <div aria-live="polite">
                  <div className="mb-1 flex justify-between text-sm"><span>Uploading photos</span><span>{Math.round((progress.done / progress.total) * 100)}%</span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>
                </div>
              )}
              <Button type="submit" size="lg" loading={busy} className="w-full" variant={lost ? 'lost' : 'found'} icon={online ? <Send className="h-5 w-5" /> : <Save className="h-5 w-5" />}>
                {busy ? 'Sending…' : online ? 'Send for review' : 'Save to send later'}
              </Button>
              <p className="flex items-center justify-center gap-1.5 text-center text-sm text-muted"><Lock className="h-4 w-4" />A moderator checks every post before it appears.</p>
            </div>
          </>
        )}

        {step < 4 && (
          <div className="flex items-center gap-3">
            {step > 0 && <Button variant="secondary" onClick={() => go(step - 1)} icon={<ArrowLeft className="h-4 w-4" />}>Back</Button>}
            <Button type="submit" className="ml-auto min-w-36" icon={<ArrowRight className="h-4 w-4" />}>{step === 3 ? 'Review' : 'Next'}</Button>
          </div>
        )}
        {step === 4 && <Button variant="ghost" onClick={() => go(3)} icon={<ArrowLeft className="h-4 w-4" />}>Back</Button>}

        {matches.length > 0 && step < 4 && (
          <div role="status" className="rounded-2xl border-2 border-brand/50 bg-brand-soft p-4 sm:p-5">
            <p className="flex items-start gap-2 text-[17px] font-bold text-ink">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
              {lost
                ? `${matches.length === 1 ? '1 found item looks' : `${matches.length} found items look`} like yours`
                : `${matches.length === 1 ? 'Someone may be' : `${matches.length} people may be`} looking for this`}
            </p>
            <p className="mb-3 mt-1 text-[15px] text-ink-soft">
              {lost
                ? 'Check them now. If one is yours, open it and tap “This is mine”. Your draft is saved, so you can come back.'
                : 'Post it anyway. Once it is approved, the owner is told straight away.'}
            </p>
            <MatchList items={matches} newTab />
          </div>
        )}
      </form>
    </div>
  );
}

function Review({ title, rows, onEdit, privateNote }: { title: string; rows: [string, string | undefined][]; onEdit: () => void; privateNote?: boolean }) {
  return (
    <div className="p-4 sm:p-5">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-bold">{title}{privateNote && <span className="ml-2 text-xs font-semibold text-muted">Private</span>}</h3>
        <button type="button" onClick={onEdit} className="text-sm font-semibold text-brand hover:underline">Edit</button>
      </div>
      <dl className="grid gap-x-4 gap-y-1 text-[15px] sm:grid-cols-[150px_1fr]">
        {rows.filter(([, val]) => val).map(([k, val]) => (
          <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="mb-1 break-words sm:mb-0">{val}</dd></div>
        ))}
      </dl>
    </div>
  );
}

function Success({ kind, result, email, values, place }: {
  kind: Kind; result: SubmitReportResult; email: boolean; values: ReportFormValues; place: string | null;
}) {
  const [matches, setMatches] = useState<MatchItem[] | null>(null);
  useEffect(() => {
    api.findMatches({
      kind, category_id: values.category_id || null, location_id: values.location_id || null, colour: values.colour,
      brand: values.brand, occurred_on: values.occurred_on, text: `${values.title} ${values.description}`,
    }).then(setMatches).catch(() => setMatches([]));
  }, [kind, values]);
  const lost = kind === 'lost';

  return (
    <div className="mx-auto max-w-5xl px-4 pt-10">
      <div className="grid gap-8 lg:grid-cols-[1fr_1.05fr] lg:items-start">
        <div className="space-y-5">
          <div>
            <CheckCircle2 className="h-12 w-12 text-found" aria-hidden="true" />
            <h1 className="mt-3 text-[30px] font-extrabold leading-tight tracking-tight">Your report is in</h1>
            <p className="mt-2 text-[16px] text-ink-soft">
              A moderator will check it soon, and it appears on the site once approved. Your reference code is{' '}
              <strong className="font-mono text-ink">{result.refCode}</strong>.
            </p>
          </div>

          {matches && matches.length > 0 && (
            <section aria-labelledby="matches-now" className="rounded-2xl border-2 border-brand/50 bg-brand-soft p-4 sm:p-5">
              <h2 id="matches-now" className="flex items-center gap-2 text-lg font-bold"><Sparkles className="h-5 w-5 text-brand" aria-hidden="true" />
                {lost ? 'Possible matches right now' : 'People who may be looking for this'}
              </h2>
              <p className="mb-3 mt-1 text-[15px] text-ink-soft">
                {lost ? 'One of these could be yours. Open it and tap “This is mine”.' : 'Once your post is approved, they can find it and send a claim.'}
              </p>
              <MatchList items={matches} />
            </section>
          )}
          {lost && matches && matches.length === 0 && (
            <p className="flex gap-2 rounded-xl border border-line bg-surface p-4 text-[15px] text-ink-soft">
              <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
              {email && values.notify_matches
                ? 'Nothing matches yet. The moment a found item like yours is posted, we will email you.'
                : 'Nothing matches yet. Check back here, or search the found items from time to time.'}
            </p>
          )}

          {result.manageUrl && (
            <div className="rounded-2xl border-2 border-signal bg-pending-soft p-5">
              <h2 className="flex items-center gap-2 text-lg font-bold"><KeyRound className="h-5 w-5" aria-hidden="true" />Save your private link</h2>
              <p className="mt-1.5 text-[15px] text-ink-soft">
                Use it to edit, close or renew your post. Anyone with this link can change your post, so don’t share it.
                {email ? ' We have also emailed it to you.' : ' You did not give an email, so copy it now. We cannot send it again.'}
              </p>
              <p className="mt-3 break-all rounded-lg bg-surface p-3 font-mono text-sm">{result.manageUrl}</p>
              <div className="mt-3 flex flex-wrap gap-2"><CopyButton text={result.manageUrl} label="Copy private link" /></div>
            </div>
          )}
          {result.photoErrors > 0 && <Alert tone="warning">{result.photoErrors} photo(s) did not upload. Your post was still sent.</Alert>}
          <div className="grid gap-3 sm:grid-cols-2">
            <LinkButton to="/browse" variant="secondary">Browse items</LinkButton>
            <LinkButton to={lost ? '/browse?kind=found' : '/'} variant="primary">{lost ? 'Check what has been found' : 'Back to home'}</LinkButton>
          </div>
        </div>

        <section aria-labelledby="ticket-heading">
          <h2 id="ticket-heading" className="text-lg font-bold">Your claim ticket</h2>
          <p className="mb-3 mt-1 text-[15px] text-muted">Save it to your gallery. The code opens your post once it is live. It does not contain your private link.</p>
          <ImageCard filename={`claim-ticket-${result.refCode}.png`} alt={`Claim ticket for ${values.title}, reference ${result.refCode}`}
            make={() => drawTicket({ kind, refCode: result.refCode, title: values.title, place, date: values.occurred_on })} />
        </section>
      </div>
    </div>
  );
}
