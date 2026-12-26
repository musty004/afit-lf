import { RefreshCw, Send, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { DRAFT_WORDS, listDrafts, useLocalVersion, type Draft } from '@/lib/local';
import { useOnline } from '@/lib/offline';
import { useUpdateReady } from '@/lib/pwa';

/** Floating notices: a new version is ready, and drafts saved offline are ready to send. */
export function AppNotices() {
  const update = useUpdateReady();
  const online = useOnline();
  const v = useLocalVersion();
  const { pathname } = useLocation();
  const [pending, setPending] = useState<Draft[]>([]);
  const [hidden, setHidden] = useState(false);

  useEffect(() => { listDrafts().then((d) => setPending(d.filter((x) => x.pending))); }, [v]);
  useEffect(() => { setHidden(false); }, [online]);

  const next = pending.find((d) => d.path !== pathname);
  const showPending = online && !hidden && next;
  if (!update.ready && !showPending) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-3 lg:bottom-6">
      {update.ready && (
        <div role="status" className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-line bg-surface p-3 pl-4 shadow-2xl shadow-black/40">
          <RefreshCw className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
          <p className="flex-1 text-sm font-semibold">A new version of the hub is ready.</p>
          <button type="button" onClick={update.apply} className="rounded-lg bg-brand px-3 py-2 text-sm font-bold text-on-solid">Refresh</button>
          <button type="button" onClick={update.dismiss} className="rounded-lg p-1.5 text-muted hover:bg-raised" aria-label="Later"><X className="h-4 w-4" /></button>
        </div>
      )}
      {showPending && next && (
        <div role="status" className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-found/40 bg-surface p-3 pl-4 shadow-2xl shadow-black/40">
          <Send className="h-5 w-5 shrink-0 text-found" aria-hidden="true" />
          <p className="flex-1 text-sm"><strong>You’re back online.</strong> Your {DRAFT_WORDS[next.type].toLowerCase()} is ready to send.</p>
          <Link to={next.path} className="rounded-lg bg-found px-3 py-2 text-sm font-bold text-on-solid">Finish</Link>
          <button type="button" onClick={() => setHidden(true)} className="rounded-lg p-1.5 text-muted hover:bg-raised" aria-label="Not now"><X className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  );
}
