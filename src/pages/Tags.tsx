import { BellRing, CheckCircle2, EyeOff, FileDown, HeartHandshake, KeyRound, MapPin, Printer, QrCode, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { fieldErrors, tagCreateSchema, tagScanSchema } from '@shared/schemas.ts';
import { CopyButton } from '@/components/CopyButton';
import { ImageCard } from '@/components/ImageCard';
import { LogoMark } from '@/components/Logo';
import { Turnstile } from '@/components/Turnstile';
import { Alert } from '@/components/ui/Alert';
import { Button, LinkButton } from '@/components/ui/Button';
import { Checkbox, Honeypot, SelectField, TextArea, TextField } from '@/components/ui/Field';
import { EmptyState, PageHeader, Section } from '@/components/ui/Misc';
import { ConfirmModal } from '@/components/ui/Modal';
import { PageLoader, Spinner } from '@/components/ui/Spinner';
import { ApiError, api, type TagCreateValues, type TagScanValues, type TagView } from '@/lib/api';
import { drawSticker, drawStickerSheetPdf, qrSvg } from '@/lib/cards';
import { saveMine } from '@/lib/local';
import { usePublicConfig } from '@/lib/config-context';
import { deviceId } from '@/lib/device';
import { formatDate, timeAgo } from '@/lib/format';
import { useAsync, useDocumentTitle } from '@/lib/hooks';

/** A sticker drawn on screen. */
export function StickerImage({ code, target, className = '' }: { code: string; target?: string; className?: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let made = '';
    drawSticker(code, target).then((b) => { made = URL.createObjectURL(b); setUrl(made); }).catch(() => {});
    return () => { if (made) URL.revokeObjectURL(made); };
  }, [code, target]);
  return url ? <img src={url} alt={`QR tag sticker ${code}`} className={className} /> : <div className={`flex aspect-[600/780] items-center justify-center ${className}`}><Spinner /></div>;
}

/** Eight stickers on one page, about 5 cm wide each. Only shown when printing. */
function StickerSheet({ code }: { code: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let made = '';
    drawSticker(code).then((b) => { made = URL.createObjectURL(b); setUrl(made); }).catch(() => {});
    return () => { if (made) URL.revokeObjectURL(made); };
  }, [code]);
  return (
    <div className="print-sheet" aria-hidden="true">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 50mm)', gap: '8mm', justifyContent: 'center', paddingTop: '6mm' }}>
        {url && Array.from({ length: 9 }).map((_, i) => <img key={i} src={url} alt="" style={{ width: '50mm', height: 'auto' }} />)}
      </div>
      <p style={{ textAlign: 'center', font: '12px sans-serif', color: '#555', marginTop: '6mm' }}>Cut along the outline. Clear tape over the sticker keeps it waterproof.</p>
    </div>
  );
}

const how = [
  { Icon: QrCode, t: 'Make a tag in a minute', d: 'Give your item a name and your email. No account, no app.' },
  { Icon: Printer, t: 'Print and stick it on', d: 'Calculator, ID holder, laptop, keys, bag. Clear tape keeps it safe.' },
  { Icon: BellRing, t: 'A finder scans it', d: 'They tell you where they found it. You get an email straight away.' },
  { Icon: ShieldCheck, t: 'Your details stay private', d: 'The finder never sees your email or number. You choose whether to reply.' },
];

/** Downloads the A4 PDF sheet of nine stickers. */
function PdfButton({ code, variant = 'primary' }: { code: string; variant?: 'primary' | 'secondary' }) {
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true);
    try {
      const blob = await drawStickerSheetPdf(code);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `qr-tag-sheet-${code}.pdf`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } finally { setBusy(false); }
  }
  return <Button variant={variant} onClick={download} loading={busy} icon={<FileDown className="h-5 w-5" />}>Download PDF sheet</Button>;
}

function ShareTips() {
  return (
    <details className="rounded-xl border border-line bg-surface p-4 text-[15px]">
      <summary className="cursor-pointer font-semibold">Tips for using your sticker</summary>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-ink-soft">
        <li>Print at 100% (“Actual size”) so the code scans easily. Any business centre can print the PDF.</li>
        <li>Stick it where it won’t rub off, then cover it with clear tape.</li>
        <li>Put stickers on several things. One tag can go on as many stickers as you like.</li>
        <li>Tell friends: anyone with a phone camera can scan it. No app is needed.</li>
      </ul>
    </details>
  );
}

