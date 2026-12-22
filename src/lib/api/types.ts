import type { ClaimStatus, ContactMethod, FlagReason, IdType, LfStatus, OccurredTime } from '@shared/logic.ts';
import type { AdminAction } from '@shared/schemas.ts';

export type Kind = 'lost' | 'found';

export interface Category { id: number; name: string; slug: string; is_sensitive: boolean; sort_order: number; is_active: boolean }
export interface Location { id: number; name: string; zone: string | null; sort_order: number; is_active: boolean }
export type PublicSettings = Record<string, unknown>;

export interface PublicConfig { categories: Category[]; locations: Location[]; settings: PublicSettings }

export interface PublicReport {
  id: string; ref_code: string; kind: Kind; status: LfStatus; title: string;
  category_id: number; category: string; category_slug: string;
  description: string; colour: string | null; brand: string | null;
  location_id: number | null; location: string | null; location_detail: string | null;
  occurred_on: string; occurred_time: OccurredTime | null;
  approved_at: string | null; expires_at: string | null; returned_at: string | null; created_at: string;
  photos: string[];
}

/** What a listing card needs. Match results carry these fields too. */
export type CardItem = Pick<PublicReport, 'id' | 'ref_code' | 'kind' | 'status' | 'title' | 'category_slug' | 'location' | 'location_detail' | 'occurred_on' | 'photos'>;

export interface MatchQuery {
  kind: Kind; category_id?: number | null; location_id?: number | null; colour?: string; brand?: string;
  occurred_on?: string; text?: string; exclude_ref?: string;
}
export type MatchItem = CardItem & { category: string; score: number };

export interface TagPublic { code: string; is_active: boolean; label: string | null; note: string | null }
export interface TagCreateValues { label: string; note: string; owner_name: string; owner_email: string; consent: boolean; website: string }
export interface TagScanValues {
  code: string; location_id: number | ''; location_detail: string; message: string; finder_name: string; finder_contact: string; website: string;
}
export interface TagView {
  code: string; label: string; note: string | null; is_active: boolean; owner_name: string | null;
  scan_count: number; last_scanned_at: string | null; created_at: string;
  scans: { created_at: string; place: string | null; message: string | null; finder_name: string | null; finder_contact: string | null }[];
}
export interface AdminTag { id: string; code: string; label: string; owner_name: string | null; owner_email: string | null; is_active: boolean; scan_count: number; last_scanned_at: string | null; created_at: string }

export interface ListFilters {
  kind?: Kind; category_id?: number; location_id?: number; q?: string;
  status?: 'active' | 'returned' | 'all'; from?: string; page?: number; pageSize?: number;
}

export interface ReportFormValues {
  kind: Kind; title: string; category_id: number | ''; description: string; colour: string; brand: string;
  location_id: number | ''; location_detail: string; occurred_on: string; occurred_time: OccurredTime;
  private_details: string; hidden_detail: string;
  contact_name: string; contact_email: string; contact_phone: string; preferred_contact: ContactMethod;
  notify_matches: boolean; consent: boolean; website: string;
}

export interface BotProof { turnstileToken: string; deviceId: string; website?: string }

export interface SubmitReportResult { refCode: string; manageUrl: string | null; photoErrors: number }

export interface ClaimFormValues {
  report_ref: string; claimant_name: string; claimant_email: string; claimant_phone: string;
  preferred_contact: ContactMethod; description: string; hidden_answer: string; consent: boolean; website: string;
}

export interface ManageView {
  report: Omit<PublicReport, 'id' | 'photos' | 'category_slug'> & { rejection_reason: string | null; category: string | null };
  private: {
    contact_name: string | null; contact_email: string | null; contact_phone: string | null;
    preferred_contact: ContactMethod; private_details: string | null; hidden_detail: string | null;
  };
  photos: string[];
  claimCount: number;
  can: { edit: boolean; close: boolean; renew: boolean };
}

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------
export interface StaffMember {
  user_id: string; full_name: string; email: string; role: 'admin' | 'moderator';
  can_record_handover: boolean; notify_new_reports: boolean; is_active: boolean; created_at: string;
}

export interface AdminReportRow {
  id: string; ref_code: string; kind: Kind; status: LfStatus; title: string; description: string;
  colour: string | null; brand: string | null; location_detail: string | null;
  category: string | null; location: string | null; occurred_on: string; created_at: string;
  approved_at: string | null; expires_at: string | null; returned_at: string | null; rejection_reason: string | null;
  open_flags?: number;
}

export interface AdminClaim {
  id: string; ref_code: string; report_id: string; kind: 'claim' | 'sighting'; status: ClaimStatus;
  claimant_name: string | null; claimant_email: string | null; claimant_phone: string | null;
  preferred_contact: ContactMethod; description: string; hidden_answer: string | null;
  info_request: string | null; admin_note: string | null; created_at: string; decided_at: string | null;
  report?: { ref_code: string; title: string; kind: Kind; status: LfStatus; hidden_detail: string | null; private_details: string | null };
}

