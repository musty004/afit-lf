import { ArrowLeft, Flag, HandHeart, ImageDown, Info, MessageCircle, PackageSearch, Sparkles, Check, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CLAIMABLE_STATUSES, FLAG_REASONS, FLAG_REASON_LABELS, OCCURRED_TIME_LABELS, whatsappShareText, type FlagReason } from '@shared/logic.ts';
import { ImageCard } from '@/components/ImageCard';
import { ListingCard } from '@/components/ListingCard';
import { LoadProblem } from '@/components/LoadProblem';
import { ItemImage } from '@/components/ItemImage';
import { MatchList } from '@/components/MatchList';
import { ReturnedStamp } from '@/components/ReturnedStamp';
import { CopyButton } from '@/components/CopyButton';
import { Turnstile } from '@/components/Turnstile';
import { Alert } from '@/components/ui/Alert';
import { KindBadge, StatusBadge } from '@/components/ui/Badge';
import { Button, LinkButton } from '@/components/ui/Button';
import { SelectField, TextArea } from '@/components/ui/Field';
import { Dl, EmptyState } from '@/components/ui/Misc';
import { Modal } from '@/components/ui/Modal';
import { PageLoader } from '@/components/ui/Spinner';
import { api, type PublicReport } from '@/lib/api';
import { drawShareCard } from '@/lib/cards';
import { deviceId } from '@/lib/device';
import { illustrationFor } from '@/lib/illustration';
import { formatDate, timeAgo } from '@/lib/format';
import { useAsync, useDocumentTitle } from '@/lib/hooks';

