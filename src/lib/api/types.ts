import type { ClaimStatus, ContactMethod, FlagReason, IdType, LfStatus, OccurredTime } from '@shared/logic.ts';
import type { AdminAction, ISSUE_CATEGORIES, ISSUE_STATUSES, ISSUE_URGENCIES, IssueAdminAction, STAFF_ROLES } from '@shared/schemas.ts';

export type StaffRole = typeof STAFF_ROLES[number];
export type IssueStatus = typeof ISSUE_STATUSES[number];
export type IssueCategory = typeof ISSUE_CATEGORIES[number];
export type IssueUrgency = typeof ISSUE_URGENCIES[number];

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
  photos: string[]; updated_at?: string;
}

/** What a listing card needs. Match results carry these fields too. */
export type CardItem = Pick<PublicReport, 'id' | 'ref_code' | 'kind' | 'status' | 'title' | 'category_slug' | 'location' | 'location_detail' | 'occurred_on' | 'photos'>;

export interface MatchQuery {
  kind: Kind; same_kind?: boolean; category_id?: number | null; location_id?: number | null; colour?: string; brand?: string;
  occurred_on?: string; text?: string; exclude_ref?: string;
}
export type MatchItem = CardItem & { category: string; score: number };

export interface TagPublic { code: string; is_active: boolean; label: string | null; note: string | null }
export interface TagCreateValues { label: string; note: string; category_id: number | ''; owner_name: string; owner_email: string; consent: boolean; website: string }
export interface TagScanValues {
  code: string; location_id: number | ''; location_detail: string; message: string; finder_name: string; finder_contact: string; website: string;
}
export interface TagView {
  code: string; label: string; note: string | null; is_active: boolean; owner_name: string | null;
  scan_count: number; last_scanned_at: string | null; created_at: string;
  category_id: number | null; recovered_count: number; recovered_at: string | null;
  scans: { created_at: string; place: string | null; message: string | null; finder_name: string | null; finder_contact: string | null }[];
}
export interface AdminTag { id: string; code: string; label: string; owner_name: string | null; owner_email: string | null; is_active: boolean; scan_count: number; last_scanned_at: string | null; created_at: string }

export interface ListFilters {
  kind?: Kind; category_id?: number; location_id?: number; q?: string;
  /** active: open posts. claimed: someone has claimed it. returned: back with its owner. all: everything public. */
  status?: 'active' | 'claimed' | 'returned' | 'all'; from?: string; page?: number; pageSize?: number;
  sort?: 'newest' | 'updated' | 'oldest';
  /** Only posts in a strong lost/found match. */
  matched?: boolean;
}

export interface PublicStats { active: number; returned: number; found_total: number; active_locations: number; tag_recoveries: number; resolved: number }
export interface MatchPair { lost_ref: string; lost_title: string; found_ref: string; found_title: string; category_slug: string; location: string | null; found_photo: string | null; score: number }

export interface PublicIssue {
  ref_code: string; title: string; category: IssueCategory; location_id: number | null; location: string | null; location_detail: string | null;
  description: string; urgency: IssueUrgency; status: IssueStatus; created_at: string; updated_at: string; resolved_at: string | null;
  duplicate_of_ref: string | null;
}
export interface IssueUpdate { id?: number; status: IssueStatus | null; note: string | null; created_at: string; is_internal?: boolean; actor_name?: string | null }
export interface IssueFormValues {
  title: string; category: IssueCategory | ''; location_id: number | ''; location_detail: string; description: string; urgency: IssueUrgency;
  anonymous: boolean; contact_name: string; contact_email: string; contact_phone: string; consent: boolean; website: string;
}
export interface IssueFilters { status?: 'open' | 'resolved' | 'all'; category?: IssueCategory | ''; location_id?: number | ''; urgency?: IssueUrgency | ''; q?: string }
export interface AdminIssue extends PublicIssue {
  id: string; hidden: boolean; assigned_to: string | null; assigned_name: string | null; first_response_at: string | null; closed_at: string | null;
  private: { anonymous: boolean; contact_name: string | null; contact_email: string | null; contact_phone: string | null } | null;
}
export interface AdminIssueDetail extends AdminIssue { updates: IssueUpdate[]; media: { url: string; kind: string }[] }
/** A block on a phone (and optionally an email). Hashes never reach the browser. */
export interface BlockRow {
  id: string; reason: string; source_type: 'claim' | 'report' | 'issue'; source_ref: string | null;
  created_by_name: string | null; created_at: string; expires_at: string | null; lifted_at: string | null;
}
/** What else came from the same phone, as counts only. */
export interface DeviceHistory {
  known: boolean; claims?: number; rejected_claims?: number; reports?: number; rejected_reports?: number;
  flags_sent?: number; blocked?: boolean;
}
export interface OverdueIssue { id: string; ref_code: string; title: string; urgency: IssueUrgency; created_at: string; hours_waiting: number }
export interface TagScanRow { code: string; label: string; created_at: string; place: string | null; message: string | null }

