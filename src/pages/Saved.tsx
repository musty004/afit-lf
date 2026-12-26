import { CloudOff, FileText, KeyRound, QrCode, Send, Smartphone, Trash2, Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/ui/Misc';
import { DRAFT_WORDS, deleteDraft, deleteMine, listDrafts, listMine, useLocalVersion, type Draft, type Mine } from '@/lib/local';
import { timeAgo } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useOnline } from '@/lib/offline';

export function SavedPage() {
  useDocumentTitle('On this phone');
  const v = useLocalVersion();
  const online = useOnline();
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [mine, setMine] = useState<Mine[] | null>(null);
  useEffect(() => { listDrafts().then(setDrafts); listMine().then(setMine); }, [v]);

  const posts = mine?.filter((m) => m.type === 'post') ?? [];
  const tags = mine?.filter((m) => m.type === 'tag') ?? [];
  const issues = mine?.filter((m) => m.type === 'issue') ?? [];
  const empty = drafts?.length === 0 && mine?.length === 0;

  return (
    <div className="mx-auto max-w-3xl px-4 pt-8">
      <PageHeader title="On this phone" intro="Drafts, posts and QR tags made on this phone. They work offline. Clearing your browser data removes them, so keep your private links somewhere safe too." />
      {empty && (
        <div className="rounded-2xl border border-dashed border-line p-8 text-center">
          <Smartphone className="mx-auto h-8 w-8 text-muted" aria-hidden="true" />
          <p className="mt-3 font-bold">Nothing saved yet</p>
          <p className="mt-1 text-[15px] text-muted">When you start a report, post an item or make a QR tag, it appears here, even without data.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link to="/report/lost" className="rounded-lg bg-brand px-4 py-2.5 font-semibold text-on-solid">Start a report</Link>
            <Link to="/tags" className="rounded-lg border border-line px-4 py-2.5 font-semibold">Create a free QR tag</Link>
          </div>
        </div>
      )}

      {!!drafts?.length && (
        <Group title="Drafts" Icon={FileText}>
          {drafts.map((d) => (
            <Row key={d.id} title={d.label || DRAFT_WORDS[d.type]} sub={`${DRAFT_WORDS[d.type]}, saved ${timeAgo(d.updatedAt)}`}
              badge={d.pending ? { text: online ? 'Ready to send' : 'Waiting for connection', tone: online ? 'bg-found-soft text-found' : 'bg-pending-soft text-pending', Icon: online ? Send : CloudOff } : undefined}
              actions={<><Link to={d.path} className="rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-on-solid">{d.pending ? 'Finish sending' : 'Continue'}</Link>
                <Remove label={`Delete draft ${d.label}`} onClick={() => deleteDraft(d.id)} /></>} />
          ))}
        </Group>
      )}
      {!!posts.length && (
        <Group title="My posts" Icon={KeyRound}>
          {posts.map((m) => (
            <Row key={m.key} title={m.title} sub={`${m.kind === 'lost' ? 'Lost' : 'Found'} item ${m.ref}, posted ${timeAgo(m.createdAt)}`}
              actions={<><Link to={`/item/${m.ref}`} className="rounded-lg border border-line px-3 py-2 text-sm font-semibold">Open</Link>
                {m.manageUrl && <a href={m.manageUrl} className="rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-on-solid">Manage</a>}
                <Remove label={`Forget ${m.ref} on this phone`} onClick={() => deleteMine(m.key)} /></>} />
          ))}
        </Group>
      )}
      {!!tags.length && (
        <Group title="My QR tags" Icon={QrCode}>
          {tags.map((m) => (
            <Row key={m.key} title={m.title} sub={`Tag ${m.ref}, made ${timeAgo(m.createdAt)}`}
              actions={<>{m.manageUrl && <a href={m.manageUrl} className="rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-on-solid">Scans and sticker</a>}
                <Remove label={`Forget tag ${m.ref} on this phone`} onClick={() => deleteMine(m.key)} /></>} />
          ))}
        </Group>
      )}
      {!!issues.length && (
        <Group title="Campus issues I reported" Icon={Wrench}>
          {issues.map((m) => (
            <Row key={m.key} title={m.title} sub={`${m.ref}, reported ${timeAgo(m.createdAt)}`}
              actions={<><Link to={`/issues/${m.ref}`} className="rounded-lg border border-line px-3 py-2 text-sm font-semibold">Follow</Link>
                <Remove label={`Forget ${m.ref} on this phone`} onClick={() => deleteMine(m.key)} /></>} />
          ))}
        </Group>
      )}
      <p className="mt-8 text-sm text-muted">Forgetting something here only removes it from this phone. It does not close or delete your post.</p>
    </div>
  );
}

function Group({ title, Icon, children }: { title: string; Icon: typeof FileText; children: React.ReactNode }) {
  return (
    <section className="mt-8" aria-label={title}>
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><Icon className="h-5 w-5 text-brand" aria-hidden="true" />{title}</h2>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">{children}</ul>
    </section>
  );
}

function Row({ title, sub, badge, actions }: { title: string; sub: string; badge?: { text: string; tone: string; Icon: typeof Send }; actions: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-3 p-4">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{title}</span>
        <span className="text-sm text-muted">{sub}</span>
        {badge && <span className={`mt-1.5 flex w-fit items-center gap-1 rounded-md px-2 py-0.5 text-[12px] font-bold ${badge.tone}`}><badge.Icon className="h-3.5 w-3.5" aria-hidden="true" />{badge.text}</span>}
      </span>
      <span className="flex flex-wrap items-center gap-2">{actions}</span>
    </li>
  );
}

function Remove({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} aria-label={label} title={label} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-danger"><Trash2 className="h-4 w-4" /></button>;
}