export function ItemDetail() {
  const { ref = '' } = useParams();
  const { data: item, loading, error } = useAsync(() => api.getReport(ref), [ref]);
  useDocumentTitle(item?.title ?? 'Item');
  const [photo, setPhoto] = useState(0);
  const [flagOpen, setFlagOpen] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const matches = useAsync(() => api.getMatches(ref), [ref]);
  const related = useAsync(async () => {
    if (!item) return { items: [] as PublicReport[], sameCategory: false };
    const same = (await api.listReports({ kind: item.kind, category_id: item.category_id, pageSize: 4 })).items.filter((x) => x.ref_code !== item.ref_code);
    if (same.length) return { items: same.slice(0, 3), sameCategory: true };
    const any = (await api.listReports({ kind: item.kind, pageSize: 4 })).items.filter((x) => x.ref_code !== item.ref_code);
    return { items: any.slice(0, 3), sameCategory: false };
  }, [item?.ref_code]);

  if (loading) return <PageLoader />;
  if (error) return <div className="mx-auto max-w-3xl px-4 pt-10"><LoadProblem error={error} /></div>;
  if (!item) {
    return (
      <div className="mx-auto max-w-3xl px-4 pt-10">
        <EmptyState icon={<PackageSearch className="h-6 w-6" />} title="We could not find this post" action={<LinkButton to="/browse">Browse items</LinkButton>}>
          It may be waiting for review, closed, or the reference code may be wrong.
        </EmptyState>
      </div>
    );
  }

  const url = `${location.origin}/item/${item.ref_code}`;
  const share = `https://wa.me/?text=${encodeURIComponent(whatsappShareText(item.kind, item.title, item.location, url))}`;
  const claimable = CLAIMABLE_STATUSES.includes(item.status);

  return (
    <div className="mx-auto max-w-5xl px-4 pt-6">
      <Link to="/browse" className="mb-4 inline-flex items-center gap-1.5 text-[15px] font-semibold text-brand"><ArrowLeft className="h-4 w-4" />Back to all items</Link>
      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <div className="relative">
            <ItemImage src={item.photos[photo]} slug={item.category_slug} alt={`Photo of ${item.title}`} eager
              className="aspect-[4/3] rounded-2xl border border-line" />
            {item.status === 'returned' && <ReturnedStamp size="lg" />}
          </div>
          {item.photos.length > 1 && (
            <div className="mt-3 flex gap-2">
              {item.photos.map((p, i) => (
                <button key={p} onClick={() => setPhoto(i)} aria-label={`Show photo ${i + 1}`} aria-pressed={photo === i}
                  className={`h-16 w-16 overflow-hidden rounded-lg border-2 ${photo === i ? 'border-brand' : 'border-transparent'}`}>
                  <img src={p} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-2"><KindBadge kind={item.kind} /><StatusBadge status={item.status} /><span className="text-sm text-muted">{item.ref_code}</span></div>
          <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-tight">{item.title}</h1>
          <p className="mt-1 text-sm text-muted">Posted {timeAgo(item.approved_at ?? item.created_at)}</p>
          <p className="mt-4 whitespace-pre-line text-[16px] leading-relaxed">{item.description}</p>
          <div className="mt-4 rounded-2xl border border-line bg-surface px-4">
            <Dl items={[
              ['Category', item.category],
              [item.kind === 'lost' ? 'Lost at' : 'Found at', [item.location, item.location_detail].filter(Boolean).join(', ')],
              ['Date', `${formatDate(item.occurred_on)}${item.occurred_time && item.occurred_time !== 'unknown' ? `, ${OCCURRED_TIME_LABELS[item.occurred_time].toLowerCase()}` : ''}`],
              ['Colour', item.colour],
              ['Brand or model', item.brand],
            ]} />
          </div>

          <div className="mt-5 space-y-3">
            {claimable && item.kind === 'found' && <LinkButton to={`/claim/${item.ref_code}`} size="lg" className="w-full" icon={<HandHeart className="h-5 w-5" />}>This is mine</LinkButton>}
            {claimable && item.kind === 'lost' && <LinkButton to={`/claim/${item.ref_code}`} variant="found" size="lg" className="w-full" icon={<HandHeart className="h-5 w-5" />}>I found this</LinkButton>}
            {item.status === 'handover_arranged' && <Alert tone="info">The owner has been confirmed and a handover is being arranged.</Alert>}
            {item.status === 'returned' && <Alert tone="success">This item has been returned to its owner.</Alert>}
            {(item.status === 'claimed' || item.status === 'under_review') && (
              <p className="flex gap-2 text-sm text-muted"><Info className="h-4 w-4 shrink-0" />Someone has already sent a claim. If it’s yours, you can still send one and the team will check both.</p>
            )}
            <div className="flex flex-wrap gap-2">
              <a href={share} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#16703b] px-3 text-sm font-semibold text-white hover:bg-[#115c30]">
                <MessageCircle className="h-4 w-4" />Share on WhatsApp
              </a>
              <button onClick={() => setCardOpen(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm font-semibold text-ink hover:bg-raised">
                <ImageDown className="h-4 w-4" />Status card
              </button>
              <CopyButton text={url} label="Copy link" />
              <button onClick={() => setFlagOpen(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-muted hover:bg-surface hover:text-danger">
                <Flag className="h-4 w-4" />Report this post
              </button>
            </div>
          </div>

          <Timeline item={item} />

          <div className="mt-6 rounded-2xl bg-pending-soft p-4 text-[15px] text-pending">
            <p className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4" aria-hidden="true" />Stay safe</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5">
              <li>Never pay, or accept money, to get an item back.</li>
              <li>Contact goes through the team until the owner is confirmed.</li>
              <li>Hand over in a busy public place, with a student or staff ID shown.</li>
            </ul>
          </div>
        </div>
      </div>
      {matches.data && matches.data.length > 0 && claimable && (
        <section aria-labelledby="matches-heading" className="mt-12">
          <h2 id="matches-heading" className="flex items-center gap-2 text-[22px] font-extrabold tracking-tight">
            <Sparkles className="h-5 w-5 text-brand" aria-hidden="true" />
            {item.kind === 'found' ? 'People who may have lost this' : 'Found items that may be this one'}
          </h2>
          <p className="mb-4 mt-1 text-[15px] text-muted">Matched by category, place, date, colour and description.</p>
          <MatchList items={matches.data} />
        </section>
      )}
      {related.data && related.data.items.length > 0 && (
        <section aria-labelledby="related-heading" className="mt-12">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 id="related-heading" className="text-[22px] font-extrabold tracking-tight">More {item.kind} items{related.data.sameCategory ? `: ${item.category.toLowerCase()}` : ''}</h2>
            <Link to={`/browse?kind=${item.kind}${related.data.sameCategory ? `&category=${item.category_id}` : ''}`} className="shrink-0 text-sm font-semibold text-brand hover:underline">See all</Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">{related.data.items.map((r) => <ListingCard key={r.id} item={r} />)}</div>
        </section>
      )}
      <FlagModal open={flagOpen} onClose={() => setFlagOpen(false)} item={item} />
      <Modal open={cardOpen} onClose={() => setCardOpen(false)} title="Share a status card">
        <p className="mb-3 text-[15px] text-ink-soft">Post it on your WhatsApp status or in class groups. The code on the card opens this page.</p>
        {cardOpen && (
          <ImageCard className="mx-auto max-w-[300px]" filename={`${item.ref_code}-${item.kind}.png`} alt={`Status card for ${item.title}`}
            shareText={whatsappShareText(item.kind, item.title, item.location, url)}
            make={() => drawShareCard({
              kind: item.kind, status: item.status, refCode: item.ref_code, title: item.title,
              place: [item.location, item.location_detail].filter(Boolean).join(', ') || null,
              date: item.occurred_on, image: item.photos[0] ?? illustrationFor(item.category_slug),
            })} />
        )}
      </Modal>
    </div>
  );
}

const STAGES = ['Posted', 'Checked and live', 'Claim received', 'Owner confirmed', 'Returned'] as const;

/** Where the item is on its way back: posted, live, claimed, confirmed, returned. */
function Timeline({ item }: { item: PublicReport }) {
  const reached = item.status === 'returned' ? 4 : item.status === 'handover_arranged' ? 3
    : ['claimed', 'under_review'].includes(item.status) ? 2 : item.approved_at ? 1 : 0;
  const when: (string | null)[] = [item.created_at, item.approved_at, null, null, item.returned_at];
  return (
    <section aria-labelledby="timeline-heading" className="mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <h2 id="timeline-heading" className="text-[15px] font-bold">Where it stands</h2>
      <ol className="mt-3">
        {STAGES.map((s, i) => {
          const done = i <= reached;
          const last = i === STAGES.length - 1;
          return (
            <li key={s} className="relative flex gap-3 pb-3 last:pb-0" aria-current={i === reached ? 'step' : undefined}>
              {!last && <span className={`absolute left-[9px] top-5 h-full w-0.5 ${i < reached ? 'bg-found' : 'bg-line'}`} aria-hidden="true" />}
              <span className={`relative z-10 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${done ? 'border-found bg-found' : 'border-line bg-surface'}`}>
                {done && <Check className="h-3 w-3 text-on-solid" aria-hidden="true" />}
              </span>
              <span className={`text-[15px] ${done ? 'font-semibold text-ink' : 'text-muted'}`}>
                {s}{done && when[i] && <span className="ml-2 text-[13px] font-normal text-muted">{formatDate(when[i]!)}</span>}
                <span className="sr-only">{done ? ' (done)' : ' (not yet)'}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function FlagModal({ open, onClose, item }: { open: boolean; onClose: () => void; item: PublicReport }) {
  const [reason, setReason] = useState<FlagReason>('fake');
  const [details, setDetails] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  async function send() {
    setBusy(true); setError('');
    try {
      await api.flagReport(item.ref_code, reason, details, { turnstileToken: token, deviceId: deviceId() });
      setDone(true);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="Report this post">
      {done ? (
        <>
          <Alert tone="success" title="Thank you">A moderator will look at this post. If several people report it, it is hidden straight away.</Alert>
          <div className="mt-5 text-right"><Button onClick={onClose}>Close</Button></div>
        </>
      ) : (
        <div className="space-y-4">
          <p className="text-[15px] text-ink-soft">Tell us what is wrong with “{item.title}”. Your report is anonymous.</p>
          <SelectField label="Reason" value={reason} onChange={(e) => setReason(e.target.value as FlagReason)}>
            {FLAG_REASONS.map((r) => <option key={r} value={r}>{FLAG_REASON_LABELS[r]}</option>)}
          </SelectField>
          <TextArea label="More details" optional rows={3} maxLength={300} value={details} onChange={(e) => setDetails(e.target.value)} />
          <Turnstile onToken={setToken} />
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button variant="danger" onClick={send} loading={busy} disabled={!token}>Send report</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
