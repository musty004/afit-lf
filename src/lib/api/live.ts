// Live implementation backed by Supabase. Public reads use the public views,
// public writes go through Edge Functions, and staff reads rely on Row Level Security.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ACTIVE_STATUSES } from '@shared/logic.ts';
import { config } from '../config';
import {
  ApiError, type AdminApi, type AdminClaim, type AdminReportDetail, type AdminReportRow, type Api, type AuthApi,
  type AuditEntry, type BotProof, type Category, type DashboardStats, type EmailLogEntry, type Handover, type Location,
  type PublicReport, type SettingRow, type MatchItem, type TagPublic, type AdminTag, type PublicStats, type MatchPair,
  type PublicIssue, type IssueUpdate, type UploadProgress, type AdminIssue, type StaffMember, type TagScanRow,
  type BlockRow, type DeviceHistory, type OverdueIssue,
} from './types';

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  if (!client) client = createClient(config.supabaseUrl, config.supabaseAnonKey);
  return client;
}

function publicPhotoUrl(path: string): string {
  return `${config.supabaseUrl}/storage/v1/object/public/public-photos/${path}`;
}

/** Uploads one file to a signed upload URL, reporting progress (supabase-js cannot). */
function uploadSigned(bucket: string, path: string, token: string, file: Blob, onBytes: (sent: number) => void): Promise<boolean> {
  return new Promise((resolve) => {
    const form = new FormData();
    form.append('cacheControl', '3600');
    form.append('', file);
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', `${config.supabaseUrl}/storage/v1/object/upload/sign/${bucket}/${path}?token=${encodeURIComponent(token)}`);
    xhr.setRequestHeader('apikey', config.supabaseAnonKey);
    if (config.supabaseAnonKey.startsWith('ey')) xhr.setRequestHeader('Authorization', `Bearer ${config.supabaseAnonKey}`);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.upload.onprogress = (e) => onBytes(e.loaded);
    xhr.onload = () => { onBytes(file.size); resolve(xhr.status >= 200 && xhr.status < 300); };
    xhr.onerror = () => resolve(false);
    xhr.send(form);
  });
}

async function uploadAll(bucket: string, uploads: { path: string; token: string }[], files: Blob[], onProgress?: UploadProgress) {
  const total = files.slice(0, uploads.length).reduce((n, f) => n + f.size, 0);
  const sent = uploads.map(() => 0);
  const report = () => onProgress?.(sent.reduce((a, b) => a + b, 0), total);
  report();
  const results = await Promise.all(uploads.map((u, i) => uploadSigned(bucket, u.path, u.token, files[i], (n) => { sent[i] = Math.min(n, files[i].size); report(); })));
  return results.filter((ok) => !ok).length;
}

async function call<T>(name: string, body: unknown, withAuth = false): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', apikey: config.supabaseAnonKey };
  if (withAuth) {
    const { data } = await supabase().auth.getSession();
    if (!data.session) throw new ApiError('Please sign in again', 401);
    headers.Authorization = `Bearer ${data.session.access_token}`;
  } else if (config.supabaseAnonKey.startsWith('ey')) {
    // Legacy anon keys are JWTs and may also be sent as a bearer token. Publishable keys go in apikey only.
    headers.Authorization = `Bearer ${config.supabaseAnonKey}`;
  }
  let res: Response;
  try {
    res = await fetch(`${config.supabaseUrl}/functions/v1/${name}`, { method: 'POST', headers, body: JSON.stringify(body) });
  } catch {
    throw new ApiError('No connection. Check your internet and try again.');
  }
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(out.error ?? 'Something went wrong. Please try again.', res.status, out.fields ?? {});
  return out as T;
}

function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new ApiError(r.error.message);
  return r.data;
}

