import { useEffect, useRef, useState } from 'react';
import { config, isDemo } from '@/lib/config';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id: string) => void;
    };
  }
}

let scriptPromise: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true; s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => { scriptPromise = null; reject(new Error('Security check could not load')); };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

/** Cloudflare Turnstile. Usually invisible; sometimes shows a one-click check. */
export function Turnstile({ onToken, resetKey }: { onToken: (t: string) => void; resetKey?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (isDemo || !config.turnstileSiteKey) { onToken('demo-token'); return; }
    let cancelled = false;
    loadScript().then(() => {
      if (cancelled || !box.current || !window.turnstile) return;
      widget.current = window.turnstile.render(box.current, {
        sitekey: config.turnstileSiteKey,
        callback: (t: string) => onToken(t),
        'expired-callback': () => onToken(''),
        'error-callback': () => onToken(''),
        appearance: 'interaction-only',
      });
    }).catch(() => setFailed(true));
    return () => {
      cancelled = true;
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current);
      widget.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  if (isDemo || !config.turnstileSiteKey) return null;
  return (
    <div>
      <div ref={box} />
      {failed && <p className="text-sm text-danger">The security check could not load. Check your connection and refresh the page.</p>}
    </div>
  );
}
