import { STATUS_LABELS, type LfStatus } from '@shared/logic.ts';

const statusTone: Record<LfStatus, string> = {
  pending: 'bg-[#fff4d6] text-[#7a5600]',
  approved: 'bg-brand-soft text-brand-dark',
  claimed: 'bg-[#efe7fb] text-[#5b2a9a]',
  under_review: 'bg-[#efe7fb] text-[#5b2a9a]',
  handover_arranged: 'bg-[#e1f3f6] text-[#0d5d6b]',
  returned: 'bg-found-soft text-found',
  rejected: 'bg-danger-soft text-danger',
  hidden: 'bg-danger-soft text-danger',
  expired: 'bg-[#eceff3] text-ink-soft',
  closed: 'bg-[#eceff3] text-ink-soft',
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
  const t = tone === 'danger' ? 'bg-danger-soft text-danger' : tone === 'brand' ? 'bg-brand-soft text-brand-dark' : 'bg-[#eceff3] text-ink-soft';
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${t}`}>{children}</span>;
}
