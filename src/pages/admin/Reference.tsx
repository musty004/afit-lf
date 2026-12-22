import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Pill } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox, TextField } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { PageLoader } from '@/components/ui/Spinner';
import { api, type Category, type Location } from '@/lib/api';
import { useAsync } from '@/lib/hooks';
import { AdminHeader } from './AdminApp';

function slugify(s: string) { return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40); }

export function CategoriesPage() {
  const { data, loading, error, reload } = useAsync(() => api.admin.listCategories(), []);
  const [edit, setEdit] = useState<Partial<Category> | null>(null);
  return (
    <>
      <AdminHeader title="Categories" intro="Turn a category off instead of deleting it, so old posts keep their category."
        actions={<Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setEdit({ name: '', slug: '', is_sensitive: false, is_active: true, sort_order: 50 })}>Add category</Button>} />
      {loading ? <PageLoader /> : error ? <Alert tone="error">{error}</Alert> : (
        <RefList rows={(data ?? []).map((c) => ({ id: c.id, name: c.name, sub: `${c.slug}${c.is_sensitive ? ' · photos kept private' : ''}`, active: c.is_active, raw: c }))} onEdit={(c) => setEdit(c as Category)} />
      )}
      {edit && <CategoryModal value={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </>
  );
}

function CategoryModal({ value, onClose, onSaved }: { value: Partial<Category>; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(e: FormEvent) {
    e.preventDefault();
    const name = v.name?.trim() ?? '';
    if (name.length < 2) { setError('Enter a name'); return; }
    setBusy(true); setError('');
    try { await api.admin.saveCategory({ ...v, name, slug: v.slug || slugify(name) }); onSaved(); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} title={v.id ? 'Edit category' : 'Add category'}>
      <form onSubmit={save} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <TextField label="Name" maxLength={40} value={v.name ?? ''} onChange={(e) => setV({ ...v, name: e.target.value, slug: v.id ? v.slug : slugify(e.target.value) })} />
        <TextField label="Short name" hint="Lowercase letters, numbers and dashes." maxLength={40} value={v.slug ?? ''} onChange={(e) => setV({ ...v, slug: slugify(e.target.value) })} />
        <TextField label="Order" type="number" value={String(v.sort_order ?? 50)} onChange={(e) => setV({ ...v, sort_order: Number(e.target.value) })} />
        <Checkbox checked={Boolean(v.is_sensitive)} onChange={(c) => setV({ ...v, is_sensitive: c })} label="Sensitive: never show photos publicly (ID cards, bank cards)" />
        <Checkbox checked={v.is_active !== false} onChange={(c) => setV({ ...v, is_active: c })} label="Show this category on the forms" />
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>Save</Button></div>
      </form>
    </Modal>
  );
}

export function LocationsPage() {
  const { data, loading, error, reload } = useAsync(() => api.admin.listLocations(), []);
  const [edit, setEdit] = useState<Partial<Location> | null>(null);
  return (
    <>
      <AdminHeader title="Campus locations" intro="The places people can choose on the forms. Keep it to well-known, public places."
        actions={<Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setEdit({ name: '', zone: '', is_active: true, sort_order: 50 })}>Add location</Button>} />
      {loading ? <PageLoader /> : error ? <Alert tone="error">{error}</Alert> : (
        <RefList rows={(data ?? []).map((l) => ({ id: l.id, name: l.name, sub: l.zone ?? '', active: l.is_active, raw: l }))} onEdit={(l) => setEdit(l as Location)} />
      )}
      {edit && <LocationModal value={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </>
  );
}

function LocationModal({ value, onClose, onSaved }: { value: Partial<Location>; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(e: FormEvent) {
    e.preventDefault();
    const name = v.name?.trim() ?? '';
    if (name.length < 2) { setError('Enter a name'); return; }
    setBusy(true); setError('');
    try { await api.admin.saveLocation({ ...v, name, zone: v.zone?.trim() || null }); onSaved(); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} title={v.id ? 'Edit location' : 'Add location'}>
      <form onSubmit={save} className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <TextField label="Name" maxLength={60} value={v.name ?? ''} onChange={(e) => setV({ ...v, name: e.target.value })} />
        <TextField label="Area" optional hint="For example: Academic, Hostels" maxLength={40} value={v.zone ?? ''} onChange={(e) => setV({ ...v, zone: e.target.value })} />
        <TextField label="Order" type="number" value={String(v.sort_order ?? 50)} onChange={(e) => setV({ ...v, sort_order: Number(e.target.value) })} />
        <Checkbox checked={v.is_active !== false} onChange={(c) => setV({ ...v, is_active: c })} label="Show this location on the forms" />
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>Save</Button></div>
      </form>
    </Modal>
  );
}

function RefList({ rows, onEdit }: { rows: { id: number; name: string; sub: string; active: boolean; raw: unknown }[]; onEdit: (raw: unknown) => void }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center gap-3 p-3.5">
          <div className="min-w-0 flex-1"><p className="font-semibold">{r.name}</p>{r.sub && <p className="truncate text-sm text-muted">{r.sub}</p>}</div>
          {!r.active && <Pill>Hidden</Pill>}
          <Button size="sm" variant="secondary" onClick={() => onEdit(r.raw)}>Edit</Button>
        </li>
      ))}
    </ul>
  );
}
