import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CLAIMABLE_STATUSES } from '@shared/logic.ts';
import { claimInputSchema, fieldErrors } from '@shared/schemas.ts';
import { Turnstile } from '@/components/Turnstile';
import { Alert } from '@/components/ui/Alert';
import { KindBadge } from '@/components/ui/Badge';
import { Button, LinkButton } from '@/components/ui/Button';
import { Checkbox, Honeypot, TextArea, TextField } from '@/components/ui/Field';
import { EmptyState, PageHeader, Section } from '@/components/ui/Misc';
import { PageLoader } from '@/components/ui/Spinner';
import { ApiError, api, type ClaimFormValues } from '@/lib/api';
import { deviceId } from '@/lib/device';
import { formatDate } from '@/lib/format';
import { useAsync, useDocumentTitle } from '@/lib/hooks';
import { timeAgo } from '@/lib/format';
import { useDraft } from '@/lib/local';
import { useOnline } from '@/lib/offline';
import { LoadProblem } from '@/components/LoadProblem';

export function ClaimPage() {
  const { ref = '' } = useParams();
  const { data: item, loading, error } = useAsync(() => api.getReport(ref), [ref]);
  const isClaim = item?.kind === 'found';
  useDocumentTitle(isClaim ? 'Claim an item' : 'I found this');
  const [v, setV] = useState<ClaimFormValues>({
    report_ref: ref.toUpperCase(), claimant_name: '', claimant_email: '', claimant_phone: '', preferred_contact: 'email',
    description: '', hidden_answer: '', consent: false, website: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [token, setToken] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const online = useOnline();
  const REF = ref.toUpperCase();
  const draft = useDraft<ClaimFormValues>(`claim-${REF}`, 'claim', `/claim/${REF}`);
  const [restoredAt, setRestoredAt] = useState<string | null>(null);
  const [savedOffline, setSavedOffline] = useState(false);
  const ready = useRef(false);

  useEffect(() => {
    if (draft.restored === undefined || ready.current) return;
    ready.current = true;
    if (draft.restored) {
      setV({ ...draft.restored.values, consent: false, website: '' });
      setRestoredAt(timeAgo(draft.restored.updatedAt));
      setSavedOffline(draft.restored.pending);
    }
  }, [draft.restored]);

  useEffect(() => {
    if (!ready.current || done) return;
    if (v.description || v.hidden_answer || v.claimant_name) draft.save(`${isClaim ? 'Claim for' : 'Sighting of'} ${item?.title ?? REF}`, v, [], 0, savedOffline);
  }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof ClaimFormValues>(k: K, val: ClaimFormValues[K]) => {
    setV((c) => ({ ...c, [k]: val }));
    setErrors((e) => { const n = { ...e }; delete n[k as string]; return n; });
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    const check = claimInputSchema.safeParse({ ...v, turnstileToken: token || 'pending', deviceId: deviceId() });
    const errs = check.success ? {} : fieldErrors(check.error);
    if (isClaim && v.hidden_answer.trim().length < 2) errs.hidden_answer = 'Answer the question about the item';
    if (Object.keys(errs).length) {
      setErrors(errs); setFormError('Please fix the highlighted fields.');
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (!navigator.onLine) {
      // Never pretend it was sent: it stays on this phone until the connection returns.
      draft.save(`${isClaim ? 'Claim for' : 'Sighting of'} ${item?.title ?? REF}`, v, [], 0, true);
      await draft.flush();
      setSavedOffline(true);
      return;
    }
    if (!token) { setFormError('Please wait for the security check to finish, then try again.'); return; }
    setBusy(true);
    try {
      const out = await api.submitClaim(v, { turnstileToken: token, deviceId: deviceId(), website: v.website });
      await draft.clear();
      setDone(out.refCode); window.scrollTo(0, 0);
    } catch (err) {
      const ae = err as ApiError;
      setErrors(ae.fields ?? {}); setFormError(ae.message); setResetKey((k) => k + 1); setToken('');
    } finally { setBusy(false); }
  }

  if (loading) return <PageLoader />;
  if (error) return <div className="mx-auto max-w-3xl px-4 pt-10"><LoadProblem error={error} /></div>;
  if (!item) return <div className="mx-auto max-w-3xl px-4 pt-10"><EmptyState title="We could not find this item" action={<LinkButton to="/browse">Browse items</LinkButton>} /></div>;
  if (!CLAIMABLE_STATUSES.includes(item.status)) {
    return (
      <div className="mx-auto max-w-3xl px-4 pt-10">
        <EmptyState title="This item is no longer taking claims" action={<LinkButton to={`/item/${item.ref_code}`}>Back to the item</LinkButton>}>
          The owner may already have been found. If you think this is a mistake, contact the team.
        </EmptyState>
      </div>
    );
  }

  if (done) {
    return (
      <div className="mx-auto max-w-2xl px-4 pt-10">
        <div className="rounded-2xl border border-line bg-surface p-6 text-center sm:p-8">
          <CheckCircle2 className="mx-auto h-14 w-14 text-found" aria-hidden="true" />
          <h1 className="mt-3 text-2xl font-extrabold">Thank you, we got your message</h1>
          <p className="mt-2 text-ink-soft">
            {isClaim ? 'A moderator will compare your answer with what the finder told us, then contact you.' : 'A moderator will pass your message to the owner.'}
          </p>
          <p className="mt-5 text-sm font-semibold uppercase tracking-wide text-muted">Your reference</p>
          <p className="mt-1 text-3xl font-extrabold tracking-wider text-brand">{done}</p>
          <p className="mx-auto mt-5 max-w-md text-sm text-muted">Items are only handed over in person, in a public place, after an ID check. Nobody from the team will ever ask you to pay.</p>
          <div className="mt-6"><LinkButton to="/browse" variant="secondary">Back to all items</LinkButton></div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pt-8">
      <PageHeader title={isClaim ? 'Is this yours?' : 'Did you find this?'}
        intro={isClaim
          ? 'Tell us about your item. A moderator checks every claim before putting you in touch with the finder.'
          : 'Tell us where you found it. A moderator will check and put you in touch with the owner.'} />

      <Link to={`/item/${item.ref_code}`} className="mb-5 flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 hover:border-brand/40">
        <KindBadge kind={item.kind} />
        <span className="min-w-0 flex-1"><span className="block truncate font-bold">{item.title}</span>
          <span className="text-sm text-muted">{item.location ?? item.location_detail} · {formatDate(item.occurred_on)} · {item.ref_code}</span></span>
      </Link>

      <form onSubmit={submit} noValidate className="space-y-5">
        {formError && <Alert tone="error">{formError}</Alert>}
        {restoredAt && !savedOffline && <Alert tone="info">We restored the claim you started {restoredAt}.</Alert>}
        <Honeypot value={v.website} onChange={(x) => set('website', x)} />
        <Section step={1} title={isClaim ? 'Prove it is yours' : 'About the item you found'}>
          <TextArea label={isClaim ? 'Describe your item in detail' : 'Where and when did you find it?'} showCount maxLength={1000}
            hint={isClaim ? 'Colour, brand, case, stickers, scratches, what was inside. The more detail, the faster we can confirm.' : 'Tell us where it is now, and anything that matches the owner’s description.'}
            value={v.description} onChange={(e) => set('description', e.target.value)} error={errors.description} />
          {isClaim && (
            <>
              <div className="flex gap-3 rounded-xl bg-brand-soft p-4 text-[15px] text-brand-dark">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <p>The finder gave us one detail that only the owner would know. We won’t say what it is.</p>
              </div>
              <TextArea label="What detail would only the owner know?" rows={2} maxLength={300}
                hint="For example: the lock-screen picture, what is inside, or a mark that isn’t in the photos."
                value={v.hidden_answer} onChange={(e) => set('hidden_answer', e.target.value)} error={errors.hidden_answer} />
            </>
          )}
        </Section>

        <Section step={2} title="How can we reach you?" description="Shared only with the other person once a moderator confirms your message.">
          <TextField label="Your name" autoComplete="name" maxLength={80} value={v.claimant_name} onChange={(e) => set('claimant_name', e.target.value)} error={errors.claimant_name} />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Email" type="email" autoComplete="email" value={v.claimant_email} onChange={(e) => set('claimant_email', e.target.value)} error={errors.claimant_email} />
            <TextField label="Phone or WhatsApp" type="tel" autoComplete="tel" placeholder="0803 123 4567" value={v.claimant_phone} onChange={(e) => set('claimant_phone', e.target.value)} error={errors.claimant_phone} />
          </div>
          <fieldset>
            <legend className="mb-2 text-[15px] font-semibold">Best way to contact you</legend>
            <div className="flex flex-wrap gap-2">
              {(['email', 'whatsapp', 'phone'] as const).map((m) => (
                <label key={m} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 text-[15px] font-medium ${v.preferred_contact === m ? 'border-brand bg-brand-soft' : 'border-line bg-surface'}`}>
                  <input type="radio" name="preferred" checked={v.preferred_contact === m} onChange={() => set('preferred_contact', m)} className="accent-brand" />
                  {m === 'email' ? 'Email' : m === 'whatsapp' ? 'WhatsApp' : 'Phone call'}
                </label>
              ))}
            </div>
          </fieldset>
        </Section>

        <div className="space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <Checkbox checked={v.consent} onChange={(c) => set('consent', c)} error={errors.consent}
            label={<>I agree to the <Link to="/safety" target="_blank" className="font-semibold text-brand underline">privacy notice</Link>, and I understand I must show my ID at handover.</>} />
          {savedOffline && !online && (
            <Alert tone="warning" title="Saved on this phone, not sent yet">You are offline. Your claim is saved on this device and will be ready to submit when you reconnect.</Alert>
          )}
          {savedOffline && online && <Alert tone="success" title="You’re back online">Your claim is ready. Tap the button to send it.</Alert>}
          {online && <Turnstile onToken={setToken} resetKey={resetKey} />}
          <Button type="submit" size="lg" loading={busy} className="w-full">{busy ? 'Sending…' : !online ? 'Save to send later' : isClaim ? 'Send my claim' : 'Tell the owner'}</Button>
        </div>
      </form>
    </div>
  );
}
