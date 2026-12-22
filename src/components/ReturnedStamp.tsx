/** The stamp on items that made it back to their owner. */
export function ReturnedStamp({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const s = size === 'lg' ? 'px-6 py-2.5 text-3xl border-[5px]' : size === 'sm' ? 'px-2.5 py-0.5 text-sm border-[3px]' : 'px-4 py-1.5 text-xl border-4';
  return (
    <span className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
      <span className={`stamp-in -rotate-12 rounded-lg border-[#5fd0e3] bg-[#0c1524]/75 font-extrabold tracking-tight text-[#5fd0e3] ${s}`}>Returned</span>
    </span>
  );
}