// deno-lint-ignore no-explicit-any
function mapIssue(r: Record<string, any>): AdminIssue {
  const priv = Array.isArray(r.issue_private) ? r.issue_private[0] : r.issue_private;
  return {
    id: r.id, ref_code: r.ref_code, title: r.title, category: r.category, location_id: r.location_id, location: r.locations?.name ?? null,
    location_detail: r.location_detail, description: r.description, urgency: r.urgency, status: r.status, created_at: r.created_at,
    updated_at: r.updated_at, resolved_at: r.resolved_at, duplicate_of_ref: r.duplicate?.ref_code ?? null, hidden: r.hidden,
    assigned_to: r.assigned_to, assigned_name: r.assignee?.full_name ?? null, first_response_at: r.first_response_at, closed_at: r.closed_at,
    private: priv ?? null,
  };
}

function mapPublic(row: Record<string, unknown>): PublicReport {
  return { ...(row as unknown as PublicReport), photos: ((row.photos as string[]) ?? []).map(publicPhotoUrl) };
}

const REPORT_COLUMNS = 'id, ref_code, kind, status, title, description, colour, brand, location_detail, occurred_on, created_at, approved_at, expires_at, returned_at, rejection_reason, categories(name), locations(name)';

function mapAdminRow(r: any): AdminReportRow {
  return { ...r, category: r.categories?.name ?? null, location: r.locations?.name ?? null };
}

