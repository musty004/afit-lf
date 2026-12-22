import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';

const tones = {
  info: { cls: 'border-brand/25 bg-brand-soft text-brand-dark', Icon: Info },
  success: { cls: 'border-found/25 bg-found-soft text-found', Icon: CheckCircle2 },
  warning: { cls: 'border-pending/40 bg-pending-soft text-pending', Icon: AlertTriangle },
  error: { cls: 'border-danger/25 bg-danger-soft text-danger', Icon: XCircle },
};

export function Alert({ tone = 'info', title, children, className = '' }: { tone?: keyof typeof tones; title?: string; children?: ReactNode; className?: string }) {
  const { cls, Icon } = tones[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex gap-3 rounded-xl border p-4 ${cls} ${className}`}>
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="text-[15px] leading-relaxed">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-0.5' : ''}>{children}</div>}
      </div>
    </div>
  );
}
