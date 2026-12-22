import { Download, Share2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Spinner } from './ui/Spinner';

/** Shows a generated picture, with buttons to save it or share it straight to WhatsApp. */
export function ImageCard({ make, filename, alt, shareText, className = '', children }: {
  make: () => Promise<Blob>; filename: string; alt: string; shareText?: string; className?: string; children?: ReactNode;
}) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    let alive = true;
    let made = '';
    make().then((b) => {
      if (!alive) return;
      made = URL.createObjectURL(b);
      setBlob(b); setUrl(made);
      const file = new File([b], filename, { type: 'image/png' });
      setCanShare(typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] }));
    }).catch((e: Error) => alive && setError(e.message));
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filename]);

  async function share() {
    if (!blob) return;
    try {
      await navigator.share({ files: [new File([blob], filename, { type: 'image/png' })], text: shareText });
    } catch { /* the person closed the share sheet */ }
  }

  return (
    <div className={className}>
      <div className="overflow-hidden rounded-2xl border border-line bg-raised">
        {url ? <img src={url} alt={alt} className="block h-auto w-full" /> : (
          <div className="flex aspect-[9/12] items-center justify-center text-muted">{error || <Spinner />}</div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {canShare && (
          <button type="button" onClick={share} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand px-4 text-[15px] font-semibold text-on-solid hover:bg-brand-dark">
            <Share2 className="h-4 w-4" aria-hidden="true" /> Share
          </button>
        )}
        <a href={url || undefined} download={filename} aria-disabled={!url}
          className={`inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface px-4 text-[15px] font-semibold text-ink hover:bg-raised ${url ? '' : 'pointer-events-none opacity-60'}`}>
          <Download className="h-4 w-4" aria-hidden="true" /> Save image
        </a>
        {children}
      </div>
    </div>
  );
}