const auth: AuthApi = {
  async signIn(email, password) {
    const { error } = await supabase().auth.signInWithPassword({ email, password });
    if (error) throw new ApiError(error.message === 'Invalid login credentials' ? 'Wrong email or password' : error.message);
  },
  async signOut() { await supabase().auth.signOut(); },
  async sendReset(email) {
    const { error } = await supabase().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/admin/set-password` });
    if (error) throw new ApiError(error.message);
  },
  async setPassword(password) {
    const { error } = await supabase().auth.updateUser({ password });
    if (error) throw new ApiError(error.message);
  },
  async hasSession() { return Boolean((await supabase().auth.getSession()).data.session); },
  onChange(cb) {
    const { data } = supabase().auth.onAuthStateChange(() => cb());
    return () => data.subscription.unsubscribe();
  },
};

const admin: AdminApi = {
  async me() {
    const { data: s } = await supabase().auth.getSession();
    if (!s.session) return null;
    const { data } = await supabase().from('admins').select('*').eq('user_id', s.session.user.id).maybeSingle();
    return data && data.is_active ? data : null;
  },
  async stats() {
    return check(await supabase().rpc('dashboard_stats')) as DashboardStats;
  },
  async listReports({ status = 'all', kind, q, page = 0 }) {
    let query = supabase().from('lf_reports').select(REPORT_COLUMNS, { count: 'exact' }).is('archived_at', null);
    if (status !== 'all') query = query.eq('status', status);
    if (kind) query = query.eq('kind', kind);
    if (q?.trim()) {
      const term = q.trim();
      query = /^LF-\d+$/i.test(term) ? query.eq('ref_code', term.toUpperCase()) : query.textSearch('search', term, { type: 'websearch', config: 'simple' });
    }
    const r = await query.order('created_at', { ascending: status !== 'pending' ? false : true }).range(page * 25, page * 25 + 24);
    if (r.error) throw new ApiError(r.error.message);
    return { items: (r.data ?? []).map(mapAdminRow), total: r.count ?? 0 };
  },
  async getReport(id) {
    const r = check(await supabase().from('lf_reports')
      .select(`id, ref_code, kind, status, title, description, colour, brand, location_detail, occurred_on, created_at,
               approved_at, expires_at, returned_at, rejection_reason, category_id, location_id, occurred_time,
               categories(name, is_sensitive), locations(name), lf_private(*), lf_photos(storage_path, public_path, sort_order),
               lf_claims(*), flags(id, reason, details, created_at, resolved_at),
               lf_handovers(*, admins(full_name))`)
      .eq('id', id).single());
        const row = r as any;
    const photos = await Promise.all(((row.lf_photos ?? []) as { storage_path: string; public_path: string | null; sort_order: number }[])
      .sort((a, b) => a.sort_order - b.sort_order)
      .map(async (p) => {
        const { data } = await supabase().storage.from('report-uploads').createSignedUrl(p.storage_path, 3600);
        return data ? { url: data.signedUrl, public: Boolean(p.public_path) } : null;
      }));
    const detail: AdminReportDetail = {
      ...mapAdminRow(row),
      category_id: row.category_id, location_id: row.location_id, occurred_time: row.occurred_time,
      category_sensitive: Boolean(row.categories?.is_sensitive),
      private: row.lf_private ?? null,
      photos: photos.filter(Boolean) as { url: string; public: boolean }[],
      claims: ((row.lf_claims ?? []) as AdminClaim[]).sort((a, b) => b.created_at.localeCompare(a.created_at)),
      flags: row.flags ?? [],
            handovers: (row.lf_handovers ?? []).map((h: any) => ({ ...h, recorded_by_name: h.admins?.full_name ?? null })),
    };
    return detail;
  },
  async listClaims(status) {
    let q = supabase().from('lf_claims')
      .select('*, lf_reports(ref_code, title, kind, status, lf_private(hidden_detail, private_details))')
      .order('created_at', { ascending: false }).limit(100);
    if (status === 'open') q = q.in('status', ['pending', 'info_requested']);
    const rows = check(await q) ?? [];
        return rows.map((c: any) => ({
      ...c,
      report: c.lf_reports ? {
        ref_code: c.lf_reports.ref_code, title: c.lf_reports.title, kind: c.lf_reports.kind, status: c.lf_reports.status,
        hidden_detail: c.lf_reports.lf_private?.hidden_detail ?? null, private_details: c.lf_reports.lf_private?.private_details ?? null,
      } : undefined,
    }));
  },
  async listFlagged() {
    const flags = check(await supabase().from('flags').select('report_id').is('resolved_at', null)) ?? [];
    const counts = new Map<string, number>();
    for (const f of flags) counts.set(f.report_id, (counts.get(f.report_id) ?? 0) + 1);
    const hidden = check(await supabase().from('lf_reports').select('id').eq('status', 'hidden').is('archived_at', null)) ?? [];
    const ids = [...new Set([...counts.keys(), ...hidden.map((h) => h.id)])];
    if (!ids.length) return [];
    const rows = check(await supabase().from('lf_reports').select(REPORT_COLUMNS).in('id', ids)) ?? [];
    return rows.map((r) => ({ ...mapAdminRow(r), open_flags: counts.get(r.id) ?? 0 }));
  },
  async listExpiring() {
    const soon = new Date(Date.now() + 7 * 86400000).toISOString();
    const rows = check(await supabase().from('lf_reports').select(REPORT_COLUMNS)
      .in('status', [...ACTIVE_STATUSES]).lt('expires_at', soon).is('archived_at', null).order('expires_at')) ?? [];
    return rows.map(mapAdminRow);
  },
  async listHandovers() {
    const rows = check(await supabase().from('lf_handovers')
      .select('*, lf_reports(ref_code, title), admins(full_name)').order('handed_over_at', { ascending: false }).limit(100)) ?? [];
        return rows.map((h: any) => ({ ...h, report_ref: h.lf_reports?.ref_code, report_title: h.lf_reports?.title, recorded_by_name: h.admins?.full_name })) as Handover[];
  },
  async action(a) { await call('admin-action', a, true); },
  async listCategories() { return check(await supabase().from('categories').select('*').order('sort_order')) as Category[]; },
  async listLocations() { return check(await supabase().from('locations').select('*').order('sort_order')) as Location[]; },
  async saveCategory(c) {
    const { id, ...rest } = c;
    const r = id ? await supabase().from('categories').update(rest).eq('id', id) : await supabase().from('categories').insert(rest);
    if (r.error) throw new ApiError(r.error.code === '23505' ? 'That name or short name is already used' : r.error.message);
  },
  async saveLocation(l) {
    const { id, ...rest } = l;
    const r = id ? await supabase().from('locations').update(rest).eq('id', id) : await supabase().from('locations').insert(rest);
    if (r.error) throw new ApiError(r.error.code === '23505' ? 'That location already exists' : r.error.message);
  },
  async listSettings() { return (check(await supabase().from('site_settings').select('key, value, is_public, description').order('key')) ?? []) as SettingRow[]; },
  async saveSetting(key, value) { check(await supabase().from('site_settings').update({ value }).eq('key', key)); },
  async listStaff() { return (await call<{ users: never[] }>('admin-users', { action: 'list' }, true)).users; },
  async inviteStaff(v) { await call('admin-users', { action: 'invite', ...v }, true); },
  async updateStaff(v) { await call('admin-users', { action: 'update', ...v }, true); },
  async listAudit(page) {
    return (check(await supabase().from('audit_log').select('*').order('created_at', { ascending: false }).range(page * 50, page * 50 + 49)) ?? []) as AuditEntry[];
  },
  async listEmails() {
    return (check(await supabase().from('notifications').select('*').order('created_at', { ascending: false }).limit(100)) ?? []) as EmailLogEntry[];
  },
  async listTags() {
    return (check(await supabase().from('tags')
      .select('id, code, label, owner_name, owner_email, is_active, scan_count, last_scanned_at, created_at')
      .order('created_at', { ascending: false }).limit(300)) ?? []) as AdminTag[];
  },
  async setTagActive(id, active) { check(await supabase().from('tags').update({ is_active: active }).eq('id', id)); },
  async listBlocks() {
    const rows = check(await supabase().from('blocks')
      .select('id, reason, source_type, source_ref, created_at, expires_at, lifted_at, creator:admins!blocks_created_by_fkey(full_name)')
      .order('created_at', { ascending: false }).limit(200)) ?? [];
    type Row = Omit<BlockRow, 'created_by_name'> & { creator: { full_name: string } | null };
    return (rows as unknown as Row[]).map(({ creator, ...b }) => ({ ...b, created_by_name: creator?.full_name ?? null }));
  },
  async deviceHistory(type, id) {
    const { data, error } = await supabase().rpc('device_history', { p_type: type, p_id: id });
    if (error) throw new ApiError(error.message);
    return (data ?? { known: false }) as DeviceHistory;
  },
  async overdueIssues() {
    const { data, error } = await supabase().rpc('overdue_issues');
    if (error) throw new ApiError(error.message);
    return (data ?? []) as OverdueIssue[];
  },
  async listTagScans() {
    const r = check(await supabase().from('tag_scans').select('created_at, location_detail, message, locations(name), tags(code, label)')
      .order('created_at', { ascending: false }).limit(100)) as Record<string, any>[];
    return (r ?? []).map((x) => ({
      code: x.tags?.code ?? '', label: x.tags?.label ?? '', created_at: x.created_at,
      place: [x.locations?.name, x.location_detail].filter(Boolean).join(', ') || null, message: x.message,
    })) as TagScanRow[];
  },
  async listIssues(f) {
    let q = supabase().from('issues').select('*, locations(name), assignee:admins!issues_assigned_to_fkey(full_name), issue_private(anonymous, contact_name, contact_email, contact_phone), duplicate:issues!issues_duplicate_of_fkey(ref_code)');
    if (f.status === 'open') q = q.not('status', 'in', '(resolved,closed,duplicate)');
    if (f.status === 'resolved') q = q.in('status', ['resolved', 'closed']);
    if (f.category) q = q.eq('category', f.category);
    if (f.location_id) q = q.eq('location_id', f.location_id);
    if (f.urgency) q = q.eq('urgency', f.urgency);
    if (f.hidden !== undefined) q = q.eq('hidden', f.hidden);
    if (f.q?.trim()) {
      const t = f.q.trim().replace(/[%,()]/g, ' ');
      q = /^IS-\d{4}$/i.test(t) ? q.eq('ref_code', t.toUpperCase()) : q.or(`title.ilike.%${t}%,description.ilike.%${t}%`);
    }
    const rows = check(await q.order('created_at', { ascending: false }).limit(300)) as Record<string, any>[];
    return (rows ?? []).map(mapIssue);
  },
  async getIssue(id) {
    const row = check(await supabase().from('issues')
      .select('*, locations(name), assignee:admins!issues_assigned_to_fkey(full_name), issue_private(anonymous, contact_name, contact_email, contact_phone), duplicate:issues!issues_duplicate_of_fkey(ref_code), issue_updates(id, status, note, is_internal, created_at, actor:admins(full_name))')
      .eq('id', id).single()) as Record<string, any>;
    const media = await call<{ media: { url: string; kind: string }[] }>('issues', { action: 'media_url', issueId: id }, true).catch(() => ({ media: [] }));
    const updates = ((row.issue_updates ?? []) as Record<string, any>[])
      .map((u) => ({ id: u.id, status: u.status, note: u.note, is_internal: u.is_internal, created_at: u.created_at, actor_name: u.actor?.full_name ?? null }))
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
    return { ...mapIssue(row), updates, media: media.media };
  },
  async issueAction(a) { await call('issues', a, true); },
  async addIssueEvidence(id, files) {
    const out = await call<{ uploads: { path: string; token: string }[] }>('issues', { action: 'evidence', issueId: id, media: files.map((f) => ({ type: f.type, size: f.size })) }, true);
    const failed = await uploadAll('issue-uploads', out.uploads, files);
    if (failed) throw new ApiError(`${failed} file(s) did not upload. Try again.`);
  },
  async listAssignable() {
    const rows = check(await supabase().from('admins').select('*').eq('is_active', true).in('role', ['admin', 'maintenance']).order('full_name')) as StaffMember[];
    return rows ?? [];
  },
};

export const liveApi: Api = {
  mode: 'live',
  async getConfig() {
    const [c, l, s] = await Promise.all([
      supabase().from('categories').select('*').eq('is_active', true).order('sort_order'),
      supabase().from('locations').select('*').eq('is_active', true).order('sort_order'),
      supabase().from('public_settings').select('key, value'),
    ]);
    return {
      categories: check(c) as Category[],
      locations: check(l) as Location[],
      settings: Object.fromEntries((check(s) ?? []).map((r: { key: string; value: unknown }) => [r.key, r.value])),
    };
  },
  async listReports(f) {
    const size = f.pageSize ?? 12;
    const page = f.page ?? 0;
    let q = supabase().from('public_listings').select('*', { count: 'exact' });
    if (f.kind) q = q.eq('kind', f.kind);
    if (f.category_id) q = q.eq('category_id', f.category_id);
    if (f.location_id) q = q.eq('location_id', f.location_id);
    if (f.from) q = q.gte('occurred_on', f.from);
    if (f.status === 'returned') q = q.eq('status', 'returned');
    else if (f.status === 'claimed') q = q.in('status', ['claimed', 'under_review', 'handover_arranged']);
    else if (f.status !== 'all') q = q.in('status', [...ACTIVE_STATUSES]);
    if (f.matched) {
      const pairs = await this.getMatchPairs(50);
      const refs = [...new Set(pairs.flatMap((p) => [p.lost_ref, p.found_ref]))];
      if (!refs.length) return { items: [], total: 0 };
      q = q.in('ref_code', refs);
    }
    if (f.q?.trim()) {
      const term = f.q.trim();
      q = /^LF-\d+$/i.test(term) ? q.eq('ref_code', term.toUpperCase()) : q.textSearch('search', term, { type: 'websearch', config: 'simple' });
    }
    const order = f.sort === 'updated' ? 'updated_at' : 'approved_at';
    const r = await q.order(order, { ascending: f.sort === 'oldest' }).range(page * size, page * size + size - 1);
    if (r.error) throw new ApiError('Could not load posts. Check your connection.');
    return { items: (r.data ?? []).map(mapPublic), total: r.count ?? 0 };
  },
  async getReport(ref) {
    const r = await supabase().from('public_listings').select('*').eq('ref_code', ref.toUpperCase()).maybeSingle();
    if (r.error) throw new ApiError('Could not load this post. Check your connection.');
    return r.data ? mapPublic(r.data) : null;
  },
  async getStats() {
    const r = await supabase().from('public_stats').select('*').single();
    return (r.data as PublicStats | null) ?? { active: 0, returned: 0, found_total: 0, active_locations: 0, tag_recoveries: 0, resolved: 0 };
  },
  async getMatchPairs(limit = 6) {
    const r = await supabase().rpc('public_match_pairs', { p_min: 80, p_limit: limit });
    if (r.error) throw new ApiError('Could not load matches. Check your connection.');
    return (r.data ?? []) as MatchPair[];
  },
  async listIssues(f) {
    let q = supabase().from('public_issues').select('*');
    if (f.status === 'open') q = q.not('status', 'in', '(resolved,closed,duplicate)');
    if (f.status === 'resolved') q = q.in('status', ['resolved', 'closed']);
    if (f.category) q = q.eq('category', f.category);
    if (f.location_id) q = q.eq('location_id', f.location_id);
    if (f.urgency) q = q.eq('urgency', f.urgency);
    if (f.q?.trim()) {
      const t = f.q.trim().replace(/[%,()]/g, ' ');
      q = /^IS-\d{4}$/i.test(t) ? q.eq('ref_code', t.toUpperCase()) : q.or(`title.ilike.%${t}%,description.ilike.%${t}%`);
    }
    const r = await q.order('updated_at', { ascending: false }).limit(100);
    if (r.error) throw new ApiError('Could not load campus issues. Check your connection.');
    return (r.data ?? []) as PublicIssue[];
  },
  async getIssue(ref) {
    const code = ref.toUpperCase();
    const [i, u] = await Promise.all([
      supabase().from('public_issues').select('*').eq('ref_code', code).maybeSingle(),
      supabase().from('public_issue_updates').select('status, note, created_at').eq('ref_code', code).order('created_at'),
    ]);
    if (i.error || u.error) throw new ApiError('Could not load this issue. Check your connection.');
    return i.data ? { issue: i.data as PublicIssue, updates: (u.data ?? []) as IssueUpdate[] } : null;
  },
  async submitIssue(v, files, proof, onProgress) {
    const out = await call<{ refCode: string; uploads: { path: string; token: string }[] }>('issues', {
      action: 'submit', ...v, location_id: v.location_id || null, category: v.category || undefined,
      media: files.map((f) => ({ type: f.type, size: f.size })), ...proof,
    });
    const uploadErrors = (files.length - out.uploads.length) + await uploadAll('issue-uploads', out.uploads, files, onProgress);
    return { refCode: out.refCode, uploadErrors };
  },
  async submitReport(v, photos, proof: BotProof, onProgress) {
    const body = {
      ...v, category_id: v.category_id || undefined, location_id: v.location_id || null,
      photos: photos.map((p) => ({ type: p.type, size: p.size })), ...proof,
    };
    const out = await call<{ refCode: string; manageUrl: string | null; uploads: { path: string; token: string }[] }>('submit-report', body);
    const photoErrors = (photos.length - out.uploads.length) + await uploadAll('report-uploads', out.uploads, photos, onProgress);
    return { refCode: out.refCode, manageUrl: out.manageUrl, photoErrors };
  },
  async submitClaim(v, proof) { return call('submit-claim', { ...v, ...proof }); },
  async flagReport(ref, reason, details, proof) { await call('flag-report', { report_ref: ref, reason, details, ...proof }); },
  async manage(ref, token, action, data) { return call('manage-report', { ref, token, action, data }); },
  async findMatches(q) {
    const rows = check(await supabase().rpc('match_candidates', { p: { ...q, limit: 6 } })) as Record<string, unknown>[];
    return (rows ?? []).map((r) => mapPublic(r) as unknown as MatchItem);
  },
  async getMatches(ref) {
    const rows = check(await supabase().rpc('public_matches', { p_ref: ref })) as Record<string, unknown>[];
    return (rows ?? []).map((r) => mapPublic(r) as unknown as MatchItem);
  },
  async getTag(code) {
    const r = check(await supabase().from('public_tags').select('code, is_active, label, note').eq('code', code.toUpperCase()).maybeSingle());
    return (r as TagPublic | null) ?? null;
  },
  async createTag(v, proof) { return call('tags', { action: 'create', ...v, category_id: v.category_id || null, ...proof }); },
  async scanTag(v, proof) { await call('tags', { action: 'scan', ...v, location_id: v.location_id || null, ...proof }); },
  async manageTag(code, token, action) { return call('tags', { action, code, token }); },
  async updateTag(code, token, v) { return call('tags', { action: 'update', code, token, ...v }); },
  auth,
  admin,
};
