import { Camera, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MAX_PHOTOS } from '@shared/logic.ts';
import { compressImage } from '@/lib/image';

export function PhotoPicker({ photos, onChange, error, sensitive }: { photos: Blob[]; onChange: (p: Blob[]) => void; error?: string; sensitive?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState('');
  const [urls, setUrls] = useState<string[]>([]);

  useEffect(() => {
    const u = photos.map((p) => URL.createObjectURL(p));
    setUrls(u);
    return () => u.forEach(URL.revokeObjectURL);
  }, [photos]);

  async function add(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true); setLocalError('');
    const next = [...photos];
    for (const f of Array.from(files)) {
      if (next.length >= MAX_PHOTOS) { setLocalError(`You can add up to ${MAX_PHOTOS} photos`); break; }
      try { next.push(await compressImage(f)); } catch (e) { setLocalError((e as Error).message); }
    }
    onChange(next); setBusy(false);
    if (input.current) input.current.value = '';
  }

  return (
    <div>
      {sensitive && (
        <p className="mb-3 rounded-lg bg-pending-soft p-3 text-sm text-pending">
          Photos of ID or bank cards are never shown publicly. Only the moderators see them.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {urls.map((u, i) => (
          <div key={u} className="relative h-24 w-24 overflow-hidden rounded-xl border border-line">
            <img src={u} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
            <button type="button" onClick={() => onChange(photos.filter((_, j) => j !== i))}
              className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white" aria-label={`Remove photo ${i + 1}`}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        {photos.length < MAX_PHOTOS && (
          <button type="button" onClick={() => input.current?.click()} disabled={busy}
            className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line text-sm font-semibold text-brand hover:border-brand hover:bg-brand-soft">
            <Camera className="h-6 w-6" aria-hidden="true" />
            {busy ? 'Adding…' : 'Add photo'}
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic" multiple className="sr-only"
        onChange={(e) => add(e.target.files)} aria-label="Choose photos" />
      <p className="mt-2 text-sm text-muted">Up to {MAX_PHOTOS} photos. We shrink them on your phone to save data.</p>
      {(localError || error) && <p className="mt-1.5 text-sm font-medium text-danger">{localError || error}</p>}
    </div>
  );
}