// ---------------------------------------------------------------------------
// /tags: explain and create
// ---------------------------------------------------------------------------
export function TagsPage() {
  useDocumentTitle('QR tags');
  const [v, setV] = useState<TagCreateValues>({ label: '', note: '', category_id: '', owner_name: '', owner_email: '', consent: false, website: '' });
  const { config } = usePublicConfig();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [token, setToken] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ code: string; manageUrl: string | null } | null>(null);
  const set = <K extends keyof TagCreateValues>(k: K, val: TagCreateValues[K]) => {
    setV((c) => ({ ...c, [k]: val }));
    if (errors[k as string]) setErrors((e) => { const n = { ...e }; delete n[k as string]; return n; });
  };

  async function submit(e: FormEvent) {
    e.preventDefault(); setFormError('');
    const check = tagCreateSchema.safeParse({ action: 'create', ...v, category_id: v.category_id || null, turnstileToken: token || 'pending', deviceId: deviceId() });
    if (!check.success) {
      setErrors(fieldErrors(check.error)); setFormError('Please fix the highlighted fields.');
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (!token) { setFormError('Please wait for the security check to finish, then try again.'); return; }
    setBusy(true);
    try {
      const out = await api.createTag(v, { turnstileToken: token, deviceId: deviceId(), website: v.website });
      await saveMine({ key: `tag-${out.code}`, type: 'tag', ref: out.code, title: v.label, manageUrl: out.manageUrl, createdAt: new Date().toISOString() });
      setDone(out);
      window.scrollTo(0, 0);
    } catch (err) {
      const ae = err as ApiError; setErrors(ae.fields ?? {}); setFormError(ae.message); setResetKey((k) => k + 1); setToken('');
    } finally { setBusy(false); }
  }

  if (done) return <TagReady code={done.code} manageUrl={done.manageUrl} label={v.label} />;

  return (
    <div className="mx-auto max-w-5xl px-4 pt-10">
      <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-start">
        <div>
          <h1 className="text-[34px] font-extrabold leading-[1.08] tracking-tight sm:text-[44px]">Tag your things before you lose them</h1>
          <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-ink-soft">
            A free QR sticker for your calculator, ID holder, laptop or keys. Whoever finds it scans the code and you get an email, without either of you sharing a phone number.
          </p>
          <ul className="mt-8 grid gap-5 sm:grid-cols-2">
            {how.map(({ Icon, t, d }) => (
              <li key={t} className="flex gap-3">
                <Icon className="mt-0.5 h-6 w-6 shrink-0 text-brand" aria-hidden="true" />
                <span><span className="block font-bold">{t}</span><span className="text-[15px] text-ink-soft">{d}</span></span>
              </li>
            ))}
          </ul>
        </div>
        <div className="mx-auto w-full max-w-[280px] rotate-2 lg:mt-4">
          <StickerImage code="TG-K7M3QX" target={`${location.origin}/tags`} className="w-full drop-shadow-[0_30px_40px_rgb(0_0_0/0.45)]" />
          <p className="mt-3 -rotate-2 text-center text-sm text-muted">A sample sticker</p>
        </div>
      </div>

      <form onSubmit={submit} noValidate className="mt-12 max-w-3xl space-y-5">
        {formError && <Alert tone="error">{formError}</Alert>}
        <Honeypot value={v.website} onChange={(x) => set('website', x)} />
        <Section step={1} title="What are you tagging?">
          <TextField label="Item name" placeholder="For example: Casio calculator" maxLength={60}
            hint="Shown to whoever scans the tag. Keep it general." value={v.label} onChange={(e) => set('label', e.target.value)} error={errors.label} />
          <SelectField label="Category" optional value={v.category_id} onChange={(e) => set('category_id', e.target.value ? Number(e.target.value) : '')}>
            <option value="">Choose a category</option>
            {config?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
          <TextArea label="Note for the finder" optional rows={2} maxLength={200} showCount
            placeholder="For example: Please drop it at the library front desk. Thank you!"
            hint="Shown to the finder. Leave out phone numbers and emails." value={v.note} onChange={(e) => set('note', e.target.value)} error={errors.note} />
        </Section>
        <Section step={2} title="Where should we tell you?" description="Private. The finder never sees it.">
          <TextField label="Your name" autoComplete="name" maxLength={80} value={v.owner_name} onChange={(e) => set('owner_name', e.target.value)} error={errors.owner_name} />
          <TextField label="Email" type="email" inputMode="email" autoComplete="email" hint="We email you here when someone scans the tag, and send your private link to manage it."
            value={v.owner_email} onChange={(e) => set('owner_email', e.target.value)} error={errors.owner_email} />
        </Section>
        <div className="space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <Checkbox checked={v.consent} onChange={(c) => set('consent', c)} error={errors.consent}
            label={<>I agree to the <Link to="/safety" target="_blank" className="font-semibold text-brand underline">privacy notice</Link>. My email is used only to tell me about scans of this tag.</>} />
          <Turnstile onToken={setToken} resetKey={resetKey} />
          <Button type="submit" size="lg" loading={busy} className="w-full" icon={<QrCode className="h-5 w-5" />}>{busy ? 'Making your tag…' : 'Make my free tag'}</Button>
        </div>
      </form>
    </div>
  );
}

function TagReady({ code, manageUrl, label }: { code: string; manageUrl: string | null; label: string }) {
  useDocumentTitle('Your QR tag');
  return (
    <div className="mx-auto max-w-5xl px-4 pt-10">
      <div className="grid gap-8 lg:grid-cols-[1fr_320px] lg:items-start">
        <div className="space-y-5">
          <CheckCircle2 className="h-12 w-12 text-found" aria-hidden="true" />
          <h1 className="text-[30px] font-extrabold leading-tight tracking-tight">Your tag for “{label}” is ready</h1>
          <ol className="list-decimal space-y-2 pl-5 text-[16px] text-ink-soft marker:font-bold marker:text-brand">
            <li>Print the sticker sheet, or save the image and print it at any business centre.</li>
            <li>Cut one out and stick it on your {label}. Clear tape over it keeps it waterproof.</li>
            <li>If someone scans it, we email you where they found it.</li>
          </ol>
          <div className="flex flex-wrap gap-2">
            <PdfButton code={code} />
            <Button variant="secondary" onClick={() => window.print()} icon={<Printer className="h-5 w-5" />}>Print</Button>
            <LinkButton to={`/t/${code}`} variant="secondary">See what a finder sees</LinkButton>
          </div>
          <ShareTips />
          {manageUrl && (
            <div className="rounded-2xl border-2 border-signal bg-pending-soft p-5">
              <h2 className="flex items-center gap-2 text-lg font-bold"><KeyRound className="h-5 w-5" aria-hidden="true" />Save your private link</h2>
              <p className="mt-1.5 text-[15px] text-ink-soft">Use it to see scans, print the sticker again, change the note or switch the tag off. We have also emailed it to you.</p>
              <p className="mt-3 break-all rounded-lg bg-surface p-3 font-mono text-sm">{manageUrl}</p>
              <div className="mt-3"><CopyButton text={manageUrl} label="Copy private link" /></div>
            </div>
          )}
        </div>
        <ImageCard filename={`qr-tag-${code}.png`} alt={`QR tag sticker ${code}`} make={() => drawSticker(code)} />
      </div>
      <StickerSheet code={code} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// /t/:code — what a finder sees after scanning
// ---------------------------------------------------------------------------
export function TagScanPage() {
  const { code = '' } = useParams();
  const tag = useAsync(() => api.getTag(code), [code]);
  const { config } = usePublicConfig();
  useDocumentTitle('You found something');
  const [v, setV] = useState<TagScanValues>({ code: code.toUpperCase(), location_id: '', location_detail: '', message: '', finder_name: '', finder_contact: '', website: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [token, setToken] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const set = <K extends keyof TagScanValues>(k: K, val: TagScanValues[K]) => {
    setV((c) => ({ ...c, [k]: val }));
    if (errors[k as string]) setErrors((e) => { const n = { ...e }; delete n[k as string]; return n; });
  };

  async function submit(e: FormEvent) {
    e.preventDefault(); setFormError('');
    const check = tagScanSchema.safeParse({ action: 'scan', ...v, location_id: v.location_id || null, turnstileToken: token || 'pending', deviceId: deviceId() });
    if (!check.success) { setErrors(fieldErrors(check.error)); setFormError('Please fix the highlighted fields.'); return; }
    if (!token) { setFormError('Please wait for the security check to finish, then try again.'); return; }
    setBusy(true);
    try { await api.scanTag(v, { turnstileToken: token, deviceId: deviceId(), website: v.website }); setSent(true); window.scrollTo(0, 0); }
    catch (err) { const ae = err as ApiError; setErrors(ae.fields ?? {}); setFormError(ae.message); setResetKey((k) => k + 1); setToken(''); }
    finally { setBusy(false); }
  }

  if (tag.loading) return <PageLoader />;
  if (!tag.data || !tag.data.is_active) {
    return (
      <div className="mx-auto max-w-2xl px-4 pt-10">
        <EmptyState icon={<EyeOff className="h-6 w-6" />} title={tag.data ? 'This tag is switched off' : 'We could not find this tag'}
          action={<LinkButton to="/report/found">Post it as a found item</LinkButton>}>
          Thank you for scanning. You can still post the item as found and its owner can claim it.
        </EmptyState>
      </div>
    );
  }
  if (sent) {
    return (
      <div className="mx-auto max-w-2xl px-4 pt-10 text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-found" aria-hidden="true" />
        <h1 className="mt-3 text-[28px] font-extrabold">Thank you. The owner has been told.</h1>
        <p className="mt-2 text-[16px] text-ink-soft">We emailed them where you found it and your message. If you left a contact, they may reach out. Meet in a busy public place, and never accept or pay money.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <LinkButton to="/report/found" variant="secondary">Also post it as found</LinkButton>
          <LinkButton to="/">Go to the hub</LinkButton>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pt-8">
      <div className="flex items-center gap-3"><LogoMark className="h-11 w-11" /><span className="font-mono text-sm text-muted">{tag.data.code}</span></div>
      <h1 className="mt-4 text-[32px] font-extrabold leading-tight tracking-tight">You found someone’s {tag.data.label}</h1>
      <p className="mt-2 text-[17px] text-ink-soft">Thank you for scanning. Tell the owner where it is. They get an email straight away, and your details stay private unless you choose to share them.</p>
      {tag.data.note && (
        <blockquote className="mt-5 rounded-2xl border-l-4 border-brand bg-brand-soft p-4 text-[16px]">
          <span className="block text-sm font-semibold text-brand-dark">A note from the owner</span>
          <span className="mt-1 block">{tag.data.note}</span>
        </blockquote>
      )}
      <form onSubmit={submit} noValidate className="mt-6 space-y-5">
        {formError && <Alert tone="error">{formError}</Alert>}
        <Honeypot value={v.website} onChange={(x) => set('website', x)} />
        <Section title="Where did you find it?">
          <SelectField label="Place on campus" value={v.location_id} onChange={(e) => set('location_id', e.target.value ? Number(e.target.value) : '')} error={errors.location_id}>
            <option value="">Choose a place</option>
            {config?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </SelectField>
          <TextField label="More detail" optional maxLength={120} placeholder="For example: left on a desk, second floor" value={v.location_detail} onChange={(e) => set('location_detail', e.target.value)} error={errors.location_detail} />
          <TextArea label="Message to the owner" rows={3} maxLength={500} showCount placeholder="For example: I handed it to the library front desk at 3pm."
            value={v.message} onChange={(e) => set('message', e.target.value)} error={errors.message} />
        </Section>
        <Section title="Can the owner reach you?" description="Optional. Only the owner sees this, in their email.">
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Your first name" optional maxLength={80} value={v.finder_name} onChange={(e) => set('finder_name', e.target.value)} error={errors.finder_name} />
            <TextField label="Phone, WhatsApp or email" optional maxLength={120} value={v.finder_contact} onChange={(e) => set('finder_contact', e.target.value)} error={errors.finder_contact} />
          </div>
        </Section>
        <div className="space-y-4 rounded-2xl border border-line bg-surface p-5">
          <Turnstile onToken={setToken} resetKey={resetKey} />
          <Button type="submit" size="lg" variant="found" loading={busy} className="w-full" icon={<MapPin className="h-5 w-5" />}>{busy ? 'Sending…' : 'Tell the owner'}</Button>
          <p className="text-center text-sm text-muted">Never pay or accept money for returning an item.</p>
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// /tag/:code#t=… — the owner's private page
// ---------------------------------------------------------------------------
export function TagManagePage() {
  const { code = '' } = useParams();
  const { hash } = useLocation();
  const token = hash.match(/t=([A-Za-z0-9_-]{43})/)?.[1] ?? '';
  useDocumentTitle('Manage my QR tag');
  const [view, setView] = useState<TagView | null>(null);
  const [error, setError] = useState('');
  const [deleted, setDeleted] = useState(false);
  const [edit, setEdit] = useState<{ label: string; note: string; is_active: boolean; category_id: number | null }>({ label: '', note: '', is_active: true, category_id: null });
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState('');
  const [confirm, setConfirm] = useState(false);
  const { config } = usePublicConfig();

  useEffect(() => {
    setView(null); setError('');
    if (!token) { setError('This private link is not complete. Open the link from your email again.'); return; }
    api.manageTag(code, token, 'view').then((r) => {
      if ('deleted' in r) return;
      setView(r); setEdit({ label: r.label, note: r.note ?? '', is_active: r.is_active, category_id: r.category_id });
      // Keep the tag on this phone so the owner can find it offline.
      void saveMine({ key: `tag-${r.code}`, type: 'tag', ref: r.code, title: r.label, manageUrl: location.href, createdAt: r.created_at });
    }).catch((e: Error) => setError(e.message));
  }, [code, token]);

  async function save() {
    setBusy(true); setSaved(''); setError('');
    try { const r = await api.updateTag(code, token, edit); setView(r); setSaved('Saved.'); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  async function recovered() {
    setBusy(true); setSaved(''); setError('');
    try { const r = await api.manageTag(code, token, 'recovered'); if (!('deleted' in r)) setView(r); setSaved('Wonderful. We’ve noted that you got it back.'); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true);
    try { await api.manageTag(code, token, 'delete'); setDeleted(true); } catch (e) { setError((e as Error).message); } finally { setBusy(false); setConfirm(false); }
  }

  if (deleted) return <div className="mx-auto max-w-2xl px-4 pt-10"><Alert tone="success" title="Tag deleted">The tag and its scans have been removed. Stickers with this code now say the tag does not exist.</Alert></div>;
  if (error && !view) return <div className="mx-auto max-w-2xl px-4 pt-10"><Alert tone="error">{error}</Alert></div>;
  if (!view) return <PageLoader />;

  return (
    <div className="mx-auto max-w-5xl px-4 pt-8">
      <PageHeader title={`Your tag: ${view.label}`} intro={<>Code <strong className="font-mono">{view.code}</strong>. Made {formatDate(view.created_at)}. Scanned {view.scan_count} {view.scan_count === 1 ? 'time' : 'times'}{view.recovered_count > 0 ? `, and you got it back ${view.recovered_count === 1 ? 'once' : `${view.recovered_count} times`}` : ''}.</>} />
      <div className="grid gap-8 lg:grid-cols-[1fr_300px] lg:items-start">
        <div className="space-y-6">
          <section aria-labelledby="scans">
            <h2 id="scans" className="text-lg font-bold">Scans</h2>
            {view.scans.length === 0 ? <p className="mt-2 text-[15px] text-muted">No one has scanned it yet. That is good news.</p> : (
              <ul className="mt-3 space-y-3">
                {view.scans.map((s) => (
                  <li key={s.created_at} className="rounded-xl border border-line bg-surface p-4">
                    <p className="text-sm text-muted">{timeAgo(s.created_at)}{s.place ? `, at ${s.place}` : ''}</p>
                    {s.message && <p className="mt-1 text-[16px]">“{s.message}”</p>}
                    {s.finder_contact && <p className="mt-2 text-[15px] font-semibold">Contact: {s.finder_contact}{s.finder_name ? ` (${s.finder_name})` : ''}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <Section title="Change the tag">
            <TextField label="Item name" maxLength={60} value={edit.label} onChange={(e) => setEdit({ ...edit, label: e.target.value })} />
            <TextArea label="Note for the finder" optional rows={2} maxLength={200} value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} />
            <SelectField label="Category" optional value={edit.category_id ?? ''} onChange={(e) => setEdit({ ...edit, category_id: e.target.value ? Number(e.target.value) : null })}>
              <option value="">No category</option>
              {config?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </SelectField>
            <Checkbox checked={edit.is_active} onChange={(c) => setEdit({ ...edit, is_active: c })} label="Tag is on. Switch it off if you sell or give away the item." />
            {error && <Alert tone="error">{error}</Alert>}
            {saved && <Alert tone="success">{saved}</Alert>}
            <div className="flex flex-wrap gap-2">
              <Button onClick={save} loading={busy}>Save changes</Button>
              <PdfButton code={view.code} variant="secondary" />
              {view.scan_count > 0 && <Button variant="secondary" onClick={recovered} icon={<HeartHandshake className="h-4 w-4" />}>I got it back</Button>}
              <Button variant="ghost" onClick={() => setConfirm(true)} icon={<Trash2 className="h-4 w-4" />}>Delete tag</Button>
            </div>
          </Section>
        </div>
        <ImageCard filename={`qr-tag-${view.code}.png`} alt={`QR tag sticker ${view.code}`} make={() => drawSticker(view.code)} />
      </div>
      <StickerSheet code={view.code} />
      <ConfirmModal open={confirm} onClose={() => setConfirm(false)} onConfirm={remove} title="Delete this tag?" confirmLabel="Delete tag" danger loading={busy}
        body="Stickers with this code will stop working, and the scans are deleted. This cannot be undone." />
    </div>
  );
}

// ---------------------------------------------------------------------------
// /poster?location=ID — a printable A4 poster for a drop point
// ---------------------------------------------------------------------------
function PosterBody({ place, url }: { place: string | null; url: string }) {
  const qr = qrSvg(url);
  return (
    <div style={{ width: '190mm', height: '270mm', margin: '0 auto', background: '#fff', color: '#0c1524', fontFamily: '"Overpass Variable", sans-serif', display: 'flex', flexDirection: 'column', borderRadius: '6mm', overflow: 'hidden', border: '0.4mm solid #d3dbe6' }}>
      <div style={{ background: '#f4c430', padding: '14mm 14mm 10mm' }}>
        <div style={{ fontSize: '25mm', fontWeight: 800, lineHeight: 0.95, letterSpacing: '-0.5mm' }}>Found something?</div>
        <div style={{ fontSize: '8.5mm', fontWeight: 600, marginTop: '5mm' }}>Scan to post it. Free, no account, two minutes.</div>
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '6mm' }}>
        <svg viewBox={qr.viewBox} style={{ width: '115mm', height: '115mm' }} shapeRendering="crispEdges" role="img" aria-label="QR code">
          <rect width="100%" height="100%" fill="#fff" /><path d={qr.d} fill="#0c1524" />
        </svg>
        {place && <div style={{ fontSize: '7mm', fontWeight: 700 }}>You’re at: {place}</div>}
        <div style={{ fontSize: '5mm', color: '#33425a', textAlign: 'center', maxWidth: '150mm' }}>The owner proves it’s theirs before anything is handed over. Lost something here? Scan and check what has been found.</div>
      </div>
      <div style={{ borderTop: '0.4mm dashed #c9d2de', padding: '7mm 14mm', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '4.6mm' }}>
        <strong style={{ fontSize: '6mm' }}>AFIT Lost &amp; Found Hub</strong>
        <span style={{ color: '#33425a' }}>Never pay anyone to get an item back.</span>
      </div>
    </div>
  );
}

export function PosterPage() {
  const [params, setParams] = useSearchParams();
  const { config } = usePublicConfig();
  useDocumentTitle('Drop-point poster');
  const id = Number(params.get('location')) || null;
  const place = config?.locations.find((l) => l.id === id)?.name ?? null;
  const url = `${location.origin}/report/found${id ? `?location=${id}` : ''}`;
  return (
    <div className="mx-auto max-w-4xl px-4 pt-8">
      <PageHeader title="Drop-point poster" intro="Print it on A4 and put it up where things get left behind. Scanning it opens the found-item form with this place already filled in." />
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <SelectField label="Place" value={id ?? ''} onChange={(e) => setParams(e.target.value ? { location: e.target.value } : {}, { replace: true })}>
          <option value="">Any place</option>
          {config?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </SelectField>
        <Button onClick={() => window.print()} icon={<Printer className="h-5 w-5" />}>Print poster</Button>
      </div>
      <div className="overflow-hidden rounded-2xl border border-line bg-raised p-3 sm:p-6">
        <div className="[zoom:0.42] sm:[zoom:0.62]"><PosterBody place={place} url={url} /></div>
      </div>
      <div className="print-sheet"><PosterBody place={place} url={url} /></div>
    </div>
  );
}
