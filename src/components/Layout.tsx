import { Menu, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { PARTNER_NOTICE, isDemo } from '@/lib/config';
import { settingString, usePublicConfig } from '@/lib/config-context';
import { Logo } from './Logo';

const nav = [
  { to: '/browse', label: 'Browse items' },
  { to: '/report/lost', label: 'I lost something' },
  { to: '/report/found', label: 'I found something' },
  { to: '/how-it-works', label: 'How it works' },
];

export function Layout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { config } = usePublicConfig();
  const announcement = settingString(config, 'announcement');
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow">Skip to content</a>
      {isDemo && (
        <div className="bg-ink px-4 py-2 text-center text-[13px] text-white">
          Demo mode: sample data saved in this browser only. Staff sign-in uses the password <strong>demo</strong>.
        </div>
      )}
      {announcement && <div className="bg-signal px-4 py-2 text-center text-sm font-semibold text-ink">{announcement}</div>}
      <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <Link to="/" aria-label="AFIT Lost & Found Hub, home"><Logo /></Link>
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to}
                className={({ isActive }) => `rounded-lg px-3 py-2 text-[15px] font-semibold ${isActive ? 'bg-brand-soft text-brand-dark' : 'text-ink-soft hover:bg-paper'}`}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-1 lg:hidden">
            <Link to="/browse" className="rounded-lg p-2.5 text-ink-soft hover:bg-paper" aria-label="Search items"><Search className="h-5 w-5" /></Link>
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="mobile-nav"
              className="rounded-lg p-2.5 text-ink hover:bg-paper" aria-label={open ? 'Close menu' : 'Open menu'}>
              {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
        {open && (
          <nav id="mobile-nav" className="border-t border-line bg-white px-4 pb-4 pt-2 lg:hidden" aria-label="Main">
            {[...nav, { to: '/safety', label: 'Safety and privacy' }, { to: '/contact', label: 'Contact' }].map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => `block rounded-lg px-3 py-3 text-base font-semibold ${isActive ? 'bg-brand-soft text-brand-dark' : 'text-ink'}`}>
                {n.label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>

      <main id="main" className="flex-1">
        <Outlet />
      </main>

      <footer className="mt-16 border-t border-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Logo compact />
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">{PARTNER_NOTICE}</p>
          </div>
          <div>
            <p className="mb-2 text-sm font-bold">Use the hub</p>
            <ul className="space-y-1.5 text-sm text-ink-soft">
              <li><Link className="hover:text-brand" to="/browse">Browse items</Link></li>
              <li><Link className="hover:text-brand" to="/report/lost">Report a lost item</Link></li>
              <li><Link className="hover:text-brand" to="/report/found">Report a found item</Link></li>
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
        <div className="border-t border-line py-4 text-center text-xs text-muted">
          Never pay anyone to get your item back. Handovers happen in person, in public, with an ID check.
        </div>
      </footer>
    </div>
  );
}