export interface AdminFlag { id: string; reason: FlagReason; details: string | null; created_at: string; resolved_at: string | null }

export interface Handover {
  id: string; report_id: string; claim_id: string | null; handed_to_name: string; id_type: IdType; place: string;
  handed_over_at: string; notes: string | null; recorded_by_name?: string | null; report_ref?: string; report_title?: string;
}

export interface AdminReportDetail extends AdminReportRow {
  category_id: number; location_id: number | null; occurred_time: string | null;
  private: ManageView['private'] | null;
  photos: { url: string; public: boolean }[];
  claims: AdminClaim[];
  flags: AdminFlag[];
  handovers: Handover[];
  category_sensitive: boolean;
}

export interface DashboardStats {
  by_status: Partial<Record<LfStatus, number>>;
  by_kind: Partial<Record<Kind, number>>;
  by_category: { name: string; count: number }[];
  by_location: { name: string; count: number }[];
  weekly: { week: string; reported: number; returned: number }[];
  pending_claims: number; open_flags: number; expiring_soon: number;
  avg_days_to_return: number | null; returned_total: number;
}

export interface AuditEntry { id: number; actor_email: string | null; action: string; entity: string; entity_id: string | null; details: Record<string, unknown>; created_at: string }
export interface EmailLogEntry { id: number; recipient: string; template: string; subject: string; status: string; error: string | null; created_at: string }
export interface SettingRow { key: string; value: unknown; is_public: boolean; description: string | null }

export interface AdminApi {
  me(): Promise<StaffMember | null>;
  stats(): Promise<DashboardStats>;
  listReports(f: { status?: LfStatus | 'all'; kind?: Kind; q?: string; page?: number }): Promise<{ items: AdminReportRow[]; total: number }>;
  getReport(id: string): Promise<AdminReportDetail>;
  listClaims(status: 'open' | 'all'): Promise<AdminClaim[]>;
  listFlagged(): Promise<AdminReportRow[]>;
  listExpiring(): Promise<AdminReportRow[]>;
  listHandovers(): Promise<Handover[]>;
  action(a: AdminAction): Promise<void>;
  saveCategory(c: Partial<Category> & { name: string; slug: string }): Promise<void>;
  saveLocation(l: Partial<Location> & { name: string }): Promise<void>;
  listCategories(): Promise<Category[]>;
  listLocations(): Promise<Location[]>;
  listSettings(): Promise<SettingRow[]>;
  saveSetting(key: string, value: unknown): Promise<void>;
  listStaff(): Promise<StaffMember[]>;
  inviteStaff(v: { email: string; full_name: string; role: 'admin' | 'moderator'; can_record_handover: boolean }): Promise<void>;
  updateStaff(v: { user_id: string; role?: 'admin' | 'moderator'; is_active?: boolean; can_record_handover?: boolean; notify_new_reports?: boolean }): Promise<void>;
  listAudit(page: number): Promise<AuditEntry[]>;
  listEmails(): Promise<EmailLogEntry[]>;
  listTags(): Promise<AdminTag[]>;
  setTagActive(id: string, active: boolean): Promise<void>;
}

export interface AuthApi {
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  sendReset(email: string): Promise<void>;
  setPassword(password: string): Promise<void>;
  hasSession(): Promise<boolean>;
  onChange(cb: () => void): () => void;
}

export interface Api {
  mode: 'live' | 'demo';
  getConfig(): Promise<PublicConfig>;
  listReports(f: ListFilters): Promise<{ items: PublicReport[]; total: number }>;
  getReport(ref: string): Promise<PublicReport | null>;
  getStats(): Promise<{ active: number; returned: number }>;
  submitReport(v: ReportFormValues, photos: Blob[], proof: BotProof): Promise<SubmitReportResult>;
  submitClaim(v: ClaimFormValues, proof: BotProof): Promise<{ refCode: string }>;
  flagReport(ref: string, reason: FlagReason, details: string, proof: BotProof): Promise<void>;
  manage(ref: string, token: string, action: 'view' | 'update' | 'close' | 'renew', data?: Record<string, unknown>): Promise<ManageView>;
  findMatches(q: MatchQuery): Promise<MatchItem[]>;
  getMatches(ref: string): Promise<MatchItem[]>;
  getTag(code: string): Promise<TagPublic | null>;
  createTag(v: TagCreateValues, proof: BotProof): Promise<{ code: string; manageUrl: string | null }>;
  scanTag(v: TagScanValues, proof: BotProof): Promise<void>;
  manageTag(code: string, token: string, action: 'view' | 'delete'): Promise<TagView | { deleted: true }>;
  updateTag(code: string, token: string, v: { label: string; note: string; is_active: boolean }): Promise<TagView>;
  auth: AuthApi;
  admin: AdminApi;
}

export class ApiError extends Error {
  constructor(message: string, public status = 0, public fields: Record<string, string> = {}) {
    super(message);
  }
}
