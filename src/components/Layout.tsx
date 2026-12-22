import { Download, Menu, Search, WifiOff, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { BUILDER, SITE_NOTICE, isDemo } from '@/lib/config';
import { settingString, usePublicConfig } from '@/lib/config-context';
import { useInstallPrompt, useOnline } from '@/lib/offline';
import { ThemeToggle } from '@/lib/theme';
import { Logo } from './Logo';

const nav = [
  { to: '/browse', label: 'Browse items' },
  { to: '/report/lost', label: 'I lost something' },
  { to: '/report/found', label: 'I found something' },
  { to: '/tags', label: 'QR tags' },
  { to: '/how-it-works', label: 'How it works' },
];

export function Layout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { config } = usePublicConfig();
  const announcement = settingString(config, 'announcement');
  const online = useOnline();
  const install = useInstallPrompt();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">Skip to content</a>
      {isDemo && (
        <div className="border-b border-line bg-raised px-4 py-2 text-center text-[13px] text-ink-soft">
          Demo mode: these are sample posts, saved in this browser only. Team sign-in password: <strong className="text-ink">demo</strong>
        </div>
      )}
      {announcement && <div className="bg-signal px-4 py-2 text-center text-sm font-semibold text-[#0c1524]">{announcement}</div>}
      <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <Link to="/" aria-label="AFIT Lost & Found Hub, home"><Logo /></Link>
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to}
                className={({ isActive }) => `rounded-lg px-3 py-2 text-[15px] font-semibold ${isActive ? 'bg-brand-soft text-brand-dark' : 'text-ink-soft hover:bg-raised hover:text-ink'}`}>
                {n.label}
              </NavLink>
            ))}
            <ThemeToggle className="ml-1" />
          </nav>
          <div className="flex items-center gap-0.5 lg:hidden">
            <ThemeToggle />
            <Link to="/browse" className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink-soft hover:bg-raised" aria-label="Search items"><Search className="h-5 w-5" /></Link>
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="mobile-nav"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink hover:bg-raised" aria-label={open ? 'Close menu' : 'Open menu'}>
              {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
        {open && (
          <nav id="mobile-nav" className="border-t border-line bg-paper px-4 pb-4 pt-2 lg:hidden" aria-label="Main">
            {[...nav, { to: '/safety', label: 'Safety and privacy' }, { to: '/contact', label: 'Contact' }].map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => `block rounded-lg px-3 py-3 text-base font-semibold ${isActive ? 'bg-brand-soft text-brand-dark' : 'text-ink'}`}>
                {n.label}
              </NavLink>
            ))}
            {install && (
              <button type="button" onClick={install} className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-3 text-left text-base font-semibold text-brand">
                <Download className="h-5 w-5" aria-hidden="true" /> Install the app on this phone
              </button>
            )}
          </nav>
        )}
        {!online && (
          <div role="status" className="border-t border-line bg-pending-soft px-4 py-2 text-center text-[13px] font-semibold text-pending">
            <WifiOff className="mr-1.5 inline h-4 w-4 align-[-3px]" aria-hidden="true" />
            You’re offline. Items you’ve already opened are still here. Posting and claiming need a connection.
          </div>
        )}
      </header>

      <main id="main" className="flex-1">
        <Outlet />
      </main>

      <footer className="mt-20 border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Logo compact />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">{SITE_NOTICE}</p>
            <p className="mt-3 text-sm text-ink-soft">
              Built by <a href={BUILDER.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand hover:underline">{BUILDER.name}</a>
            </p>
            {install && (
              <button type="button" onClick={install} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-ink hover:bg-raised">
                <Download className="h-4 w-4" aria-hidden="true" /> Install the app
              </button>
            )}
          </div>
          <div>
            <p className="mb-2 text-sm font-bold">Use the hub</p>
            <ul className="space-y-1.5 text-sm text-ink-soft">
              <li><Link className="hover:text-brand" to="/browse">Browse items</Link></li>
              <li><Link className="hover:text-brand" to="/report/lost">Report a lost item</Link></li>
              <li><Link className="hover:text-brand" to="/report/found">Report a found item</Link></li>
              <li><Link className="hover:text-brand" to="/tags">Make a QR tag</Link></li>
              <li><Link className="hover:text-brand" to="/manage">Manage my post</Link></li>
            </ul>
          </div>
          <div>
            <p className="mb-2 text-sm font-bold">About</p>
            <ul className="space-y-1.5 text-sm text-ink-soft">
              <li><Link className="hover:text-brand" to="/about">About the hub</Link></li>
              <li><Link className="hover:text-brand" to="/how-it-works">How it works</Link></li>
              <li><Link className="hover:text-brand" to="/safety">Safety and privacy</Link></li>
              <li><Link className="hover:text-brand" to="/terms">Terms of use</Link></li>
              <li><Link className="hover:text-brand" to="/contact">Contact</Link></li>
              <li><Link className="hover:text-brand" to="/admin">Team sign-in</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-line px-4 py-4 text-center text-xs text-muted">
          Never pay anyone to get your item back. Handovers happen in person, in public, with an ID check.
        </div>
      </footer>
    </div>
  );
}
