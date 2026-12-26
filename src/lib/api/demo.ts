// Demo mode: the whole platform running in the browser with sample data.
// Used when no Supabase project is configured, so you can preview every screen.
// Data is saved in this browser only. Staff sign-in: any email, password "demo".
import { illustrationFor } from '@/lib/illustration';
import {
  ACTIVE_STATUSES, CLAIMABLE_STATUSES, EDITABLE_STATUSES, FINAL_STATUSES, MATCH_ALERT_SCORE, MATCH_SHOW_SCORE, addDays,
  canRenew, matchScore, matchWords, statusAfterClaim, statusAfterEdit, statusAfterRenew, type LfStatus, type MatchFields,
} from '@shared/logic.ts';
import {
  claimInputSchema, fieldErrors, reportInputSchema, tagCreateSchema, tagManageSchema, tagScanSchema,
} from '@shared/schemas.ts';
import { issueAdminSchema, issueSubmitSchema } from '@shared/schemas.ts';
import {
  ApiError, type AdminClaim, type AdminReportDetail, type AdminReportRow, type Api, type AuditEntry, type Category,
  type DashboardStats, type EmailLogEntry, type Handover, type Location, type ManageView, type MatchItem, type MatchQuery,
  type PublicReport, type SettingRow, type StaffMember, type TagView, type AdminIssue, type IssueUpdate, type MatchPair,
  type PublicIssue, type UploadProgress, type BlockRow, type DeviceHistory,
} from './types';

interface DemoReport {
  id: string; ref_code: string; kind: 'lost' | 'found'; status: LfStatus; title: string; category_id: number;
  description: string; colour: string | null; brand: string | null; location_id: number | null; location_detail: string | null;
  occurred_on: string; occurred_time: string; approved_at: string | null; expires_at: string | null; returned_at: string | null;
  created_at: string; rejection_reason: string | null; status_before_hidden: LfStatus | null; token: string;
  private: ManageView['private']; photos: string[]; notify_matches?: boolean;
}
interface DemoIssue extends AdminIssue { updates: IssueUpdate[]; media: { url: string; kind: string }[] }
interface DemoTag {
  id: string; code: string; label: string; note: string | null; owner_name: string; owner_email: string; token: string;
  is_active: boolean; scan_count: number; last_scanned_at: string | null; created_at: string; scans: TagView['scans'];
  category_id?: number | null; recovered_count?: number; recovered_at?: string | null;
}
interface DemoFlag { id: string; report_id: string; reason: string; details: string | null; device: string; created_at: string; resolved_at: string | null }
interface Store {
  categories: Category[]; locations: Location[]; settings: SettingRow[]; reports: DemoReport[];
  claims: AdminClaim[]; flags: DemoFlag[]; handovers: Handover[]; audit: AuditEntry[]; staff: StaffMember[];
  signedIn: string | null; seq: number; tags: DemoTag[]; emails: EmailLogEntry[]; issues: DemoIssue[];
  blocks?: DemoBlock[];
  /** Which phone sent each claim, post or issue, keyed "claim:id". The live site stores a hash instead. */
  devices?: Record<string, string>;
}
interface DemoBlock extends BlockRow { device: string | null; email: string | null }

