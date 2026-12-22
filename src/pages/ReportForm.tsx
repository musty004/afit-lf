import { BellRing, CheckCircle2, KeyRound, Lock, Sparkles } from 'lucide-react';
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
import { todayIso } from '@/lib/format';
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

export function ReportForm({ kind }: { kind: Kind }) {
  const lost = kind === 'lost';
  useDocumentTitle(lost ? 'Report a lost item' : 'Report a found item');
  const { config, loading: configLoading, error: configError } = usePublicConfig();
  const [params] = useSearchParams();
  const [v, setV] = useState<ReportFormValues>(() => {
    const start = empty(kind);
    const fromPoster = Number(params.get('location'));
    return fromPoster > 0 ? { ...start, location_id: fromPoster } : start;
  });
  const matches = useLiveMatches(v);
  const [photos, setPhotos] = useState<Blob[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [token, setToken] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SubmitReportResult | null>(null);
  const top = useRef<HTMLDivElement>(null);

  const sensitive = useMemo(() => Boolean(config?.categories.find((c) => c.id === v.category_id)?.is_sensitive), [config, v.category_id]);
  const set = <K extends keyof ReportFormValues>(k: K, val: ReportFormValues[K]) => {
    setV((cur) => ({ ...cur, [k]: val }));
    if (errors[k as string]) setErrors((e) => { const n = { ...e }; delete n[k as string]; return n; });
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    const photoMeta = photos.map((p) => ({ type: p.type, size: p.size }));
    const check = reportInputSchema.safeParse({
      ...v, category_id: v.category_id || 0, location_id: v.location_id || null, photos: photoMeta,
      turnstileToken: token || 'pending', deviceId: deviceId(),
    });
    const errs = check.success ? {} : fieldErrors(check.error);
    if (!lost && config?.settings.require_found_photo === true && photos.length === 0) errs.photos = 'Add at least one photo of the item';
    if (Object.keys(errs).length) {
      setErrors(errs);
      setFormError('Please fix the highlighted fields.');
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (!token) { setFormError('Please wait for the security check to finish, then try again.'); return; }
    setBusy(true);
    try {
      const out = await api.submitReport(v, photos, { turnstileToken: token, deviceId: deviceId(), website: v.website });
      setResult(out);
      top.current?.scrollIntoView();
      window.scrollTo(0, 0);
    } catch (err) {
      const ae = err as ApiError;
      setErrors(ae.fields ?? {});
      setFormError(ae.message);
      setResetKey((k) => k + 1); setToken('');
    } finally {
      setBusy(false);
    }
  }

  if (configLoading) return <PageLoader />;
  if (configError || !config) return <div className="mx-auto max-w-3xl px-4 pt-10"><Alert tone="error">{configError ?? 'Could not load the form'}</Alert></div>;
  if (result) {
    const place = [config.locations.find((l) => l.id === v.location_id)?.name, v.location_detail].filter(Boolean).join(', ') || null;
    return <Success kind={kind} result={result} email={Boolean(v.contact_email)} values={v} place={place} />;
  }

  return (
    <div ref={top} className="mx-auto max-w-3xl px-4 pt-8">
      <PageHeader
        title={lost ? 'Report a lost item' : 'Report a found item'}
        intro={lost
          ? 'Tell people what you lost. A moderator checks your post before it goes live, and your contact details stay private.'
          : 'Thank you for helping. Describe what you found. Keep one detail private so we can check that the person who claims it is the real owner.'}
      />
      <form onSubmit={submit} noValidate className="space-y-5">
        {formError && <Alert tone="error">{formError}</Alert>}
        <Honeypot value={v.website} onChange={(x) => set('website', x)} />

        <Section step={1} title="What is it?">
          <TextField label="Item name" placeholder={lost ? 'For example: Blue backpack' : 'For example: Black Tecno phone'} maxLength={80}
            value={v.title} onChange={(e) => set('title', e.target.value)} error={errors.title} />
          <SelectField label="Category" value={v.category_id} onChange={(e) => set('category_id', e.target.value ? Number(e.target.value) : '')} error={errors.category_id}>
            <option value="">Choose a category</option>
            {config.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Colour" optional maxLength={40} value={v.colour} onChange={(e) => set('colour', e.target.value)} error={errors.colour} />
            <TextField label="Brand or model" optional maxLength={60} value={v.brand} onChange={(e) => set('brand', e.target.value)} error={errors.brand} />
          </div>
          <TextArea label={lost ? 'Description' : 'Public description'} showCount maxLength={1000}
            hint={lost
              ? 'Describe it so others can recognise it. Do not include your phone number or email.'
              : 'Shown to everyone. Describe it in general terms. Leave out names, ID numbers and anything only the owner should know.'}
            value={v.description} onChange={(e) => set('description', e.target.value)} error={errors.description} />
        </Section>

        <Section step={2} title={lost ? 'Where and when did you lose it?' : 'Where and when did you find it?'}>
          <SelectField label="Place on campus" value={v.location_id} onChange={(e) => set('location_id', e.target.value ? Number(e.target.value) : '')} error={errors.location_id}>
            <option value="">Choose a place</option>
            {config.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </SelectField>
          <TextField label="More detail about the place" optional maxLength={120} placeholder="For example: second floor reading area"
            value={v.location_detail} onChange={(e) => set('location_detail', e.target.value)} error={errors.location_detail} />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Date" type="date" max={todayIso()} value={v.occurred_on} onChange={(e) => set('occurred_on', e.target.value)} error={errors.occurred_on} />
            <SelectField label="Time of day" value={v.occurred_time} onChange={(e) => set('occurred_time', e.target.value as ReportFormValues['occurred_time'])}>
              {OCCURRED_TIMES.map((t) => <option key={t} value={t}>{OCCURRED_TIME_LABELS[t]}</option>)}
            </SelectField>
          </div>
        </Section>

        {matches.length > 0 && (
          <div role="status" className="rounded-2xl border-2 border-brand/50 bg-brand-soft p-4 sm:p-5">
            <p className="flex items-start gap-2 text-[17px] font-bold text-ink">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
              {lost
                ? `${matches.length === 1 ? '1 found item looks' : `${matches.length} found items look`} like yours`
                : `${matches.length === 1 ? 'Someone may be' : `${matches.length} people may be`} looking for this`}
            </p>
            <p className="mb-3 mt-1 text-[15px] text-ink-soft">
              {lost
                ? 'Check them now. If one is yours, open it and tap “This is mine”. You can still post your report too.'
                : 'Post it anyway. Once it is approved, the owner is told straight away.'}
            </p>
            <MatchList items={matches} newTab />
          </div>
        )}

        <Section step={3} title="Private details" description="Only the moderators see this. It is never shown publicly.">
          {lost ? (
            <TextArea label="Identifying marks" optional rows={3} maxLength={1000} showCount
              hint="Stickers, scratches, what was inside, or anything that proves it is yours. This helps us confirm the right owner."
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
                hint="For example, the full description, or where the item is now."
                value={v.private_details} onChange={(e) => set('private_details', e.target.value)} error={errors.private_details} />
            </>
          )}
        </Section>

        <Section step={4} title="Photos" description={lost ? 'A photo of the item, or one like it, helps people recognise it.' : 'A clear photo helps the owner find it.'}>
          <PhotoPicker photos={photos} onChange={setPhotos} error={errors.photos} sensitive={sensitive} />
        </Section>

        <Section step={5} title="How can we reach you?" description="Never shown publicly. We only share it with the other person once a claim is confirmed.">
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
        </Section>

        <div className="space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <Checkbox checked={v.consent} onChange={(c) => set('consent', c)} error={errors.consent}
            label={<>I agree to the <Link to="/safety" target="_blank" className="font-semibold text-brand underline">privacy notice</Link>. My contact details are kept private and shared only with the other person once a claim is confirmed.</>} />
          <Turnstile onToken={setToken} resetKey={resetKey} />
          <Button type="submit" size="lg" loading={busy} className="w-full" variant={lost ? 'lost' : 'found'}>
            {busy ? 'Sending…' : 'Send for review'}
          </Button>
          <p className="flex items-center justify-center gap-1.5 text-center text-sm text-muted"><Lock className="h-4 w-4" />A moderator checks every post before it appears.</p>
        </div>
      </form>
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
