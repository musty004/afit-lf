export function Spinner({ small, label }: { small?: boolean; label?: string }) {
  const size = small ? 'h-4 w-4 border-2' : 'h-7 w-7 border-[3px]';
  return (
    <span role="status" className="inline-flex items-center gap-2">
      <span className={`${size} animate-spin rounded-full border-current border-t-transparent opacity-80`} aria-hidden="true" />
      <span className={label ? 'text-sm text-muted' : 'sr-only'}>{label ?? 'Loading'}</span>
    </span>
  );
}

export function PageLoader({ label = 'Loading' }: { label?: string }) {
  return <div className="flex justify-center py-16 text-brand"><Spinner label={label} /></div>;
}