const KEY = 'lfhub-demo-v4';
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
    { key: 'max_tags_per_day', value: 3, is_public: false, description: 'QR tags one phone can create per day' },
    { key: 'match_alert_min_score', value: 60, is_public: false, description: 'Match points needed before a lost-item owner is emailed. Same category is 40, same place 20; 60 is a good level' },
    { key: 'issues_enabled', value: false, is_public: true, description: 'Show Campus Issues (maintenance reporting). Turn on only after formal approval' },
    { key: 'max_issues_per_day', value: 5, is_public: false, description: 'Campus issues one phone can report per day' },
    { key: 'emergency_contact', value: '', is_public: true, description: 'Campus security or emergency number, shown on the issue form (for example: Campus security 0800 000 0000)' },
    { key: 'issue_reminder_hours', value: 48, is_public: false, description: 'Hours a campus issue can wait without a first response before the maintenance team gets a daily reminder (critical issues: a quarter of this)' },
    { key: 'site_paused', value: false, is_public: true, description: 'Show a temporary maintenance page to the public (the team dashboard still works)' },
    { key: 'site_paused_message', value: 'We are making some improvements. Please check back soon.', is_public: true, description: 'Message on the temporary maintenance page' },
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
    mk(3615, 'found', 'approved', 'Silver watch, black face', 12, 11, 'Found a silver wristwatch with a black face beside the football pitch.', 'Silver', 3, { private: { contact_name: 'Sample finder', contact_email: 'finder3@example.com', contact_phone: null, preferred_contact: 'email', private_details: null, hidden_detail: 'Scratch across the glass at 3 o\'clock' } }),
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
  }, {
    user_id: 'demo-moderator', full_name: 'Demo Moderator', email: 'moderator@example.com', role: 'moderator',
    can_record_handover: true, notify_new_reports: true, is_active: true, created_at: iso(daysAgo(20)),
  }, {
    user_id: 'demo-maintenance', full_name: 'Demo Maintenance Manager', email: 'maintenance@example.com', role: 'maintenance',
    can_record_handover: false, notify_new_reports: false, is_active: true, created_at: iso(daysAgo(20)),
  }, {
    user_id: 'demo-analyst', full_name: 'Demo Analyst', email: 'analyst@example.com', role: 'analyst',
    can_record_handover: false, notify_new_reports: false, is_active: true, created_at: iso(daysAgo(10)),
  }];
  const issue = (n: number, title: string, category: PublicIssue['category'], location_id: number, description: string,
    urgency: PublicIssue['urgency'], status: PublicIssue['status'], ago: number, extra: Partial<DemoIssue> = {}): DemoIssue => {
    const created = iso(daysAgo(ago));
    const updates: IssueUpdate[] = [{ id: n * 10, status: 'submitted', note: 'Report received.', created_at: created }];
    if (status !== 'submitted') updates.push({ id: n * 10 + 1, status: 'under_review', note: 'The maintenance team is looking at this.', created_at: iso(daysAgo(ago - 0.3)), actor_name: 'Demo Maintenance Manager' });
    if (['in_progress', 'resolved'].includes(status)) updates.push({ id: n * 10 + 2, status: 'in_progress', note: 'An electrician has been booked.', created_at: iso(daysAgo(ago - 1)), actor_name: 'Demo Maintenance Manager' });
    if (status === 'resolved') updates.push({ id: n * 10 + 3, status: 'resolved', note: 'Fixed and tested at night.', created_at: iso(daysAgo(ago - 2)), actor_name: 'Demo Maintenance Manager' });
    return {
      id: uid(), ref_code: `IS-${n}`, title, category, location_id, location: locations.find((l) => l.id === location_id)?.name ?? null,
      location_detail: null, description, urgency, status, created_at: created, updated_at: updates[updates.length - 1].created_at,
      resolved_at: status === 'resolved' ? updates[updates.length - 1].created_at : null, duplicate_of_ref: null, hidden: false,
      assigned_to: status === 'submitted' ? null : 'demo-maintenance', assigned_name: status === 'submitted' ? null : 'Demo Maintenance Manager',
      first_response_at: status === 'submitted' ? null : updates[1].created_at, closed_at: null,
      private: { anonymous: true, contact_name: null, contact_email: null, contact_phone: null }, updates, media: [], ...extra,
    };
  };
  const issues: DemoIssue[] = [
    issue(2041, 'Security light off behind the library', 'lighting', 1, 'The security light on the path behind the library has been off for three nights. The path is very dark.', 'high', 'in_progress', 4),
    issue(2057, 'Leaking tap in hostel washroom', 'plumbing', 6, 'The second tap in the ground-floor washroom keeps running. Water is being wasted all day.', 'normal', 'resolved', 9),
    issue(2063, 'Blocked drain near the cafeteria', 'drainage', 3, 'The drain by the cafeteria entrance is blocked and floods the walkway when it rains.', 'high', 'submitted', 3),
  ];
  const tags: DemoTag[] = [{
    id: uid(), code: 'TG-K7M3QX', label: 'Casio calculator', note: 'Please drop it at the library front desk. Thank you!',
    owner_name: 'Sample owner', owner_email: 'owner@example.com', token: 'demo-tag-token-'.padEnd(43, 'x'),
    is_active: true, scan_count: 0, last_scanned_at: null, created_at: iso(daysAgo(5)), scans: [],
  }];
  return { categories, locations, settings, reports, claims, flags: [], handovers: [], audit: [], staff, signedIn: null, seq: 100, tags, emails: [], issues };
}

