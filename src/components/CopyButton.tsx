import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(text); } catch {
      const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
      document.execCommand('copy'); t.remove();
    }
    setDone(true); setTimeout(() => setDone(false), 2000);
  }
  return (
    <button type="button" onClick={copy} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm font-semibold hover:bg-paper">
      {done ? <Check className="h-4 w-4 text-found" /> : <Copy className="h-4 w-4" />}{done ? 'Copied' : label}
    </button>
  );
}
