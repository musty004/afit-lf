// Demo mode: the whole platform running in the browser with sample data.
// Used when no Supabase project is configured, so you can preview every screen.
// Data is saved in this browser only. Staff sign-in: any email, password "demo".
import { illustrationFor } from '@/lib/illustration';
import {
  ACTIVE_STATUSES, CLAIMABLE_STATUSES, EDITABLE_STATUSES, FINAL_STATUSES, addDays, canRenew, statusAfterClaim,
  statusAfterEdit, statusAfterRenew, type LfStatus,
} from '@shared/logic.ts';
import { claimInputSchema, fieldErrors, reportInputSchema } from '@shared/schemas.ts';
import {
  ApiError, type AdminClaim, type AdminReportDetail, type AdminReportRow, type Api, type AuditEntry, type Category,
  type DashboardStats, type Handover, type Location, type ManageView, type PublicReport, type SettingRow, type StaffMember,
} from './types';

interface DemoReport {
  id: string; ref_code: string; kind: 'lost' | 'found'; status: LfStatus; title: string; category_id: number;
  description: string; colour: string | null; brand: string | null; location_id: number | null; location_detail: string | null;
  occurred_on: string; occurred_time: string; approved_at: string | null; expires_at: string | null; returned_at: string | null;
  created_at: string; rejection_reason: string | null; status_before_hidden: LfStatus | null; token: string;
  private: ManageView['private']; photos: string[];
}
interface DemoFlag { id: string; report_id: string; reason: string; details: string | null; device: string; created_at: string; resolved_at: string | null }
interface Store {
  categories: Category[]; locations: Location[]; settings: SettingRow[]; reports: DemoReport[];
  claims: AdminClaim[]; flags: DemoFlag[]; handovers: Handover[]; audit: AuditEntry[]; staff: StaffMember[];
  signedIn: string | null; seq: number;
}

const KEY = 'lfhub-demo-v2';
const listeners = new Set<() => void>();
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const uid = () => crypto.randomUUID();
const iso = (d: Date) => d.toISOString();
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000);
const dateOnly = (d: Date) => d.toISOString().slice(0, 10);

