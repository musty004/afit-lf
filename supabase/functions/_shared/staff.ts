// Confirms the caller is a signed-in, active staff member.
import { db } from './db.ts';
import { HttpError } from './http.ts';

export type StaffRole = 'admin' | 'moderator' | 'maintenance' | 'analyst';

export interface Staff {
  id: string;
  email: string;
  full_name: string;
  role: StaffRole;
  can_record_handover: boolean;
}

/** roles: who may call this (default: admins and moderators). adminOnly: the main administrator only. */
export async function requireStaff(req: Request, opts: { adminOnly?: boolean; roles?: StaffRole[] } = {}): Promise<Staff> {
  const header = req.headers.get('authorization') ?? '';
  const jwt = header.replace(/^Bearer\s+/i, '');
  if (!jwt) throw new HttpError(401, 'Please sign in');
  const { data, error } = await db().auth.getUser(jwt);
  if (error || !data.user) throw new HttpError(401, 'Please sign in again');
  const { data: staff } = await db().from('admins')
    .select('user_id, email, full_name, role, can_record_handover, is_active')
    .eq('user_id', data.user.id).maybeSingle();
  if (!staff || !staff.is_active) throw new HttpError(403, 'Your account does not have access');
  if (opts.adminOnly && staff.role !== 'admin') throw new HttpError(403, 'Only the main administrator can do this');
  const allowed = opts.roles ?? ['admin', 'moderator'];
  if (!allowed.includes(staff.role)) throw new HttpError(403, 'Your role does not include this');
  return {
    id: staff.user_id, email: staff.email, full_name: staff.full_name,
    role: staff.role, can_record_handover: staff.can_record_handover,
  };
}
