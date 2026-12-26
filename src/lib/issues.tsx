// Words, icons and colours for Campus Issues, shared by the public pages and the maintenance dashboard.
import {
  Armchair, Construction, DoorOpen, Droplets, Lightbulb, Monitor, ShieldAlert, Sparkles, Trash2, Waves, Wifi, Zap,
} from 'lucide-react';
import type { IssueCategory, IssueStatus, IssueUrgency } from './api';

export const ISSUE_CATEGORY: Record<IssueCategory, { label: string; Icon: typeof Zap }> = {
  lighting: { label: 'Broken light', Icon: Lightbulb },
  electrical: { label: 'Electrical fault', Icon: Zap },
  plumbing: { label: 'Plumbing', Icon: Droplets },
  roads: { label: 'Damaged road or path', Icon: Construction },
  drainage: { label: 'Blocked drainage', Icon: Waves },
  furniture: { label: 'Broken furniture', Icon: Armchair },
  windows_doors: { label: 'Windows or doors', Icon: DoorOpen },
  sanitation: { label: 'Poor sanitation', Icon: Trash2 },
  internet: { label: 'Internet problem', Icon: Wifi },
  equipment: { label: 'Damaged equipment', Icon: Monitor },
  unsafe_area: { label: 'Unsafe area', Icon: ShieldAlert },
  other: { label: 'Something else', Icon: Sparkles },
};

export const ISSUE_URGENCY: Record<IssueUrgency, { label: string; hint: string; tone: string }> = {
  low: { label: 'Low', hint: 'An annoyance. Can wait a while.', tone: 'bg-neutral-soft text-muted' },
  normal: { label: 'Normal', hint: 'Should be fixed soon.', tone: 'bg-brand-soft text-brand-dark' },
  high: { label: 'High', hint: 'Affects many people or gets worse quickly.', tone: 'bg-lost-soft text-lost' },
  critical: { label: 'Critical', hint: 'A safety risk, like exposed wires or flooding.', tone: 'bg-danger-soft text-danger' },
};

export const ISSUE_STATUS: Record<IssueStatus, { label: string; tone: string }> = {
  submitted: { label: 'Submitted', tone: 'bg-neutral-soft text-muted' },
  under_review: { label: 'Under review', tone: 'bg-pending-soft text-pending' },
  assigned: { label: 'Assigned', tone: 'bg-review-soft text-review' },
  in_progress: { label: 'In progress', tone: 'bg-handover-soft text-handover' },
  waiting_parts: { label: 'Waiting for parts', tone: 'bg-pending-soft text-pending' },
  resolved: { label: 'Resolved', tone: 'bg-found-soft text-found' },
  closed: { label: 'Closed', tone: 'bg-neutral-soft text-muted' },
  duplicate: { label: 'Duplicate', tone: 'bg-neutral-soft text-muted' },
};

export const ISSUE_DONE: IssueStatus[] = ['resolved', 'closed', 'duplicate'];

export function IssueStatusBadge({ status }: { status: IssueStatus }) {
  const s = ISSUE_STATUS[status];
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[12px] font-bold ${s.tone}`}>{s.label}</span>;
}

export function UrgencyBadge({ urgency }: { urgency: IssueUrgency }) {
  const u = ISSUE_URGENCY[urgency];
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[12px] font-bold ${u.tone}`}>{u.label} urgency</span>;
}
