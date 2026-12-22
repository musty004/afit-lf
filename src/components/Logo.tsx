// Original mark: a search lens with a location dot. Deliberately unlike any official AFIT emblem.
export function LogoMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect width="40" height="40" rx="10" fill="#1d4f91" />
      <circle cx="18" cy="18" r="8.5" fill="none" stroke="#ffffff" strokeWidth="3.2" />
      <path d="M24.5 24.5 31 31" stroke="#ffffff" strokeWidth="3.6" strokeLinecap="round" />
      <circle cx="18" cy="18" r="3.2" fill="#e8962e" />
    </svg>
  );
}

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      <span className="leading-none">
        <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-brand">AFIT</span>
        <span className={`block font-extrabold tracking-tight text-ink ${compact ? 'text-[15px]' : 'text-[17px]'}`}>Lost &amp; Found Hub</span>
      </span>
    </span>
  );
}
