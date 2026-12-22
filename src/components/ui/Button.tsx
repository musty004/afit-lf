import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Spinner } from './Spinner';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'found' | 'lost';
type Size = 'sm' | 'md' | 'lg';

const base = 'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed select-none';
const variants: Record<Variant, string> = {
  primary: 'bg-brand text-on-solid hover:bg-brand-dark',
  secondary: 'bg-surface text-ink border border-line hover:bg-raised',
  ghost: 'text-brand hover:bg-brand-soft',
  danger: 'bg-danger text-on-solid hover:opacity-90',
  found: 'bg-found text-on-solid hover:opacity-90',
  lost: 'bg-lost text-on-solid hover:opacity-90',
};
const sizes: Record<Size, string> = {
  sm: 'text-sm px-3 py-1.5 min-h-9',
  md: 'text-[15px] px-4 py-2.5 min-h-11',
  lg: 'text-base px-5 py-3.5 min-h-13',
};

export function buttonClass(variant: Variant = 'primary', size: Size = 'md', extra = '') {
  return `${base} ${variants[variant]} ${sizes[size]} ${extra}`;
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant; size?: Size; loading?: boolean; icon?: ReactNode;
}

export function Button({ variant = 'primary', size = 'md', loading, icon, children, className = '', disabled, ...rest }: Props) {
  return (
    <button {...rest} disabled={disabled || loading} aria-busy={loading || undefined} className={buttonClass(variant, size, className)}>
      {loading ? <Spinner small /> : icon}
      {children}
    </button>
  );
}

export function LinkButton({ to, variant = 'primary', size = 'md', icon, children, className = '' }:
  { to: string; variant?: Variant; size?: Size; icon?: ReactNode; children: ReactNode; className?: string }) {
  return <Link to={to} className={buttonClass(variant, size, className)}>{icon}{children}</Link>;
}