function seed(): Store {
  // Same names and slugs as supabase/seed.sql.
  const categories: Category[] = ([
    ['Phone', 'phone'], ['Laptop or tablet', 'laptop'], ['ID card', 'id-card'], ['ATM or bank card', 'bank-card'],
    ['Wallet or purse', 'wallet'], ['Bag', 'bag'], ['Keys', 'keys'], ['Books and notes', 'books'], ['Calculator', 'calculator'],
    ['Earphones or charger', 'accessories'], ['Clothing', 'clothing'], ['Jewellery or watch', 'jewellery'], ['Other', 'other'],
  ] as const).map(([name, slug], i) => ({
    id: i + 1, name, slug,
    is_sensitive: name === 'ID card' || name === 'ATM or bank card', sort_order: i + 1, is_active: true,
  }));
  const locations: Location[] = [
    'Library', 'Lecture theatres', 'Faculty of Engineering', 'Faculty of Science', 'Laboratories and workshops',
    'Male hostels', 'Female hostels', 'Cafeteria', 'Mosque', 'Chapel', 'Sports complex', 'Admin block', 'Car park',
    'Shuttle or bus', 'Other place on campus',
  ].map((name, i) => ({ id: i + 1, name, zone: null, sort_order: i + 1, is_active: true }));
  const settings: SettingRow[] = [
    { key: 'site_name', value: 'AFIT Lost & Found Hub', is_public: true, description: 'Name shown across the site' },
    { key: 'expiry_days', value: 60, is_public: true, description: 'Days before a post expires unless renewed' },
    { key: 'retention_days', value: 180, is_public: false, description: 'Days after a post ends before personal details are removed' },
    { key: 'flag_threshold', value: 3, is_public: false, description: 'Reports from different devices before a post is hidden' },
    { key: 'max_reports_per_day', value: 3, is_public: false, description: 'Posts allowed per device and network each day' },
    { key: 'max_claims_per_day', value: 5, is_public: false, description: 'Claims allowed per device and network each day' },
    { key: 'require_found_photo', value: false, is_public: true, description: 'Require at least one photo for found items' },
    { key: 'contact_email', value: 'hello@example.com', is_public: true, description: 'Public contact email' },
    { key: 'contact_whatsapp', value: '', is_public: true, description: 'Public WhatsApp number for the team, optional' },
    { key: 'announcement', value: '', is_public: true, description: 'Short notice shown at the top of every page, optional' },
    { key: 'handover_places', value: ['In front of the library', 'Cafeteria entrance', 'Main gate security post'], is_public: true, description: 'Suggested safe places for handovers' },
  ];
  const mk = (n: number, kind: 'lost' | 'found', status: LfStatus, title: string, category_id: number, location_id: number,
    description: string, colour: string | null, ago: number, extra: Partial<DemoReport> = {}): DemoReport => ({
    id: uid(), ref_code: `LF-${n}`, kind, status, title, category_id, description, colour, brand: null, location_id,
    location_detail: null, occurred_on: dateOnly(daysAgo(ago + 1)), occurred_time: 'afternoon',
    approved_at: status === 'pending' ? null : iso(daysAgo(ago)), expires_at: status === 'pending' ? null : iso(addDays(daysAgo(ago), 60)),
    returned_at: status === 'returned' ? iso(daysAgo(Math.max(ago - 2, 0))) : null, created_at: iso(daysAgo(ago)),
    rejection_reason: null, status_before_hidden: null, token: uid().replace(/-/g, '').slice(0, 43).padEnd(43, 'x'),
    private: { contact_name: 'Sample person', contact_email: 'sample@example.com', contact_phone: null, preferred_contact: 'email', private_details: null, hidden_detail: kind === 'found' ? 'Sample hidden detail' : null },
    photos: [illustrationFor(categories.find((c) => c.id === category_id)?.slug)], ...extra,
  });
  const reports = [
    mk(4821, 'found', 'approved', 'Black Tecno phone', 1, 1, 'Found a black Tecno phone on the library steps. It has a clear case.', 'Black', 1, { brand: 'Tecno', private: { contact_name: 'Sample finder', contact_email: 'finder@example.com', contact_phone: null, preferred_contact: 'email', private_details: 'Battery was at about 40%.', hidden_detail: 'Lock screen shows a red car' } }),
    mk(3307, 'lost', 'approved', 'Blue backpack with notes', 6, 2, 'Blue backpack with my thermodynamics notes and a grey water bottle inside.', 'Blue', 2),
    mk(5190, 'found', 'claimed', 'Casio scientific calculator', 9, 3, 'Casio fx-991 calculator left in the engineering drawing studio.', 'Grey', 3, { brand: 'Casio', private: { contact_name: 'Sample finder', contact_email: 'finder2@example.com', contact_phone: null, preferred_contact: 'email', private_details: null, hidden_detail: 'Initials scratched on the back cover' } }),
    mk(6402, 'lost', 'approved', 'Silver wristwatch', 12, 11, 'Silver watch with a black face, lost during evening football.', 'Silver', 4),
    mk(7718, 'found', 'approved', 'Student ID card', 3, 8, 'Student ID card found at the cafeteria. Owner can collect it from the team.', null, 2),
    mk(2245, 'found', 'returned', 'Set of keys with red tag', 7, 6, 'Three keys on a ring with a red plastic tag.', 'Red', 9),
    mk(8836, 'lost', 'pending', 'HP laptop charger', 10, 1, 'HP laptop charger, blue tip, lost on the second floor reading area.', 'Black', 0),
    mk(9054, 'found', 'pending', 'Brown leather wallet', 5, 9, 'Brown wallet found near the mosque entrance after Jumu\'ah.', 'Brown', 0),
  ];
  const claims: AdminClaim[] = [{
    id: uid(), ref_code: 'CL-1042', report_id: reports[2].id, kind: 'claim', status: 'pending',
    claimant_name: 'Sample claimant', claimant_email: 'claimant@example.com', claimant_phone: null, preferred_contact: 'email',
    description: 'It is my Casio fx-991, it has my initials scratched on the back cover.', hidden_answer: 'Initials scratched on the back',
    info_request: null, admin_note: null, created_at: iso(daysAgo(1)), decided_at: null,
  }];
  const staff: StaffMember[] = [{
    user_id: 'demo-admin', full_name: 'Demo Administrator', email: 'admin@example.com', role: 'admin',
    can_record_handover: true, notify_new_reports: true, is_active: true, created_at: iso(daysAgo(30)),
  }];
  return { categories, locations, settings, reports, claims, flags: [], handovers: [], audit: [], staff, signedIn: null, seq: 100 };
}

