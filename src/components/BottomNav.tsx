import { HandHeart, Home, PackageSearch, Plus, QrCode, Search, Smartphone, Wrench, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { usePublicConfig } from '@/lib/config-context';
import { listDrafts, useLocalVersion } from '@/lib/local';

/** The app-style bar at the bottom of phone screens. */
export function BottomNav() {
  const { config } = usePublicConfig();
  const issues = config?.settings.issues_enabled === true;
  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState(0);
  const ref = useRef<HTMLDialogElement>(null);
  const { pathname } = useLocation();
  const v = useLocalVersion();

  useEffect(() => { listDrafts().then((d) => setDrafts(d.length)); }, [v]);
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const item = 'flex flex-1 flex-col items-center justify-center gap-0.5 pt-2 pb-1.5 text-[11px] font-semibold';
  const cls = ({ isActive }: { isActive: boolean }) => `${item} ${isActive ? 'text-brand' : 'text-muted'}`;

  return (
    <>
      <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-md items-stretch">
          <NavLink to="/" end className={cls}><Home className="h-5 w-5" aria-hidden="true" />Home</NavLink>
          <NavLink to="/browse" className={cls}><Search className="h-5 w-5" aria-hidden="true" />Browse</NavLink>
          <button type="button" onClick={() => setOpen(true)} className={`${item} text-ink`} aria-haspopup="dialog">
            <span className="-mt-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-on-solid shadow-lg shadow-black/30"><Plus className="h-6 w-6" aria-hidden="true" /></span>
            Report
          </button>
          <NavLink to="/tags" className={cls}><QrCode className="h-5 w-5" aria-hidden="true" />QR tags</NavLink>
          <NavLink to="/saved" className={cls}>
            <span className="relative"><Smartphone className="h-5 w-5" aria-hidden="true" />
              {drafts > 0 && <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-lost px-1 text-[10px] text-on-solid">{drafts}</span>}
            </span>
            On this phone
          </NavLink>
        </div>
      </nav>
      <dialog ref={ref} onClose={() => setOpen(false)} aria-labelledby="report-sheet"
        className="m-0 mt-auto w-full max-w-none rounded-t-3xl border-t border-line p-0 backdrop:bg-black/60 lg:hidden">
        <div className="mx-auto max-w-md px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" aria-hidden="true" />
          <div className="mb-3 flex items-center justify-between">
            <h2 id="report-sheet" className="text-lg font-extrabold">What do you want to report?</h2>
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 text-muted hover:bg-raised" aria-label="Close"><X className="h-5 w-5" /></button>
          </div>
          <ul className="space-y-2">
            <SheetLink to="/report/lost" Icon={PackageSearch} tone="text-lost" title="I lost something" sub="Check matches and post it" />
            <SheetLink to="/report/found" Icon={HandHeart} tone="text-found" title="I found something" sub="Help it get back to its owner" />
            {issues && <SheetLink to="/report/issue" Icon={Wrench} tone="text-handover" title="A campus issue" sub="Broken lights, plumbing, unsafe areas" />}
          </ul>
        </div>
      </dialog>
    </>
  );
}

function SheetLink({ to, Icon, tone, title, sub }: { to: string; Icon: typeof Plus; tone: string; title: string; sub: string }) {
  return (
    <li>
      <Link to={to} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 hover:border-brand">
        <Icon className={`h-6 w-6 ${tone}`} aria-hidden="true" />
        <span><span className="block font-bold">{title}</span><span className="text-sm text-muted">{sub}</span></span>
      </Link>
    </li>
  );
}
