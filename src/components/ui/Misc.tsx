import type { ReactNode } from 'react';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-surface ${className}`}>{children}</div>;
}

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-12 text-center">
      {icon && <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand">{icon}</div>}
      <p className="text-lg font-semibold">{title}</p>
      {children && <div className="mx-auto mt-1.5 max-w-md text-[15px] text-muted">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, intro, children }: { title: string; intro?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 sm:mb-8">
      <h1 className="text-[28px] font-extrabold leading-tight tracking-tight sm:text-4xl">{title}</h1>
      {intro && <div className="mt-2 max-w-2xl text-[16px] leading-relaxed text-ink-soft">{intro}</div>}
      {children}
    </div>
  );
}

export function Section({ title, step, children, description }: { title: string; step?: number; children: ReactNode; description?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div className="mb-4 flex items-start gap-3">
        {step && <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-on-solid">{step}</span>}
        <div>
          <h2 className="text-lg font-bold leading-7">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
      </div>
      <div className="space-y-5">{children}</div>
    </section>
  );
}

export function Dl({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="divide-y divide-line">
      {items.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => (
        <div key={k} className="grid grid-cols-[8rem_1fr] gap-3 py-2.5 text-[15px] sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted">{k}</dt>
          <dd className="font-medium break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
