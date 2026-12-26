import { RotateCw, WifiOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useOnline } from '@/lib/offline';

/** What to show when data could not load: an offline explanation, or the error with a retry. */
export function LoadProblem({ error, retry }: { error: string; retry?: () => void }) {
  const online = useOnline();
  if (!online) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6 text-center">
        <WifiOff className="mx-auto h-8 w-8 text-pending" aria-hidden="true" />
        <p className="mt-3 text-lg font-bold">You’re offline</p>
        <p className="mx-auto mt-1 max-w-md text-[15px] text-ink-soft">This page hasn’t been saved on this phone yet. Pages you have opened before still work, and so do your drafts.</p>
        <Link to="/saved" className="mt-4 inline-block font-semibold text-brand hover:underline">See what’s on this phone</Link>
      </div>
    );
  }
  return (
    <div role="alert" className="rounded-2xl border border-danger/40 bg-danger-soft p-5 text-center">
      <p className="font-semibold text-danger">{error}</p>
      {retry && (
        <button type="button" onClick={retry} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-semibold">
          <RotateCw className="h-4 w-4" aria-hidden="true" /> Try again
        </button>
      )}
    </div>
  );
}