function load(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Store;
  } catch { /* storage unavailable */ }
  return seed();
}
let store = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* storage unavailable */ }
  listeners.forEach((l) => l());
}
export function resetDemo() { store = seed(); save(); }

const cat = (id: number) => store.categories.find((c) => c.id === id);
const loc = (id: number | null) => (id ? store.locations.find((l) => l.id === id) : undefined);
const setting = (key: string) => store.settings.find((s) => s.key === key)?.value;
const isPublic = (r: DemoReport) => Boolean(r.approved_at) && ['approved', 'claimed', 'under_review', 'handover_arranged', 'returned'].includes(r.status);

function toPublic(r: DemoReport): PublicReport {
  const c = cat(r.category_id);
  return {
    id: r.id, ref_code: r.ref_code, kind: r.kind, status: r.status, title: r.title, category_id: r.category_id,
    category: c?.name ?? '', category_slug: c?.slug ?? '', description: r.description, colour: r.colour, brand: r.brand,
    location_id: r.location_id, location: loc(r.location_id)?.name ?? null, location_detail: r.location_detail,
    occurred_on: r.occurred_on, occurred_time: r.occurred_time as PublicReport['occurred_time'], approved_at: r.approved_at,
    expires_at: r.expires_at, returned_at: r.returned_at, created_at: r.created_at, photos: c?.is_sensitive ? [] : r.photos,
  };
}
function toAdminRow(r: DemoReport): AdminReportRow {
  return {
    id: r.id, ref_code: r.ref_code, kind: r.kind, status: r.status, title: r.title, description: r.description,
    colour: r.colour, brand: r.brand, location_detail: r.location_detail, category: cat(r.category_id)?.name ?? null,
    location: loc(r.location_id)?.name ?? null, occurred_on: r.occurred_on, created_at: r.created_at,
    approved_at: r.approved_at, expires_at: r.expires_at, returned_at: r.returned_at, rejection_reason: r.rejection_reason,
    open_flags: store.flags.filter((f) => f.report_id === r.id && !f.resolved_at).length,
  };
}
function manageView(r: DemoReport): ManageView {
  const p = toPublic(r);
  return {
    report: { ...p, category: p.category, rejection_reason: r.rejection_reason },
    private: r.private, photos: r.photos, claimCount: store.claims.filter((c) => c.report_id === r.id).length,
    can: { edit: EDITABLE_STATUSES.includes(r.status), close: !FINAL_STATUSES.includes(r.status), renew: canRenew(r.status, r.expires_at) },
  };
}
function nextRef(prefix: string) { store.seq += 1; return `${prefix}-${String(1000 + ((store.seq * 7919) % 9000)).padStart(4, '0')}`; }
function audit(action: string, entity: string, entityId: string | null, details: Record<string, unknown> = {}) {
  store.audit.unshift({ id: store.audit.length + 1, actor_email: me()?.email ?? null, action, entity, entity_id: entityId, details, created_at: iso(new Date()) });
}
function me(): StaffMember | null { return store.staff.find((s) => s.user_id === store.signedIn && s.is_active) ?? null; }
function requireMe(adminOnly = false): StaffMember {
  const m = me();
  if (!m) throw new ApiError('Please sign in', 401);
  if (adminOnly && m.role !== 'admin') throw new ApiError('Only the main administrator can do this', 403);
  return m;
}
function find(id: string): DemoReport {
  const r = store.reports.find((x) => x.id === id);
  if (!r) throw new ApiError('Report not found', 404);
  return r;
}
async function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.readAsDataURL(b); });
}

