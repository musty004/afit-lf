// Main administrator only: invite moderators and change their access.
import { serve, siteUrl, HttpError } from '../_shared/http.ts';
import { adminUserSchema } from '../_shared/schemas.ts';
import { audit, db, must } from '../_shared/db.ts';
import { requireStaff } from '../_shared/staff.ts';

async function findUserIdByEmail(email: string): Promise<string | null> {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await db().auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === email);
    if (hit) return hit.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

serve(async (req, body) => {
  const staff = await requireStaff(req, { adminOnly: true });
  const input = adminUserSchema.parse(body);
  const actor = { id: staff.id, email: staff.email };

  if (input.action === 'list') {
    return { users: must(await db().from('admins').select('*').order('created_at')) };
  }

  if (input.action === 'invite') {
    let userId: string | null = null;
    const invited = await db().auth.admin.inviteUserByEmail(input.email, { redirectTo: `${siteUrl()}/admin/set-password` });
    if (invited.data?.user) userId = invited.data.user.id;
    else userId = await findUserIdByEmail(input.email); // already has an account
    if (!userId) throw new HttpError(400, invited.error?.message ?? 'Could not invite this person');
    must(await db().from('admins').upsert({
      user_id: userId, email: input.email, full_name: input.full_name, role: input.role,
      can_record_handover: input.can_record_handover, is_active: true,
    }));
    await audit(actor, 'invite_staff', 'admins', userId, { email: input.email, role: input.role });
    return { ok: true };
  }

  // update
  if (input.user_id === staff.id && ((input.role && input.role !== 'admin') || input.is_active === false)) {
    throw new HttpError(409, 'You cannot remove your own administrator access');
  }
  const changes = Object.fromEntries(Object.entries({
    role: input.role, is_active: input.is_active, can_record_handover: input.can_record_handover,
    notify_new_reports: input.notify_new_reports,
  }).filter(([, v]) => v !== undefined));
  must(await db().from('admins').update(changes).eq('user_id', input.user_id));
  await audit(actor, 'update_staff', 'admins', input.user_id, changes);
  return { ok: true };
});
