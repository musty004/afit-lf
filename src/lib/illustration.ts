// Drawings of each category, used as sample photos in demo mode and in place of a missing photo.
const SLUGS = ['phone', 'laptop', 'id-card', 'bank-card', 'wallet', 'bag', 'keys', 'books', 'calculator', 'accessories', 'clothing', 'jewellery', 'other'];

export function illustrationFor(slug?: string | null): string {
  return `/demo/${slug && SLUGS.includes(slug) ? slug : 'other'}.svg`;
}

export const isSampleImage = (src: string) => src.startsWith('/demo/');
