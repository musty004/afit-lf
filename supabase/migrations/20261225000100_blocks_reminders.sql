-- Block list for repeat offenders, a device history for moderators,
-- and reminders for campus issues that nobody has answered.
-- Run after 20261224000200_issues_command.sql.

-- ---------------------------------------------------------------------------
-- Block list
-- Only salted hashes are stored (the same hashes the rate limits use), never a
-- raw device ID, email address or IP address. Networks are never blocked,
-- because a whole hostel can share one.
-- ---------------------------------------------------------------------------
create table if not exists public.blocks (
  id uuid primary key default gen_random_uuid(),
  device_hash text,
  email_hash text,
  reason text not null check (char_length(reason) between 5 and 300),
  source_type text not null check (source_type in ('claim', 'report', 'issue')),
  source_ref text,
  created_by uuid references public.admins (user_id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  lifted_at timestamptz,
  lifted_by uuid references public.admins (user_id) on delete set null,
  constraint blocks_target check (device_hash is not null or email_hash is not null)
);
create index if not exists blocks_device_idx on public.blocks (device_hash) where lifted_at is null;
create index if not exists blocks_email_idx on public.blocks (email_hash) where lifted_at is null;

alter table public.blocks enable row level security;
revoke all on public.blocks from anon, authenticated;
-- Moderators and administrators read the list without the hashes; all changes go through Edge Functions.
grant select (id, reason, source_type, source_ref, created_by, created_at, expires_at, lifted_at, lifted_by)
  on public.blocks to authenticated;
drop policy if exists "staff read blocks" on public.blocks;
create policy "staff read blocks" on public.blocks for select to authenticated using (public.is_staff());

-- Used by the Edge Functions (service role) before accepting any public form.
create or replace function public.is_blocked(p_device text, p_email text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.blocks b
    where b.lifted_at is null
      and (b.expires_at is null or b.expires_at > now())
      and ((p_device is not null and b.device_hash = p_device)
        or (p_email is not null and b.email_hash = p_email))
  );
$$;
revoke execute on function public.is_blocked(text, text) from public, anon, authenticated;
grant execute on function public.is_blocked(text, text) to service_role;

-- What else came from the same phone, so a moderator can spot a repeat offender.
-- Returns counts only, never the hash or anyone's details.
create or replace function public.device_history(p_type text, p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_dev text;
begin
  if not public.is_staff() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_type = 'claim' then
    select device_hash into v_dev from public.lf_claims where id = p_id;
  elsif p_type = 'report' then
    select device_hash into v_dev from public.lf_private where report_id = p_id;
  elsif p_type = 'issue' then
    select device_hash into v_dev from public.issue_private where issue_id = p_id;
  end if;
  if v_dev is null then
    return jsonb_build_object('known', false);
  end if;
  return jsonb_build_object(
    'known', true,
    'claims', (select count(*) from public.lf_claims where device_hash = v_dev),
    'rejected_claims', (select count(*) from public.lf_claims where device_hash = v_dev and status = 'rejected'),
    'reports', (select count(*) from public.lf_private where device_hash = v_dev),
    'rejected_reports', (select count(*) from public.lf_private p join public.lf_reports r on r.id = p.report_id
                          where p.device_hash = v_dev and r.status = 'rejected'),
    'flags_sent', (select count(*) from public.flags where device_hash = v_dev),
    'blocked', exists (select 1 from public.blocks b where b.device_hash = v_dev and b.lifted_at is null
                         and (b.expires_at is null or b.expires_at > now()))
  );
end;
$$;
revoke execute on function public.device_history(text, uuid) from public, anon;
grant execute on function public.device_history(text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Campus issue reminders
-- ---------------------------------------------------------------------------
insert into public.site_settings (key, value, is_public, description) values
  ('issue_reminder_hours', '48', false, 'Hours a campus issue can wait without a first response before the maintenance team gets a daily reminder (critical issues: a quarter of this)')
on conflict (key) do nothing;

-- Open issues still waiting for a first response for too long.
create or replace function public.overdue_issues()
returns table (id uuid, ref_code text, title text, urgency public.issue_urgency, created_at timestamptz, hours_waiting int)
language plpgsql stable security definer set search_path = public as $$
declare
  v_hours numeric := coalesce((select (value #>> '{}')::numeric from public.site_settings where key = 'issue_reminder_hours'), 48);
begin
  -- Administrators, maintenance managers and moderators. Analysts see numbers only.
  if not (public.can_maintain() or public.is_staff()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
    select i.id, i.ref_code, i.title, i.urgency, i.created_at,
           floor(extract(epoch from now() - i.created_at) / 3600)::int
    from public.issues i
    where not i.hidden
      and i.first_response_at is null
      and i.status in ('submitted', 'under_review')
      and i.created_at < now() - make_interval(secs => (case when i.urgency = 'critical' then v_hours / 4 else v_hours end) * 3600)
    order by (i.urgency = 'critical') desc, i.created_at;
end;
$$;
revoke execute on function public.overdue_issues() from public, anon;
grant execute on function public.overdue_issues() to authenticated;
