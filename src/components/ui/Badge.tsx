import { STATUS_LABELS, type LfStatus } from '@shared/logic.ts';

const statusTone: Record<LfStatus, string> = {
  pending: 'bg-pending-soft text-pending',
  approved: 'bg-brand-soft text-brand-dark',
  claimed: 'bg-review-soft text-review',
  under_review: 'bg-review-soft text-review',
  handover_arranged: 'bg-handover-soft text-handover',
  returned: 'bg-found-soft text-found',
  rejected: 'bg-danger-soft text-danger',
  hidden: 'bg-danger-soft text-danger',
  expired: 'bg-neutral-soft text-ink-soft',
  closed: 'bg-neutral-soft text-ink-soft',
};

export function StatusBadge({ status }: { status: LfStatus }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusTone[status]}`}>{STATUS_LABELS[status]}</span>;
}

export function KindBadge({ kind }: { kind: 'lost' | 'found' }) {
  return kind === 'lost'
    ? <span className="inline-flex items-center rounded-full bg-lost-soft px-2.5 py-0.5 text-xs font-bold tracking-wide text-lost">Lost</span>
    : <span className="inline-flex items-center rounded-full bg-found-soft px-2.5 py-0.5 text-xs font-bold tracking-wide text-found">Found</span>;
}

export function Pill({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'danger' | 'brand' }) {
  const t = tone === 'danger' ? 'bg-danger-soft text-danger' : tone === 'brand' ? 'bg-brand-soft text-brand-dark' : 'bg-neutral-soft text-ink-soft';
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${t}`}>{children}</span>;
}
