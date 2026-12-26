import {
  Ban, BarChart3, ClipboardCheck, Clock, Flag, Handshake, Inbox, LogOut, Mail, MapPin, Menu, ScanLine, ScrollText, Settings, Sparkles, Tags, Users, Wrench, X, Printer, QrCode } from 'lucide-react';
import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/lib/theme';
import { PostersAdminPage, TagsAdminPage } from './TagsAdmin';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { PageLoader } from '@/components/ui/Spinner';
import { api, type StaffMember, type StaffRole } from '@/lib/api';
import { MatchesAdminPage, TagScansPage } from './Command';
import { BlockedPage } from './Blocking';
import { IssueAdminDetailPage, IssuesAdminPage } from './IssuesAdmin';
import { isDemo } from '@/lib/config';
import { useDocumentTitle } from '@/lib/hooks';
import { Overview } from './Overview';
import { ReportsPage, ReportDetailPage } from './Reports';
import { ClaimsPage } from './Claims';
import { ExpiringPage, FlaggedPage, HandoversPage } from './Lists';
import { CategoriesPage, LocationsPage } from './Reference';
import { AuditPage, EmailsPage, ROLE_INFO, SettingsPage, StaffPage } from './System';

const StaffCtx = createContext<StaffMember | null>(null);
export const useStaff = () => useContext(StaffCtx)!;

export default function AdminApp() {
  const [me, setMe] = useState<StaffMember | null | undefined>(undefined);
  const [tick, setTick] = useState(0);
  useEffect(() => api.auth.onChange(() => setTick((t) => t + 1)), []);
  useEffect(() => { api.admin.me().then(setMe).catch(() => setMe(null)); }, [tick]);

  return (
    <Routes>
      <Route path="login" element={me ? <Navigate to="/admin" replace /> : <Login />} />
      <Route path="set-password" element={<SetPassword />} />
      <Route path="*" element={me === undefined ? <PageLoader /> : me ? <StaffCtx.Provider value={me}><Shell /></StaffCtx.Provider> : <Navigate to="/admin/login" replace />} />
    </Routes>
  );
}

