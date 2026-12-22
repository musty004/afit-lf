import { illustrationFor, isSampleImage } from '@/lib/illustration';

const PRIVATE = ['id-card', 'bank-card'];

/** A post's photo, or a labelled drawing of its category when there is none. */
export function ItemImage({ src, slug, alt, className = '', eager }: {
  src?: string; slug?: string | null; alt: string; className?: string; eager?: boolean;
}) {
  const url = src ?? illustrationFor(slug);
  const label = !src
    ? (slug && PRIVATE.includes(slug) ? 'Card photos stay private' : 'Illustration, no photo yet')
    : isSampleImage(url) ? 'Sample image' : null;
  return (
    <div className={`relative overflow-hidden bg-raised ${className}`}>
      <img src={url} alt={src && !isSampleImage(url) ? alt : ''} loading={eager ? 'eager' : 'lazy'} decoding="async"
        className="h-full w-full object-cover" />
      {label && (
        <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">{label}</span>
      )}
    </div>
  );
}
