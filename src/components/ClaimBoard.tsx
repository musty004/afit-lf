import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type PublicReport } from '@/lib/api';
import { useAsync } from '@/lib/hooks';

// The board stays dark in both themes, like a real arrivals board, so its colours are fixed.
const TEXT = 'text-[#e9eff8]';
const DIM = 'text-[#8d9bb2]';

function statusOf(r: PublicReport): { label: string; cls: string } {
  if (r.status === 'returned') return { label: 'Returned', cls: 'text-[#5fd0e3] [&>span]:rounded [&>span]:border-2 [&>span]:border-[#5fd0e3] [&>span]:px-1' };
  if (r.status === 'claimed' || r.status === 'under_review' || r.status === 'handover_arranged') return { label: 'Claimed', cls: 'text-[#c3a5ff]' };
  return r.kind === 'found' ? { label: 'Found', cls: 'text-[#46d39a]' } : { label: 'Lost', cls: 'text-[#ff9f5a]' };
}

function Flaps({ text, delay }: { text: string; delay: number }) {
  return (
    <span className="flex gap-[3px]" aria-hidden="true">
      {text.split('').map((ch, i) => (
        <span key={i} className="flap flap-in flex h-[1.65em] w-[1.15em] items-center justify-center font-mono text-[13px] font-semibold sm:text-[15px]"
          style={{ animationDelay: `${delay + i * 45}ms` }}>{ch}</span>
      ))}
    </span>
  );
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 20_000); return () => clearInterval(t); }, []);
  return now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function ClaimBoard() {
  const list = useAsync(() => api.listReports({ status: 'all', pageSize: 6 }), []);
  const time = useClock();
  const rows = list.data?.items ?? [];
  // Fixed widths keep every row lined up: the ref column fits seven flaps exactly.
  const cols = 'grid grid-cols-[7.8rem_minmax(0,1fr)_4.4rem] items-center gap-x-3 sm:grid-cols-[8.8rem_minmax(0,1.7fr)_minmax(0,1fr)_5.2rem] sm:gap-x-4';

  return (
    <section aria-labelledby="board-heading"
      className="rounded-2xl bg-board p-3 shadow-[0_40px_80px_-40px_rgb(0_0_0/0.8)] ring-1 ring-white/5 sm:p-5">
      <div className="flex items-baseline justify-between px-1 pb-3">
        <h2 id="board-heading" className="font-mono text-[15px] font-semibold text-board-text">Claim board</h2>
        <span className={`font-mono text-sm ${DIM}`}><span className="sr-only">Time now </span>{time}</span>
      </div>
      <div role="table" aria-label="Latest posts" className="space-y-1.5">
        <div role="row" className={`${cols} px-1 pb-1 font-mono text-[12px] ${DIM}`}>
          <span role="columnheader">Ref</span>
          <span role="columnheader">Item</span>
          <span role="columnheader" className="hidden sm:block">Where</span>
          <span role="columnheader" className="text-right">Status</span>
        </div>
        {list.loading && Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className={`${cols} rounded-lg px-1 py-1.5`} aria-hidden="true">
            <Flaps text="       " delay={0} /><span /><span className="hidden sm:block" /><span />
          </div>
        ))}
        {!list.loading && rows.length === 0 && (
          <div className="px-1 py-6"><Flaps text="NO POSTS YET" delay={0} /></div>
        )}
        {rows.map((r, i) => {
          const s = statusOf(r);
          return (
            <Link key={r.id} to={`/item/${r.ref_code}`} role="row"
              className={`${cols} rounded-lg px-1 py-1.5 outline-offset-0 hover:bg-white/[0.04]`}>
              <span role="cell"><span className="sr-only">{r.ref_code}</span><Flaps text={r.ref_code} delay={i * 110} /></span>
              <span role="cell" className={`truncate font-mono text-[13px] sm:text-[14px] ${TEXT}`}>{r.title}</span>
              <span role="cell" className={`hidden truncate font-mono text-[13px] sm:block ${DIM}`}>{r.location ?? r.location_detail ?? 'On campus'}</span>
              <span role="cell" className={`text-right font-mono text-[13px] font-semibold sm:text-[14px] ${s.cls}`}><span>{s.label}</span></span>
            </Link>
          );
        })}
      </div>
      <div className="mt-3 flex justify-between border-t border-white/10 px-1 pt-3 font-mono text-[13px]">
        <span className={DIM}>Tap a row to open it</span>
        <Link to="/browse?status=all" className="font-semibold text-board-text hover:underline">Every item</Link>
      </div>
    </section>
  );
}
