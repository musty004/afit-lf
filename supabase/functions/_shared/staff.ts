// Confirms the caller is a signed-in, active staff member.
import { db } from './db.ts';
import { HttpError } from './http.ts';

export interface Staff {
  id: string;
  email: string;
  full_name: string;
  role: 'admin' | 'moderator';
  can_record_handover: boolean;
}

export async function requireStaff(req: Request, opts: { adminOnly?: boolean } = {}): Promise<Staff> {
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
  return {
    id: staff.user_id, email: staff.email, full_name: staff.full_name,
    role: staff.role, can_record_handover: staff.can_record_handover,
  };
}
