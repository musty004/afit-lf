import { CheckCircle2, CloudOff, Hammer, WifiOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LogoMark } from '@/components/Logo';
import { SITE_NOTICE } from '@/lib/config';
import { useDocumentTitle } from '@/lib/hooks';
import { useOnline } from '@/lib/offline';

const works = ['Open the app from your home screen', 'Read How it works and the safety guide', 'See items you have already opened, with their photos',
  'See your posts and QR tags under “On this phone”', 'Start or continue a report, and prepare a claim'];
const needs = ['Sending a report or claim', 'Uploading photos', 'Email alerts and new matches', 'Seeing the newest posts'];

export function OfflinePage() {
  useDocumentTitle('Using the hub offline');
  const online = useOnline();
  return (
    <div className="mx-auto max-w-3xl px-4 pt-10">
      <WifiOff className="h-10 w-10 text-pending" aria-hidden="true" />
      <h1 className="mt-3 text-[32px] font-extrabold leading-tight tracking-tight">Using the hub without data</h1>
      <p className="mt-2 text-[17px] text-ink-soft">
        {online ? 'You’re online right now. Here is what still works when your connection drops.' : 'You’re offline right now. Here is what you can still do.'}
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-bold">Works offline</h2>
          <ul className="mt-3 space-y-2 text-[15px] text-ink-soft">{works.map((w) => <li key={w} className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-found" aria-hidden="true" />{w}</li>)}</ul>
        </section>
        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-bold">Needs a connection</h2>
          <ul className="mt-3 space-y-2 text-[15px] text-ink-soft">{needs.map((w) => <li key={w} className="flex gap-2"><CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-pending" aria-hidden="true" />{w}</li>)}</ul>
        </section>
      </div>
      <p className="mt-6 rounded-2xl border border-line bg-raised p-4 text-[15px]">
        A report written offline is saved on this phone, not sent. When you reconnect, the hub tells you it’s ready, and you tap send.
        We never show a report as sent until it really is.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link to="/saved" className="rounded-lg bg-brand px-4 py-2.5 font-semibold text-on-solid">See what’s on this phone</Link>
        <Link to="/how-it-works" className="rounded-lg border border-line px-4 py-2.5 font-semibold">Read how it works</Link>
      </div>
    </div>
  );
}

/** Shown to the public when the team switches on "site_paused" in Settings. */
export function PausedPage({ message }: { message: string }) {
  useDocumentTitle('Back soon');
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-paper px-6 text-center">
      <LogoMark className="h-14 w-14" />
      <Hammer className="mt-6 h-8 w-8 text-brand" aria-hidden="true" />
      <h1 className="mt-3 text-[30px] font-extrabold tracking-tight">We’ll be back shortly</h1>
      <p className="mt-2 max-w-md text-[17px] text-ink-soft">{message}</p>
      <p className="mt-6 max-w-md text-sm text-muted">Found something urgent, like an ID card? Keep it safe and check back soon. Never pay anyone to get an item back.</p>
      <p className="mt-10 max-w-md text-xs text-muted">{SITE_NOTICE}</p>
      <Link to="/admin" className="mt-3 text-xs font-semibold text-muted hover:text-ink">Team sign-in</Link>
    </div>
  );
}