function load(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Store;
      // Settings added after this browser first opened the demo.
      for (const row of seed().settings) if (!saved.settings.some((x) => x.key === row.key)) saved.settings.push(row);
      return saved;
    }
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
// In demo mode emails are not sent; they are listed in the dashboard's email log instead.
function demoEmail(recipient: string, template: string, subject: string) {
  store.emails ??= [];
  store.emails.unshift({ id: store.emails.length + 1, recipient, template, subject, status: 'skipped', error: 'Demo mode: not sent', created_at: iso(new Date()) });
}
function matchFields(r: { category_id?: number | null; location_id?: number | null; colour?: string | null; brand?: string | null; occurred_on?: string | null; title?: string; description?: string }, text?: string): MatchFields {
  return {
    category_id: r.category_id ?? null, location_id: r.location_id ?? null, colour: r.colour ?? null, brand: r.brand ?? null,
    occurred_on: r.occurred_on ?? null, words: matchWords([text ?? `${r.title ?? ''} ${r.description ?? ''}`, r.colour, r.brand].filter(Boolean).join(' ')),
  };
}
function demoMatches(q: MatchQuery, min = q.same_kind ? 85 : MATCH_SHOW_SCORE, limit = 6): MatchItem[] {
  const qf = matchFields(q, q.text);
  return store.reports
    .filter((r) => isPublic(r) && (q.same_kind ? r.kind === q.kind : r.kind !== q.kind) && ['approved', 'claimed', 'under_review'].includes(r.status) && r.ref_code !== q.exclude_ref)
    .map((r) => ({ r, score: matchScore(q.kind, qf, matchFields(r)) }))
    .filter((x) => x.score >= min)
    .sort((a, b) => b.score - a.score || b.r.occurred_on.localeCompare(a.r.occurred_on))
    .slice(0, limit)
    .map(({ r, score }) => ({ ...toPublic(r), score }));
}
function findTag(code: string): DemoTag | undefined {
  store.tags ??= [];
  return store.tags.find((t) => t.code === code.toUpperCase());
}
function tagView(t: DemoTag): TagView {
  const { id: _id, token: _t, owner_email: _e, ...rest } = t;
  return { ...rest, category_id: t.category_id ?? null, recovered_count: t.recovered_count ?? 0, recovered_at: t.recovered_at ?? null };
}
const ISSUE_DONE = ['resolved', 'closed', 'duplicate'];
function issueIsPublic(i: DemoIssue) { return setting('issues_enabled') === true && !i.hidden && i.status !== 'submitted'; }
function publicIssue(i: DemoIssue): PublicIssue {
  const { id: _i, hidden: _h, assigned_to: _a, assigned_name: _n, first_response_at: _f, closed_at: _c, private: _p, updates: _u, media: _m, ...rest } = i;
  return rest;
}
/** Pretends to upload, so progress bars can be seen in demo mode. */
async function fakeUpload(files: Blob[], onProgress?: UploadProgress) {
  const total = files.reduce((n, f) => n + f.size, 0);
  if (!total || !onProgress) return;
  for (let step = 1; step <= 5; step++) { onProgress(Math.round((total * step) / 5), total); await wait(120); }
}
function demoPairs(min: number, limit: number): MatchPair[] {
  const open = store.reports.filter((r) => isPublic(r) && ['approved', 'claimed', 'under_review'].includes(r.status));
  const pairs: MatchPair[] = [];
  for (const lo of open.filter((r) => r.kind === 'lost')) {
    for (const fo of open.filter((r) => r.kind === 'found' && r.category_id === lo.category_id)) {
      const score = matchScore('lost', matchFields(lo), matchFields(fo));
      if (score >= min) pairs.push({ lost_ref: lo.ref_code, lost_title: lo.title, found_ref: fo.ref_code, found_title: fo.title, category_slug: cat(fo.category_id)?.slug ?? 'other', location: loc(fo.location_id)?.name ?? fo.location_detail, found_photo: cat(fo.category_id)?.is_sensitive ? null : fo.photos[0] ?? null, score });
    }
  }
  return pairs.sort((a, b) => b.score - a.score).slice(0, limit);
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
const BLOCKED = 'We can’t accept this from you at the moment. If you think this is a mistake, speak to the hub team in person.';
function remember(type: BlockRow['source_type'], id: string, device: string) { (store.devices ??= {})[`${type}:${id}`] = device; }
function emailOf(type: BlockRow['source_type'], id: string): string | null {
  if (type === 'claim') return store.claims.find((c) => c.id === id)?.claimant_email ?? null;
  if (type === 'report') return store.reports.find((r) => r.id === id)?.private.contact_email ?? null;
  return store.issues.find((i) => i.id === id)?.private?.contact_email ?? null;
}
/** The phone behind a claim, post or issue. Sample data has no phone, so its email stands in. */
function deviceOf(type: BlockRow['source_type'], id: string): string | null {
  const d = store.devices?.[`${type}:${id}`];
  if (d) return d;
  const e = emailOf(type, id);
  return e ? `sample:${e.toLowerCase()}` : null;
}
function activeBlock(b: DemoBlock) { return !b.lifted_at && (!b.expires_at || b.expires_at > iso(new Date())); }
function assertNotBlocked(device: string | null, email?: string | null) {
  const e = email?.trim().toLowerCase() || null;
  if ((store.blocks ?? []).some((b) => activeBlock(b) && ((device && b.device === device) || (e && b.email === e)))) throw new ApiError(BLOCKED, 403);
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
    else if (f.status === 'claimed') items = items.filter((r) => ['claimed', 'under_review', 'handover_arranged'].includes(r.status));
    else if (f.status !== 'all') items = items.filter((r) => ACTIVE_STATUSES.includes(r.status));
    if (f.matched) { const refs = new Set(demoPairs(80, 50).flatMap((p) => [p.lost_ref, p.found_ref])); items = items.filter((r) => refs.has(r.ref_code)); }
    if (f.kind) items = items.filter((r) => r.kind === f.kind);
    if (f.category_id) items = items.filter((r) => r.category_id === f.category_id);
    if (f.location_id) items = items.filter((r) => r.location_id === f.location_id);
    if (f.from) items = items.filter((r) => r.occurred_on >= f.from!);
    if (q) items = items.filter((r) => `${r.ref_code} ${r.title} ${r.description} ${r.colour ?? ''} ${r.brand ?? ''}`.toLowerCase().includes(q));
    const key = (r: DemoReport) => (f.sort === 'updated' ? r.returned_at ?? r.approved_at ?? '' : r.approved_at ?? '');
    items.sort((a, b) => (f.sort === 'oldest' ? key(a).localeCompare(key(b)) : key(b).localeCompare(key(a))));
    const size = f.pageSize ?? 12, page = f.page ?? 0;
    return { items: items.slice(page * size, page * size + size).map(toPublic), total: items.length };
  },
  async getReport(ref) {
    await wait(150);
    const r = store.reports.find((x) => x.ref_code === ref.toUpperCase());
    return r && isPublic(r) ? toPublic(r) : null;
  },
  async getStats() {
    const pub = store.reports.filter(isPublic);
    return {
      active: pub.filter((r) => ACTIVE_STATUSES.includes(r.status)).length,
      returned: store.reports.filter((r) => r.status === 'returned').length,
      found_total: store.reports.filter((r) => r.kind === 'found' && r.approved_at).length,
      active_locations: new Set(pub.filter((r) => ACTIVE_STATUSES.includes(r.status) && r.location_id).map((r) => r.location_id)).size,
      tag_recoveries: (store.tags ?? []).reduce((n, t) => n + (t.recovered_count ?? 0), 0),
      resolved: store.reports.filter((r) => r.approved_at && ['returned', 'closed'].includes(r.status)).length,
    };
  },
  async getMatchPairs(limit = 6) {
    await wait(100);
    return demoPairs(80, limit);
  },
  async listIssues(f) {
    await wait();
    let items = (store.issues ?? []).filter(issueIsPublic);
    if (f.status === 'open') items = items.filter((i) => !ISSUE_DONE.includes(i.status));
    if (f.status === 'resolved') items = items.filter((i) => ['resolved', 'closed'].includes(i.status));
    if (f.category) items = items.filter((i) => i.category === f.category);
    if (f.location_id) items = items.filter((i) => i.location_id === f.location_id);
    if (f.urgency) items = items.filter((i) => i.urgency === f.urgency);
    const q = f.q?.trim().toLowerCase();
    if (q) items = items.filter((i) => `${i.ref_code} ${i.title} ${i.description}`.toLowerCase().includes(q));
    return items.sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(publicIssue);
  },
  async getIssue(ref) {
    await wait(120);
    const i = (store.issues ?? []).find((x) => x.ref_code === ref.toUpperCase());
    if (!i || !issueIsPublic(i)) return null;
    return { issue: publicIssue(i), updates: i.updates.filter((u) => !u.is_internal).map(({ status, note, created_at }) => ({ status, note, created_at })) };
  },
  async submitIssue(v, files, proof, onProgress) {
    await wait(400);
    if (setting('issues_enabled') !== true) throw new ApiError('Campus issue reporting is not switched on yet.', 403);
    const parsed = issueSubmitSchema.safeParse({ action: 'submit', ...v, location_id: v.location_id || null, category: v.category || undefined, media: files.map((f) => ({ type: f.type, size: f.size })), ...proof });
    if (!parsed.success) throw new ApiError('Please check the highlighted fields', 422, fieldErrors(parsed.error));
    const d = parsed.data;
    assertNotBlocked(proof.deviceId, d.contact_email);
    await fakeUpload(files, onProgress);
    let n = 0;
    do { n = 2000 + Math.floor(Math.random() * 7999); } while (store.issues.some((i) => i.ref_code === `IS-${n}`));
    const now = iso(new Date());
    const media = await Promise.all(files.filter((f) => f.type.startsWith('image/')).map(async (f) => ({ url: await blobToDataUrl(f), kind: 'photo' })));
    store.issues.unshift({
      id: uid(), ref_code: `IS-${n}`, title: d.title, category: d.category, location_id: d.location_id ?? null, location: loc(d.location_id ?? null)?.name ?? null,
      location_detail: d.location_detail ?? null, description: d.description, urgency: d.urgency, status: 'submitted', created_at: now, updated_at: now,
      resolved_at: null, duplicate_of_ref: null, hidden: false, assigned_to: null, assigned_name: null, first_response_at: null, closed_at: null,
      private: { anonymous: d.anonymous, contact_name: d.anonymous ? null : d.contact_name ?? null, contact_email: d.anonymous ? null : d.contact_email ?? null, contact_phone: d.anonymous ? null : d.contact_phone ?? null },
      updates: [{ id: Date.now(), status: 'submitted', note: 'Report received.', created_at: now }],
      media: [...media, ...files.filter((f) => f.type.startsWith('video/')).map(() => ({ url: '', kind: 'video' }))],
    });
    for (const t of store.staff.filter((x) => x.is_active && ['admin', 'maintenance'].includes(x.role))) demoEmail(t.email, 'issue_new', `${d.urgency === 'critical' ? 'CRITICAL: ' : d.urgency === 'high' ? 'Urgent: ' : ''}New campus issue IS-${n}: ${d.title}`);
    if (!d.anonymous && d.contact_email) demoEmail(d.contact_email, 'issue_received', `We received your report IS-${n}`);
    remember('issue', store.issues[0].id, proof.deviceId);
    save();
    return { refCode: `IS-${n}`, uploadErrors: 0 };
  },
  async submitReport(v, photos, proof, onProgress) {
    await wait(300);
    await fakeUpload(photos, onProgress);
    const parsed = reportInputSchema.safeParse({ ...v, photos: photos.map((p) => ({ type: p.type, size: p.size })), ...proof });
    if (!parsed.success) throw new ApiError('Please check the highlighted fields', 422, fieldErrors(parsed.error));
    const d = parsed.data;
    assertNotBlocked(proof.deviceId, d.contact_email);
    const ref = nextRef('LF');
    const token = Array.from(crypto.getRandomValues(new Uint8Array(43)), (b) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[b % 64]).join('');
    store.reports.unshift({
      id: uid(), ref_code: ref, kind: d.kind, status: 'pending', title: d.title, category_id: d.category_id,
      description: d.description, colour: d.colour ?? null, brand: d.brand ?? null, location_id: d.location_id ?? null,
      location_detail: d.location_detail ?? null, occurred_on: d.occurred_on, occurred_time: d.occurred_time,
      approved_at: null, expires_at: null, returned_at: null, created_at: iso(new Date()), rejection_reason: null,
      status_before_hidden: null, token,
      private: { contact_name: d.contact_name, contact_email: d.contact_email ?? null, contact_phone: d.contact_phone ?? null, preferred_contact: d.preferred_contact, private_details: d.private_details ?? null, hidden_detail: d.kind === 'found' ? d.hidden_detail ?? null : null },
      photos: await Promise.all(photos.map(blobToDataUrl)), notify_matches: d.notify_matches,
    });
    if (d.contact_email) demoEmail(d.contact_email, 'report_received', `We received your ${d.kind} item report (${ref})`);
    remember('report', store.reports[0].id, proof.deviceId);
    save();
    return { refCode: ref, manageUrl: `${location.origin}/manage/${ref}#t=${token}`, photoErrors: 0 };
  },
  async submitClaim(v, proof) {
    await wait(500);
    const parsed = claimInputSchema.safeParse({ ...v, ...proof });
    if (!parsed.success) throw new ApiError('Please check the highlighted fields', 422, fieldErrors(parsed.error));
    assertNotBlocked(proof.deviceId, parsed.data.claimant_email);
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
    remember('claim', store.claims[0].id, proof.deviceId);
    save();
    return { refCode: ref };
  },
  async flagReport(ref, reason, details, proof) {
    await wait(300);
    const r = store.reports.find((x) => x.ref_code === ref);
    if (!r) throw new ApiError('We could not find that item', 404);
    assertNotBlocked(proof.deviceId);
    if (!store.flags.some((f) => f.report_id === r.id && f.device === proof.deviceId)) {
      store.flags.push({ id: uid(), report_id: r.id, reason, details: details || null, device: proof.deviceId, created_at: iso(new Date()), resolved_at: null });
    }
    const open = store.flags.filter((f) => f.report_id === r.id && !f.resolved_at).length;
    if (open >= Number(setting('flag_threshold') ?? 3) && isPublic(r) && r.status !== 'returned') {
      r.status_before_hidden = r.status; r.status = 'hidden';
    }
    save();
  },
  async findMatches(q) { await wait(120); return demoMatches(q); },
  async getMatches(ref) {
    await wait(120);
    const r = store.reports.find((x) => x.ref_code === ref.toUpperCase());
    if (!r || !isPublic(r)) return [];
    return demoMatches({ kind: r.kind, category_id: r.category_id, location_id: r.location_id, colour: r.colour ?? undefined, brand: r.brand ?? undefined, occurred_on: r.occurred_on, text: `${r.title} ${r.description}`, exclude_ref: r.ref_code }, MATCH_SHOW_SCORE, 4);
  },
  async getTag(code) {
    await wait(100);
    const t = findTag(code);
    return t ? { code: t.code, is_active: t.is_active, label: t.is_active ? t.label : null, note: t.is_active ? t.note : null } : null;
  },
  async createTag(v, proof) {
    await wait(500);
    const parsed = tagCreateSchema.safeParse({ action: 'create', ...v, category_id: v.category_id || null, ...proof });
    if (!parsed.success) throw new ApiError('Please check the highlighted fields', 422, fieldErrors(parsed.error));
    assertNotBlocked(proof.deviceId, parsed.data.owner_email);
    const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
    let code = '';
    do { code = 'TG-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => alphabet[b % alphabet.length]).join(''); } while (findTag(code));
    const token = Array.from(crypto.getRandomValues(new Uint8Array(43)), (b) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[b % 64]).join('');
    const d = parsed.data;
    store.tags.unshift({ id: uid(), code, label: d.label, note: d.note ?? null, category_id: d.category_id ?? null, recovered_count: 0, recovered_at: null, owner_name: d.owner_name, owner_email: d.owner_email, token, is_active: true, scan_count: 0, last_scanned_at: null, created_at: iso(new Date()), scans: [] });
    demoEmail(d.owner_email, 'tag_created', `Your QR tag for ${d.label} (${code})`);
    save();
    return { code, manageUrl: `${location.origin}/tag/${code}#t=${token}` };
  },
  async scanTag(v, proof) {
    await wait(500);
    const parsed = tagScanSchema.safeParse({ action: 'scan', ...v, location_id: v.location_id || null, ...proof });
    if (!parsed.success) throw new ApiError('Please check the highlighted fields', 422, fieldErrors(parsed.error));
    assertNotBlocked(proof.deviceId);
    const t = findTag(parsed.data.code);
    if (!t || !t.is_active) throw new ApiError('This tag is switched off or does not exist. You can still post the item as found.', 404);
    const d = parsed.data;
    t.scans.unshift({
      created_at: iso(new Date()), place: [loc(d.location_id ?? null)?.name, d.location_detail].filter(Boolean).join(', ') || null,
      message: d.message, finder_name: d.finder_name ?? null, finder_contact: d.finder_contact ?? null,
    });
    t.scan_count += 1; t.last_scanned_at = iso(new Date());
    demoEmail(t.owner_email, 'tag_scanned', `Someone found your ${t.label}`);
    save();
  },
  async manageTag(code, token, action) {
    await wait(200);
    const parsed = tagManageSchema.safeParse({ action, code, token });
    const t = findTag(code);
    if (!parsed.success || !t || t.token !== token) throw new ApiError('This private link is not valid. Check that you copied all of it.', 404);
    if (action === 'delete') { store.tags = store.tags.filter((x) => x.id !== t.id); save(); return { deleted: true as const }; }
    if (action === 'recovered') { t.recovered_count = (t.recovered_count ?? 0) + 1; t.recovered_at = iso(new Date()); save(); }
    return tagView(t);
  },
  async updateTag(code, token, v) {
    await wait(300);
    const parsed = tagManageSchema.safeParse({ action: 'update', code, token, ...v });
    const t = findTag(code);
    if (!t || t.token !== token) throw new ApiError('This private link is not valid. Check that you copied all of it.', 404);
    if (!parsed.success) throw new ApiError('Please check the highlighted fields', 422, fieldErrors(parsed.error));
    if (parsed.data.action === 'update') { t.label = parsed.data.label; t.note = parsed.data.note ?? null; t.is_active = parsed.data.is_active; t.category_id = parsed.data.category_id ?? null; }
    save();
    return tagView(t);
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
        approval_rate: (() => { const decided = store.reports.filter((r) => r.status !== 'pending'); return decided.length ? Math.round(100 * decided.filter((r) => r.approved_at).length / decided.length) : null; })(),
        handovers_total: store.handovers.length,
        tags_total: (store.tags ?? []).length,
        tag_scans_week: (store.tags ?? []).reduce((n, t) => n + t.scans.filter((x) => x.created_at > iso(daysAgo(7))).length, 0),
        tag_recoveries: (store.tags ?? []).reduce((n, t) => n + (t.recovered_count ?? 0), 0),
        strong_matches: demoPairs(80, 50).length,
        issues: (() => {
          const all = store.issues ?? [];
          const open = all.filter((i) => !ISSUE_DONE.includes(i.status));
          const responded = all.filter((i) => i.first_response_at);
          const resolved = all.filter((i) => i.resolved_at);
          const count = (xs: string[]) => [...xs.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>())].map(([name, c]) => ({ name, count: c })).sort((a, b) => b.count - a.count);
          return {
            enabled: setting('issues_enabled') === true, open: open.length, critical_open: open.filter((i) => i.urgency === 'critical').length,
            new: all.filter((i) => i.status === 'submitted').length, resolved: all.filter((i) => ['resolved', 'closed'].includes(i.status)).length,
            avg_hours_to_first_response: responded.length ? Math.round(responded.reduce((n, i) => n + (Date.parse(i.first_response_at!) - Date.parse(i.created_at)) / 3600000, 0) / responded.length * 10) / 10 : null,
            avg_days_to_resolve: resolved.length ? Math.round(resolved.reduce((n, i) => n + (Date.parse(i.resolved_at!) - Date.parse(i.created_at)) / 86400000, 0) / resolved.length * 10) / 10 : null,
            by_category: count(all.map((i) => i.category)), by_location: count(open.map((i) => i.location ?? 'Elsewhere')).slice(0, 8),
          };
        })(),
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
      if (a.action === 'block' || a.action === 'unblock') {
        if (!['admin', 'moderator'].includes(m.role)) throw new ApiError('Your role does not include this', 403);
        store.blocks ??= [];
        if (a.action === 'unblock') {
          const b = store.blocks.find((x) => x.id === a.blockId);
          if (!b) throw new ApiError('Block not found', 404);
          b.lifted_at ??= now;
          audit('unblock', 'blocks', b.id, { ref: b.source_ref });
        } else {
          const ref = a.source_type === 'claim' ? store.claims.find((c) => c.id === a.source_id)?.ref_code
            : a.source_type === 'report' ? store.reports.find((r) => r.id === a.source_id)?.ref_code
            : store.issues.find((i) => i.id === a.source_id)?.ref_code;
          if (!ref) throw new ApiError('We could not find that', 404);
          const device = store.devices?.[`${a.source_type}:${a.source_id}`] ?? deviceOf(a.source_type, a.source_id);
          const email = a.include_email ? emailOf(a.source_type, a.source_id)?.toLowerCase() ?? null : null;
          if (!device && !email) throw new ApiError('There is no phone or email to block for this one. Its personal details may already have been removed.', 409);
          const id = uid();
          store.blocks.unshift({ id, device, email, reason: a.reason, source_type: a.source_type, source_ref: ref, created_by_name: m.full_name, created_at: now, expires_at: a.days ? iso(addDays(new Date(), a.days)) : null, lifted_at: null });
          audit('block', 'blocks', id, { source: a.source_type, ref, days: a.days });
        }
        save();
        return;
      }
      switch (a.action) {
        case 'approve_report': {
          const r = find(a.reportId); r.status = 'approved'; r.approved_at ??= now; r.expires_at = iso(addDays(new Date(), Number(setting('expiry_days') ?? 60))); r.rejection_reason = null;
          if (r.private.contact_email) demoEmail(r.private.contact_email, 'report_approved', `Your post is live: ${r.title} (${r.ref_code})`);
          if (r.kind === 'found') {
            // Match alerts: owners of similar lost posts would be emailed.
            for (const lost of store.reports.filter((x) => x.kind === 'lost' && x.status === 'approved' && x.notify_matches !== false && x.private.contact_email)) {
              if (matchScore('found', matchFields(r), matchFields(lost)) >= MATCH_ALERT_SCORE) demoEmail(lost.private.contact_email!, 'match_alert', `A found item may be yours: ${r.title}`);
            }
          }
          break;
        }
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
      if (v.user_id === m.user_id && ((v.role && v.role !== 'admin') || v.is_active === false)) throw new ApiError('You cannot remove your own administrator access');
      Object.assign(store.staff.find((s) => s.user_id === v.user_id)!, Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined)));
      audit('update_staff', 'admins', v.user_id); save();
    },
    async listAudit(page) { requireMe(true); return store.audit.slice(page * 50, page * 50 + 50); },
    async listEmails() { requireMe(); return store.emails ?? []; },
    async listTagScans() {
      requireMe();
      return (store.tags ?? []).flatMap((t) => t.scans.map((s) => ({ code: t.code, label: t.label, created_at: s.created_at, place: s.place, message: s.message })))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async listIssues(f) {
      const m = requireMe();
      if (!['admin', 'maintenance', 'moderator'].includes(m.role)) throw new ApiError('Your role does not include campus issues', 403);
      let items = (store.issues ?? []).slice();
      if (f.status === 'open') items = items.filter((i) => !ISSUE_DONE.includes(i.status));
      if (f.status === 'resolved') items = items.filter((i) => ['resolved', 'closed'].includes(i.status));
      if (f.category) items = items.filter((i) => i.category === f.category);
      if (f.location_id) items = items.filter((i) => i.location_id === f.location_id);
      if (f.urgency) items = items.filter((i) => i.urgency === f.urgency);
      if (f.hidden !== undefined) items = items.filter((i) => i.hidden === f.hidden);
      const q = f.q?.trim().toLowerCase();
      if (q) items = items.filter((i) => `${i.ref_code} ${i.title} ${i.description}`.toLowerCase().includes(q));
      return items.sort((a, b) => b.created_at.localeCompare(a.created_at)).map(({ updates: _u, media: _m, ...i }) => ({ ...i, private: m.role === 'moderator' ? null : i.private }));
    },
    async getIssue(id) {
      const m = requireMe();
      if (!['admin', 'maintenance', 'moderator'].includes(m.role)) throw new ApiError('Your role does not include campus issues', 403);
      const i = (store.issues ?? []).find((x) => x.id === id);
      if (!i) throw new ApiError('Issue not found', 404);
      return { ...i, private: m.role === 'moderator' ? null : i.private };
    },
    async issueAction(a) {
      const m = requireMe(); await wait(200);
      const parsed = issueAdminSchema.safeParse(a);
      if (!parsed.success) throw new ApiError('Please check the highlighted fields', 422, fieldErrors(parsed.error));
      const x = parsed.data;
      if (!['admin', 'maintenance', 'moderator'].includes(m.role) || (m.role === 'moderator' && !['hide', 'media_url'].includes(x.action))) throw new ApiError('Only the maintenance team can do this', 403);
      const i = (store.issues ?? []).find((y) => y.id === x.issueId);
      if (!i) throw new ApiError('Issue not found', 404);
      const now = iso(new Date());
      const log = (u: Partial<IssueUpdate>) => i.updates.push({ id: Date.now(), status: null, note: null, created_at: now, actor_name: m.full_name, ...u });
      switch (x.action) {
        case 'set_status':
          i.status = x.status;
          if (!i.first_response_at && x.status !== 'submitted') i.first_response_at = now;
          if (x.status === 'resolved') i.resolved_at ??= now;
          if (x.status === 'closed') i.closed_at = now;
          if (!ISSUE_DONE.includes(x.status)) { i.resolved_at = null; i.closed_at = null; }
          log({ status: x.status, note: x.note ?? null });
          if (i.private?.contact_email && !i.private.anonymous && ['in_progress', 'resolved', 'duplicate'].includes(x.status)) demoEmail(i.private.contact_email, 'issue_update', `${i.ref_code} is now: ${x.status}`);
          break;
        case 'assign': {
          const who = x.userId ? store.staff.find((s) => s.user_id === x.userId && s.is_active && ['admin', 'maintenance'].includes(s.role)) : null;
          if (x.userId && !who) throw new ApiError('Assign to an active maintenance manager or admin', 422);
          i.assigned_to = who?.user_id ?? null; i.assigned_name = who?.full_name ?? null;
          if (who && ['submitted', 'under_review'].includes(i.status)) { i.status = 'assigned'; log({ status: 'assigned', note: 'Assigned to the maintenance team.' }); }
          if (who && !i.first_response_at) i.first_response_at = now;
          break;
        }
        case 'note': log({ note: x.note, is_internal: true }); break;
        case 'set_urgency': i.urgency = x.urgency; break;
        case 'mark_duplicate': {
          const original = store.issues.find((y) => y.ref_code === x.duplicateOf);
          if (!original || original.id === i.id) throw new ApiError('That reference was not found', 422, { duplicateOf: 'Check the reference' });
          i.status = 'duplicate'; i.duplicate_of_ref = original.ref_code; i.closed_at = now; i.first_response_at ??= now;
          log({ status: 'duplicate', note: `Already reported as ${original.ref_code}.` });
          break;
        }
        case 'hide': i.hidden = x.hidden; break;
        default: break;
      }
      i.updated_at = now;
      audit(`issue_${x.action}`, 'issues', i.id, { ref: i.ref_code });
      save();
    },
    async addIssueEvidence(id, files) {
      const m = requireMe();
      if (!['admin', 'maintenance'].includes(m.role)) throw new ApiError('Only the maintenance team can do this', 403);
      const i = (store.issues ?? []).find((y) => y.id === id);
      if (!i) throw new ApiError('Issue not found', 404);
      for (const f of files.filter((x) => x.type.startsWith('image/'))) i.media.push({ url: await blobToDataUrl(f), kind: 'evidence' });
      i.updates.push({ id: Date.now(), status: null, note: `${files.length} resolution photo(s) added.`, is_internal: true, created_at: iso(new Date()), actor_name: m.full_name });
      save();
    },
    async listAssignable() { requireMe(); return store.staff.filter((s) => s.is_active && ['admin', 'maintenance'].includes(s.role)); },
    async listTags() {
      requireMe();
      return (store.tags ?? []).map((t) => ({ id: t.id, code: t.code, label: t.label, owner_name: t.owner_name, owner_email: t.owner_email, is_active: t.is_active, scan_count: t.scan_count, last_scanned_at: t.last_scanned_at, created_at: t.created_at }));
    },
    async listBlocks() {
      const m = requireMe();
      if (!['admin', 'moderator'].includes(m.role)) throw new ApiError('Your role does not include this', 403);
      await wait(120);
      return (store.blocks ?? []).map(({ device: _d, email: _e, ...b }) => b);
    },
    async deviceHistory(type, id): Promise<DeviceHistory> {
      const m = requireMe();
      if (!['admin', 'moderator'].includes(m.role)) throw new ApiError('Not allowed', 403);
      const dev = deviceOf(type, id);
      if (!dev) return { known: false };
      const claims = store.claims.filter((c) => deviceOf('claim', c.id) === dev);
      const reports = store.reports.filter((r) => deviceOf('report', r.id) === dev);
      return {
        known: true, claims: claims.length, rejected_claims: claims.filter((c) => c.status === 'rejected').length,
        reports: reports.length, rejected_reports: reports.filter((r) => r.status === 'rejected').length,
        flags_sent: store.flags.filter((f) => f.device === dev).length,
        blocked: (store.blocks ?? []).some((b) => activeBlock(b) && b.device === dev),
      };
    },
    async overdueIssues() {
      const m = requireMe();
      if (!['admin', 'moderator', 'maintenance'].includes(m.role)) throw new ApiError('Not allowed', 403);
      const hours = Number(setting('issue_reminder_hours') ?? 48) || 48;
      const now = Date.now();
      return (store.issues ?? [])
        .filter((i) => !i.hidden && !i.first_response_at && ['submitted', 'under_review'].includes(i.status))
        .map((i) => ({ id: i.id, ref_code: i.ref_code, title: i.title, urgency: i.urgency, created_at: i.created_at, hours_waiting: Math.floor((now - Date.parse(i.created_at)) / 3600000) }))
        .filter((i) => i.hours_waiting >= (i.urgency === 'critical' ? hours / 4 : hours))
        .sort((a, b) => Number(b.urgency === 'critical') - Number(a.urgency === 'critical') || a.created_at.localeCompare(b.created_at));
    },
    async setTagActive(id, active) {
      if (requireMe().role !== 'admin') throw new ApiError('Only the main administrator can switch tags off', 403);
      const t = (store.tags ?? []).find((x) => x.id === id);
      if (t) { t.is_active = active; audit(active ? 'tag_on' : 'tag_off', 'tags', id, { code: t.code }); save(); }
    },
  },
};