/** Called while files upload: done and total bytes across all files. */
export type UploadProgress = (done: number, total: number) => void;

export interface ReportFormValues {
  kind: Kind; title: string; category_id: number | ''; description: string; colour: string; brand: string;
  location_id: number | ''; location_detail: string; occurred_on: string; occurred_time: OccurredTime;
  private_details: string; hidden_detail: string;
  contact_name: string; contact_email: string; contact_phone: string; preferred_contact: ContactMethod;
  notify_matches: boolean; consent: boolean; website: string;
}

export interface BotProof { turnstileToken: string; deviceId: string; website?: string }

export interface SubmitReportResult { refCode: string; manageUrl: string | null; photoErrors: number }
export interface SubmitIssueResult { refCode: string; uploadErrors: number }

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
  user_id: string; full_name: string; email: string; role: StaffRole;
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
  approval_rate: number | null; handovers_total: number; tags_total: number; tag_scans_week: number; tag_recoveries: number; strong_matches: number;
  issues: {
    enabled: boolean; open: number; critical_open: number; new: number; resolved: number;
    avg_hours_to_first_response: number | null; avg_days_to_resolve: number | null;
    by_category: { name: string; count: number }[]; by_location: { name: string; count: number }[];
  };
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
  inviteStaff(v: { email: string; full_name: string; role: StaffRole; can_record_handover: boolean }): Promise<void>;
  updateStaff(v: { user_id: string; role?: StaffRole; is_active?: boolean; can_record_handover?: boolean; notify_new_reports?: boolean }): Promise<void>;
  listAudit(page: number): Promise<AuditEntry[]>;
  listEmails(): Promise<EmailLogEntry[]>;
  listTags(): Promise<AdminTag[]>;
  listTagScans(): Promise<TagScanRow[]>;
  listIssues(f: IssueFilters & { hidden?: boolean }): Promise<AdminIssue[]>;
  getIssue(id: string): Promise<AdminIssueDetail>;
  issueAction(a: IssueAdminAction): Promise<void>;
  addIssueEvidence(id: string, files: File[]): Promise<void>;
  listAssignable(): Promise<StaffMember[]>;
  setTagActive(id: string, active: boolean): Promise<void>;
  listBlocks(): Promise<BlockRow[]>;
  deviceHistory(type: BlockRow['source_type'], id: string): Promise<DeviceHistory>;
  overdueIssues(): Promise<OverdueIssue[]>;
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
  getStats(): Promise<PublicStats>;
  submitReport(v: ReportFormValues, photos: Blob[], proof: BotProof, onProgress?: UploadProgress): Promise<SubmitReportResult>;
  getMatchPairs(limit?: number): Promise<MatchPair[]>;
  listIssues(f: IssueFilters): Promise<PublicIssue[]>;
  getIssue(ref: string): Promise<{ issue: PublicIssue; updates: IssueUpdate[] } | null>;
  submitIssue(v: IssueFormValues, files: File[], proof: BotProof, onProgress?: UploadProgress): Promise<SubmitIssueResult>;
  submitClaim(v: ClaimFormValues, proof: BotProof): Promise<{ refCode: string }>;
  flagReport(ref: string, reason: FlagReason, details: string, proof: BotProof): Promise<void>;
  manage(ref: string, token: string, action: 'view' | 'update' | 'close' | 'renew', data?: Record<string, unknown>): Promise<ManageView>;
  findMatches(q: MatchQuery): Promise<MatchItem[]>;
  getMatches(ref: string): Promise<MatchItem[]>;
  getTag(code: string): Promise<TagPublic | null>;
  createTag(v: TagCreateValues, proof: BotProof): Promise<{ code: string; manageUrl: string | null }>;
  scanTag(v: TagScanValues, proof: BotProof): Promise<void>;
  manageTag(code: string, token: string, action: 'view' | 'delete' | 'recovered'): Promise<TagView | { deleted: true }>;
  updateTag(code: string, token: string, v: { label: string; note: string; is_active: boolean; category_id: number | null }): Promise<TagView>;
  auth: AuthApi;
  admin: AdminApi;
}

export class ApiError extends Error {
  constructor(message: string, public status = 0, public fields: Record<string, string> = {}) {
    super(message);
  }
}
