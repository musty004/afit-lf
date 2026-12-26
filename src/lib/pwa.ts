// Offline support and updates. The new version waits until the person taps "Refresh",
// so nobody loses a half-filled form.
import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

let update: ((reload?: boolean) => Promise<void>) | null = null;
let needRefresh = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function startPwa() {
  if (!('serviceWorker' in navigator)) return;
  update = registerSW({
    immediate: true,
    onNeedRefresh() { needRefresh = true; notify(); },
  });
}

export function useUpdateReady() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return {
    ready: needRefresh,
    apply: () => { void update?.(true); },
    dismiss: () => { needRefresh = false; notify(); },
  };
}