function Login() {
  useDocumentTitle('Team sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resetSent, setResetSent] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await api.auth.signIn(email.trim(), password);
      const me = await api.admin.me();
      if (!me) { await api.auth.signOut(); setError('This account does not have team access. Ask the main administrator to add you.'); }
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  async function reset() {
    if (!email.trim()) { setError('Enter your email first, then tap “Forgot password”.'); return; }
    try { await api.auth.sendReset(email.trim()); setResetSent(true); } catch (err) { setError((err as Error).message); }
  }
  return (
    <div className="flex min-h-dvh items-center justify-center bg-paper px-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border border-line bg-surface p-6">
        <Link to="/" aria-label="Back to the public site"><Logo /></Link>
        <h1 className="text-xl font-extrabold">Team sign-in</h1>
        {isDemo && <Alert tone="info">Demo mode: use any email and the password <strong>demo</strong>.</Alert>}
        {error && <Alert tone="error">{error}</Alert>}
        {resetSent && <Alert tone="success">If that email has an account, a reset link is on its way.</Alert>}
        <TextField label="Email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <Button type="submit" loading={busy} className="w-full">Sign in</Button>
        <button type="button" onClick={reset} className="w-full text-center text-sm font-semibold text-brand">Forgot password</button>
      </form>
    </div>
  );
}

function SetPassword() {
  useDocumentTitle('Set your password');
  const navigate = useNavigate();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault(); setError('');
    if (pw.length < 10) { setError('Use at least 10 characters.'); return; }
    if (pw !== pw2) { setError('The two passwords don’t match.'); return; }
    setBusy(true);
    try { await api.auth.setPassword(pw); navigate('/admin'); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return (
    <div className="flex min-h-dvh items-center justify-center bg-paper px-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border border-line bg-surface p-6">
        <Logo />
        <h1 className="text-xl font-extrabold">Set your password</h1>
        <p className="text-sm text-muted">Open this page from the invite or reset email. Choose a password of at least 10 characters.</p>
        {error && <Alert tone="error">{error}</Alert>}
        <TextField label="New password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <TextField label="Repeat password" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        <Button type="submit" loading={busy} className="w-full">Save password</Button>
      </form>
    </div>
  );
}

const MOD: StaffRole[] = ['admin', 'moderator'];
const ADMIN: StaffRole[] = ['admin'];
/** Who sees what. Pages a role cannot see are also left out of its routes. */
const NAV: { to: string; label: string; Icon: typeof Inbox; roles: StaffRole[]; group: string }[] = [
  { to: '/admin', label: 'Overview', Icon: BarChart3, roles: ['admin', 'moderator', 'maintenance', 'analyst'], group: '' },
  { to: '/admin/reports', label: 'Posts', Icon: Inbox, roles: MOD, group: 'Lost and found' },
  { to: '/admin/claims', label: 'Claims', Icon: ClipboardCheck, roles: MOD, group: 'Lost and found' },
  { to: '/admin/matches', label: 'Possible matches', Icon: Sparkles, roles: MOD, group: 'Lost and found' },
  { to: '/admin/flagged', label: 'Flagged', Icon: Flag, roles: MOD, group: 'Lost and found' },
  { to: '/admin/expiring', label: 'Expiring', Icon: Clock, roles: MOD, group: 'Lost and found' },
  { to: '/admin/handovers', label: 'Handovers', Icon: Handshake, roles: MOD, group: 'Lost and found' },
  { to: '/admin/tags', label: 'QR tags', Icon: QrCode, roles: MOD, group: 'QR tags' },
  { to: '/admin/scans', label: 'QR scans', Icon: ScanLine, roles: MOD, group: 'QR tags' },
  { to: '/admin/posters', label: 'Posters', Icon: Printer, roles: MOD, group: 'QR tags' },
  { to: '/admin/issues', label: 'Campus issues', Icon: Wrench, roles: ['admin', 'maintenance', 'moderator'], group: 'Maintenance' },
  { to: '/admin/categories', label: 'Categories', Icon: Tags, roles: ADMIN, group: 'Setup' },
  { to: '/admin/locations', label: 'Locations', Icon: MapPin, roles: ADMIN, group: 'Setup' },
  { to: '/admin/staff', label: 'Team', Icon: Users, roles: ADMIN, group: 'Setup' },
  { to: '/admin/settings', label: 'Settings', Icon: Settings, roles: ADMIN, group: 'Setup' },
  { to: '/admin/blocked', label: 'Blocked', Icon: Ban, roles: MOD, group: 'Records' },
  { to: '/admin/emails', label: 'Email log', Icon: Mail, roles: MOD, group: 'Records' },
  { to: '/admin/audit', label: 'Audit log', Icon: ScrollText, roles: ADMIN, group: 'Records' },
];

function Shell() {
  const me = useStaff();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  const items = NAV.filter((n) => n.roles.includes(me.role));
  const can = (path: string) => items.some((n) => n.to === `/admin/${path}`);

  const nav = (
    <nav aria-label="Dashboard">
      {items.map(({ to, label, Icon, group }, i) => (
        <div key={to}>
          {group && group !== items[i - 1]?.group && <p className="mb-1 mt-4 px-3 text-[12px] font-semibold text-muted">{group}</p>}
          <NavLink to={to} end={to === '/admin'}
            className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-semibold ${isActive ? 'bg-brand text-on-solid' : 'text-ink-soft hover:bg-paper'}`}>
            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />{label}
          </NavLink>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-dvh bg-paper lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="hidden overflow-y-auto border-r border-line bg-surface p-4 lg:sticky lg:top-0 lg:block lg:h-dvh">
        <div className="mb-6 flex items-center justify-between"><Link to="/" title="Open the public site"><Logo compact /></Link><ThemeToggle /></div>
        {nav}
        <Account />
      </aside>
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-surface px-4 lg:hidden">
        <Link to="/admin"><Logo compact /></Link>
        <div className="flex items-center gap-1"><ThemeToggle /><button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="rounded-lg p-2" aria-label="Menu">{open ? <X /> : <Menu />}</button></div>
      </header>
      {open && <div className="border-b border-line bg-surface p-4 lg:hidden">{nav}<Account /></div>}
      <main className="min-w-0 p-4 sm:p-6 lg:p-8">
        <Routes>
          <Route index element={<Overview />} />
          {can('reports') && <>
            <Route path="reports" element={<ReportsPage />} />
            <Route path="reports/:id" element={<ReportDetailPage />} />
            <Route path="claims" element={<ClaimsPage />} />
            <Route path="matches" element={<MatchesAdminPage />} />
            <Route path="flagged" element={<FlaggedPage />} />
            <Route path="expiring" element={<ExpiringPage />} />
            <Route path="handovers" element={<HandoversPage />} />
            <Route path="tags" element={<TagsAdminPage />} />
            <Route path="scans" element={<TagScansPage />} />
            <Route path="posters" element={<PostersAdminPage />} />
            <Route path="emails" element={<EmailsPage />} />
            <Route path="blocked" element={<BlockedPage />} />
          </>}
          {can('issues') && <>
            <Route path="issues" element={<IssuesAdminPage />} />
            <Route path="issues/:id" element={<IssueAdminDetailPage />} />
          </>}
          {me.role === 'admin' && <>
            <Route path="categories" element={<CategoriesPage />} />
            <Route path="locations" element={<LocationsPage />} />
            <Route path="staff" element={<StaffPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="audit" element={<AuditPage />} />
          </>}
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </main>
    </div>
  );
}

function Account() {
  const me = useStaff();
  return (
    <div className="mt-6 border-t border-line pt-4">
      <p className="truncate text-sm font-semibold">{me.full_name}</p>
      <p className="text-xs text-muted">{ROLE_INFO[me.role].label}</p>
      <button onClick={() => api.auth.signOut()} className="mt-3 inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold text-ink-soft hover:bg-paper">
        <LogOut className="h-4 w-4" />Sign out
      </button>
    </div>
  );
}

export function AdminHeader({ title, intro, actions }: { title: string; intro?: ReactNode; actions?: ReactNode }) {
  useDocumentTitle(title);
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {intro && <p className="mt-1 text-[15px] text-muted">{intro}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