export const demoApi: Api = {
  mode: 'demo',
  async getConfig() {
    await wait(100);
    return {
      categories: store.categories.filter((c) => c.is_active), locations: store.locations.filter((l) => l.is_active),
      settings: Object.fromEntries(store.settings.filter((s) => s.is_public).map((s) => [s.key, s.value])),
    };
  },
  async listReports(f) {
    await wait();
    const q = f.q?.trim().toLowerCase();
    let items = store.reports.filter(isPublic);
    if (f.status === 'returned') items = items.filter((r) => r.status === 'returned');
    else if (f.status !== 'all') items = items.filter((r) => ACTIVE_STATUSES.includes(r.status));
    if (f.kind) items = items.filter((r) => r.kind === f.kind);
    if (f.category_id) items = items.filter((r) => r.category_id === f.category_id);
    if (f.location_id) items = items.filter((r) => r.location_id === f.location_id);
    if (f.from) items = items.filter((r) => r.occurred_on >= f.from!);
    if (q) items = items.filter((r) => `${r.ref_code} ${r.title} ${r.description} ${r.colour ?? ''} ${r.brand ?? ''}`.toLowerCase().includes(q));
    items.sort((a, b) => (b.approved_at ?? '').localeCompare(a.approved_at ?? ''));
    const size = f.pageSize ?? 12, page = f.page ?? 0;
    return { items: items.slice(page * size, page * size + size).map(toPublic), total: items.length };
  },
  async getReport(ref) {
    await wait(150);
    const r = store.reports.find((x) => x.ref_code === ref.toUpperCase());
    return r && isPublic(r) ? toPublic(r) : null;
  },
  async getStats() {
    return {
      active: store.reports.filter((r) => isPublic(r) && ACTIVE_STATUSES.includes(r.status)).length,
      returned: store.reports.filter((r) => r.status === 'returned').length,
    };
  },
  async submitReport(v, photos, proof) {
    await wait(600);
    const parsed = reportInputSchema.safeParse({ ...v, photos: photos.map((p) => ({ type: p.type, size: p.size })), ...proof });
    if (!parsed.success) throw new ApiError('Please check the highlighted fields', 422, fieldErrors(parsed.error));
    const d = parsed.data;
    const ref = nextRef('LF');
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[b % 64]).join('').slice(0, 43);
    store.reports.unshift({
      id: uid(), ref_code: ref, kind: d.kind, status: 'pending', title: d.title, category_id: d.category_id,
      description: d.description, colour: d.colour ?? null, brand: d.brand ?? null, location_id: d.location_id ?? null,
      location_detail: d.location_detail ?? null, occurred_on: d.occurred_on, occurred_time: d.occurred_time,
      approved_at: null, expires_at: null, returned_at: null, created_at: iso(new Date()), rejection_reason: null,
      status_before_hidden: null, token,
      private: { contact_name: d.contact_name, contact_email: d.contact_email ?? null, contact_phone: d.contact_phone ?? null, preferred_contact: d.preferred_contact, private_details: d.private_details ?? null, hidden_detail: d.kind === 'found' ? d.hidden_detail ?? null : null },
      photos: await Promise.all(photos.map(blobToDataUrl)),
    });
    save();
    return { refCode: ref, manageUrl: `${location.origin}/manage/${ref}#t=${token}`, photoErrors: 0 };
  },
  async submitClaim(v, proof) {
    await wait(500);
    const parsed = claimInputSchema.safeParse({ ...v, ...proof });
    if (!parsed.success) throw new ApiError('Please check the highlighted fields', 422, fieldErrors(parsed.error));
    const r = store.reports.find((x) => x.ref_code === parsed.data.report_ref);
    if (!r || !isPublic(r)) throw new ApiError('We could not find that item', 404);
    if (!CLAIMABLE_STATUSES.includes(r.status)) throw new ApiError('This item is no longer taking claims', 409);
    if (r.kind === 'found' && !parsed.data.hidden_answer) throw new ApiError('Please answer the question about the item', 422, { hidden_answer: 'Answer the question about the item' });
    const ref = nextRef('CL');
    store.claims.unshift({
      id: uid(), ref_code: ref, report_id: r.id, kind: r.kind === 'found' ? 'claim' : 'sighting', status: 'pending',
      claimant_name: parsed.data.claimant_name, claimant_email: parsed.data.claimant_email ?? null, claimant_phone: parsed.data.claimant_phone ?? null,
      preferred_contact: parsed.data.preferred_contact, description: parsed.data.description, hidden_answer: parsed.data.hidden_answer ?? null,
      info_request: null, admin_note: null, created_at: iso(new Date()), decided_at: null,
    });
    r.status = statusAfterClaim(r.status);
    save();
    return { refCode: ref };
  },
  async flagReport(ref, reason, details, proof) {
    await wait(300);
    const r = store.reports.find((x) => x.ref_code === ref);
    if (!r) throw new ApiError('We could not find that item', 404);
    if (!store.flags.some((f) => f.report_id === r.id && f.device === proof.deviceId)) {
      store.flags.push({ id: uid(), report_id: r.id, reason, details: details || null, device: proof.deviceId, created_at: iso(new Date()), resolved_at: null });
    }
    const open = store.flags.filter((f) => f.report_id === r.id && !f.resolved_at).length;
    if (open >= Number(setting('flag_threshold') ?? 3) && isPublic(r) && r.status !== 'returned') {
      r.status_before_hidden = r.status; r.status = 'hidden';
    }
    save();
  },
  async manage(ref, token, action, data) {
    await wait(300);
    const r = store.reports.find((x) => x.ref_code === ref.toUpperCase());
    if (!r || r.token !== token) throw new ApiError('This private link is not valid. Check that you copied all of it.', 404);
    if (action === 'update') {
      if (!EDITABLE_STATUSES.includes(r.status)) throw new ApiError('This post can no longer be edited', 409);
      const d = data ?? {};
      const pubKeys = ['title', 'description', 'colour', 'brand', 'location_id', 'location_detail', 'occurred_on', 'occurred_time', 'category_id'] as const;
      let changed = false;
      for (const k of pubKeys) if (k in d && String(d[k] ?? '') !== String(r[k] ?? '')) { (r as unknown as Record<string, unknown>)[k] = d[k] ?? null; changed = true; }
      for (const k of Object.keys(r.private) as (keyof ManageView['private'])[]) if (k in d) (r.private as Record<string, unknown>)[k] = d[k] ?? null;
      r.status = statusAfterEdit(r.status, changed);
    } else if (action === 'close') {
      if (FINAL_STATUSES.includes(r.status)) throw new ApiError('This post is already finished', 409);
      r.status = 'closed';
    } else if (action === 'renew') {
      if (!canRenew(r.status, r.expires_at)) throw new ApiError('This post cannot be renewed yet', 409);
      r.expires_at = iso(addDays(new Date(), Number(setting('expiry_days') ?? 60)));
      if (r.status === 'expired') r.status = statusAfterRenew(r.approved_at);
    }
    save();
    return manageView(r);
  },
  auth: {
    async signIn(email, password) {
      await wait(400);
      if (password !== 'demo') throw new ApiError('In demo mode the password is "demo"');
      const existing = store.staff.find((s) => s.email === email.toLowerCase());
      store.signedIn = existing?.user_id ?? 'demo-admin';
      save();
    },
    async signOut() { store.signedIn = null; save(); },
    async sendReset() { await wait(300); },
    async setPassword() { await wait(300); },
    async hasSession() { return Boolean(store.signedIn); },
    onChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },
  },
  admin: {
    async me() { return me(); },
    async stats(): Promise<DashboardStats> {
      requireMe();
      const by_status: DashboardStats['by_status'] = {};
      const by_kind: DashboardStats['by_kind'] = {};
      const catCount = new Map<string, number>(), locCount = new Map<string, number>();
      for (const r of store.reports) {
        by_status[r.status] = (by_status[r.status] ?? 0) + 1;
        by_kind[r.kind] = (by_kind[r.kind] ?? 0) + 1;
        const c = cat(r.category_id)?.name ?? 'Other'; catCount.set(c, (catCount.get(c) ?? 0) + 1);
        const l = loc(r.location_id)?.name; if (l) locCount.set(l, (locCount.get(l) ?? 0) + 1);
      }
      const weekly = Array.from({ length: 8 }, (_, i) => {
        const start = daysAgo((7 - i) * 7), end = daysAgo((6 - i) * 7);
        return {
          week: dateOnly(start),
          reported: store.reports.filter((r) => r.created_at >= iso(start) && r.created_at < iso(end)).length,
          returned: store.reports.filter((r) => r.returned_at && r.returned_at >= iso(start) && r.returned_at < iso(end)).length,
        };
      });
      const returned = store.reports.filter((r) => r.returned_at);
      return {
        by_status, by_kind,
        by_category: [...catCount].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
        by_location: [...locCount].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 8),
        weekly,
        pending_claims: store.claims.filter((c) => c.status === 'pending' || c.status === 'info_requested').length,
        open_flags: new Set(store.flags.filter((f) => !f.resolved_at).map((f) => f.report_id)).size,
        expiring_soon: store.reports.filter((r) => r.status === 'approved' && r.expires_at && r.expires_at < iso(addDays(new Date(), 7))).length,
        avg_days_to_return: returned.length ? Math.round(returned.reduce((s, r) => s + (Date.parse(r.returned_at!) - Date.parse(r.created_at)) / 86400000, 0) / returned.length * 10) / 10 : null,
        returned_total: store.reports.filter((r) => r.status === 'returned').length,
      };
    },
    async listReports({ status = 'all', kind, q, page = 0 }) {
      requireMe(); await wait(150);
      let items = store.reports.slice();
      if (status !== 'all') items = items.filter((r) => r.status === status);
      if (kind) items = items.filter((r) => r.kind === kind);
      if (q?.trim()) items = items.filter((r) => `${r.ref_code} ${r.title} ${r.description}`.toLowerCase().includes(q.trim().toLowerCase()));
      return { items: items.slice(page * 25, page * 25 + 25).map(toAdminRow), total: items.length };
    },
    async getReport(id): Promise<AdminReportDetail> {
      requireMe(); await wait(150);
      const r = find(id);
      return {
        ...toAdminRow(r), category_id: r.category_id, location_id: r.location_id, occurred_time: r.occurred_time,
        category_sensitive: Boolean(cat(r.category_id)?.is_sensitive), private: r.private,
        photos: r.photos.map((url) => ({ url, public: Boolean(r.approved_at) && !cat(r.category_id)?.is_sensitive })),
        claims: store.claims.filter((c) => c.report_id === r.id),
        flags: store.flags.filter((f) => f.report_id === r.id).map((f) => ({ id: f.id, reason: f.reason as AdminReportDetail['flags'][0]['reason'], details: f.details, created_at: f.created_at, resolved_at: f.resolved_at })),
        handovers: store.handovers.filter((h) => h.report_id === r.id),
      };
    },
    async listClaims(status) {
      requireMe(); await wait(150);
      return store.claims.filter((c) => status === 'all' || c.status === 'pending' || c.status === 'info_requested').map((c) => {
        const r = store.reports.find((x) => x.id === c.report_id);
        return { ...c, report: r ? { ref_code: r.ref_code, title: r.title, kind: r.kind, status: r.status, hidden_detail: r.private.hidden_detail, private_details: r.private.private_details } : undefined };
      });
    },
    async listFlagged() {
      requireMe();
      const ids = new Set([...store.flags.filter((f) => !f.resolved_at).map((f) => f.report_id), ...store.reports.filter((r) => r.status === 'hidden').map((r) => r.id)]);
      return store.reports.filter((r) => ids.has(r.id)).map(toAdminRow);
    },
    async listExpiring() {
      requireMe();
      return store.reports.filter((r) => ACTIVE_STATUSES.includes(r.status) && r.expires_at && r.expires_at < iso(addDays(new Date(), 7))).map(toAdminRow);
    },
    async listHandovers() { requireMe(); return store.handovers; },
    async action(a) {
      const m = requireMe(); await wait(250);
      const now = iso(new Date());
      switch (a.action) {
        case 'approve_report': { const r = find(a.reportId); r.status = 'approved'; r.approved_at ??= now; r.expires_at = iso(addDays(new Date(), Number(setting('expiry_days') ?? 60))); r.rejection_reason = null; break; }
        case 'reject_report': { const r = find(a.reportId); r.status = 'rejected'; r.rejection_reason = a.reason; break; }
        case 'hide_report': { const r = find(a.reportId); if (r.status !== 'hidden') { r.status_before_hidden = r.status; r.status = 'hidden'; } break; }
        case 'restore_report': { const r = find(a.reportId); r.status = r.status_before_hidden ?? (r.approved_at ? 'approved' : 'pending'); r.status_before_hidden = null; store.flags.filter((f) => f.report_id === r.id).forEach((f) => { f.resolved_at = now; }); break; }
        case 'close_report': { find(a.reportId).status = 'closed'; break; }
        case 'delete_report': { if (m.role !== 'admin') throw new ApiError('Only the main administrator can remove posts', 403); store.reports = store.reports.filter((r) => r.id !== a.reportId); break; }
        case 'edit_report': { Object.assign(find(a.reportId), Object.fromEntries(Object.entries(a.fields).filter(([, v]) => v !== undefined))); break; }
        case 'mark_under_review': { const r = find(a.reportId); if (r.status === 'claimed') r.status = 'under_review'; break; }
        case 'decide_claim': {
          const c = store.claims.find((x) => x.id === a.claimId);
          if (!c) throw new ApiError('Claim not found', 404);
          const r = find(c.report_id);
          if (a.decision === 'request_info') { c.status = 'info_requested'; c.info_request = a.message ?? ''; if (r.status === 'claimed') r.status = 'under_review'; }
          else if (a.decision === 'reject') {
            c.status = 'rejected'; c.decided_at = now;
            if (!store.claims.some((x) => x.report_id === r.id && (x.status === 'pending' || x.status === 'info_requested')) && ['claimed', 'under_review'].includes(r.status)) r.status = 'approved';
          } else { c.status = 'approved'; c.decided_at = now; r.status = 'handover_arranged'; }
          c.admin_note = a.note ?? c.admin_note;
          break;
        }
        case 'record_handover': {
          if (m.role !== 'admin' && !m.can_record_handover) throw new ApiError('You are not allowed to record handovers', 403);
          const r = find(a.reportId);
          store.handovers.unshift({ id: uid(), report_id: r.id, claim_id: a.claimId ?? null, handed_to_name: a.handed_to_name, id_type: a.id_type, place: a.place, handed_over_at: a.handed_over_at, notes: a.notes ?? null, recorded_by_name: m.full_name, report_ref: r.ref_code, report_title: r.title });
          r.status = 'returned'; r.returned_at = a.handed_over_at; break;
        }
        case 'resolve_flags': { store.flags.filter((f) => f.report_id === a.reportId).forEach((f) => { f.resolved_at = now; }); break; }
      }
      audit(a.action, 'lf_reports', 'reportId' in a ? a.reportId : a.claimId);
      save();
    },
    async listCategories() { requireMe(); return store.categories; },
    async listLocations() { requireMe(); return store.locations; },
    async saveCategory(c) {
      requireMe(true);
      if (store.categories.some((x) => x.id !== c.id && (x.name === c.name || x.slug === c.slug))) throw new ApiError('That name or short name is already used');
      if (c.id) Object.assign(store.categories.find((x) => x.id === c.id)!, c);
      else store.categories.push({ id: Math.max(...store.categories.map((x) => x.id)) + 1, is_sensitive: false, sort_order: 50, is_active: true, ...c });
      audit(c.id ? 'update' : 'insert', 'categories', String(c.id ?? '')); save();
    },
    async saveLocation(l) {
      requireMe(true);
      if (store.locations.some((x) => x.id !== l.id && x.name === l.name)) throw new ApiError('That location already exists');
      if (l.id) Object.assign(store.locations.find((x) => x.id === l.id)!, l);
      else store.locations.push({ id: Math.max(...store.locations.map((x) => x.id)) + 1, zone: null, sort_order: 50, is_active: true, ...l });
      audit(l.id ? 'update' : 'insert', 'locations', String(l.id ?? '')); save();
    },
    async listSettings() { requireMe(); return store.settings; },
    async saveSetting(key, value) { requireMe(true); const s = store.settings.find((x) => x.key === key); if (s) s.value = value; audit('update', 'site_settings', key); save(); },
    async listStaff() { requireMe(true); return store.staff; },
    async inviteStaff(v) {
      requireMe(true);
      if (store.staff.some((s) => s.email === v.email)) throw new ApiError('This person already has access');
      store.staff.push({ user_id: uid(), ...v, notify_new_reports: true, is_active: true, created_at: iso(new Date()) });
      audit('invite_staff', 'admins', v.email); save();
    },
    async updateStaff(v) {
      const m = requireMe(true);
      if (v.user_id === m.user_id && (v.role === 'moderator' || v.is_active === false)) throw new ApiError('You cannot remove your own administrator access');
      Object.assign(store.staff.find((s) => s.user_id === v.user_id)!, Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined)));
      audit('update_staff', 'admins', v.user_id); save();
    },
    async listAudit(page) { requireMe(true); return store.audit.slice(page * 50, page * 50 + 50); },
    async listEmails() { requireMe(); return []; },
  },
};
