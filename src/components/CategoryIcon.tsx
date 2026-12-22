import { Backpack, BookOpen, Calculator, CreditCard, Headphones, IdCard, Key, Laptop, Package, Shirt, Smartphone, Wallet, Watch } from 'lucide-react';

const map: Record<string, typeof Package> = {
  phone: Smartphone, laptop: Laptop, 'id-card': IdCard, 'bank-card': CreditCard, wallet: Wallet, bag: Backpack,
  keys: Key, books: BookOpen, calculator: Calculator, accessories: Headphones, clothing: Shirt, jewellery: Watch,
};

export function CategoryIcon({ slug, className = 'h-6 w-6' }: { slug?: string; className?: string }) {
  const key = Object.keys(map).find((k) => slug?.startsWith(k.split('-')[0])) ?? '';
  const Icon = map[slug ?? ''] ?? map[key] ?? Package;
  return <Icon className={className} aria-hidden="true" />;
}
