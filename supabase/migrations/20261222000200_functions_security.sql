-- AFIT Lost & Found Hub: functions, views, Row Level Security and storage

-- ---------------------------------------------------------------------------
-- Reference codes such as LF-4821 and CL-3307
-- ---------------------------------------------------------------------------
create or replace function public.new_ref_code(prefix text)
returns text language plpgsql volatile set search_path = '' as $$
declare
  candidate text;
  digits int := 4;
  attempt int := 0;
begin
  loop
    attempt := attempt + 1;
    if attempt > 15 then digits := 6; end if;
    candidate := prefix || '-' || lpad((floor(random() * (10 ^ digits)))::bigint::text, digits, '0');
    if prefix = 'LF' then
      exit when not exists (select 1 from public.lf_reports where ref_code = candidate);
    else
      exit when not exists (select 1 from public.lf_claims where ref_code = candidate);
    end if;
    if attempt > 60 then raise exception 'could not create a reference code'; end if;
  end loop;
  return candidate;
end $$;

-- ---------------------------------------------------------------------------
-- Settings helper
-- ---------------------------------------------------------------------------
create or replace function public.setting_int(p_key text, p_default int)
returns int language sql stable security definer set search_path = '' as $$
  select coalesce((select (value #>> '{}')::int from public.site_settings where key = p_key), p_default);
$$;

-- ---------------------------------------------------------------------------
-- Rate limiting, called by Edge Functions with the service role.
-- Returns true when the action is allowed.
-- ---------------------------------------------------------------------------
create or replace function public.hit_rate_limit(p_key text, p_action text, p_limit int, p_window_seconds int)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits int;
begin
  insert into public.rate_limits (key, action, window_start, hits)
  values (p_key, p_action, v_window, 1)
  on conflict (key, action, window_start) do update set hits = public.rate_limits.hits + 1
  returning hits into v_hits;
  delete from public.rate_limits where window_start < now() - interval '3 days';
  return v_hits <= p_limit;
end $$;

-- ---------------------------------------------------------------------------
-- Create a report and its private record in one transaction.
-- ---------------------------------------------------------------------------
create or replace function public.create_report(p jsonb, p_token_hash text, p_device_hash text, p_ip_hash text)
returns table (report_id uuid, ref_code text)
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id uuid;
  v_ref text := public.new_ref_code('LF');
  v_kind public.lf_kind := (p->>'kind')::public.lf_kind;
begin
  if (p->>'occurred_on')::date > (now() at time zone 'Africa/Lagos')::date + 1 then
    raise exception 'date cannot be in the future';
  end if;
  if not exists (select 1 from public.categories c where c.id = (p->>'category_id')::smallint and c.is_active) then
    raise exception 'unknown category';
  end if;
  if (p->>'location_id') is not null and not exists (
    select 1 from public.locations l where l.id = (p->>'location_id')::smallint and l.is_active) then
    raise exception 'unknown location';
  end if;

  insert into public.lf_reports (ref_code, kind, title, category_id, description, colour, brand,
                                 location_id, location_detail, occurred_on, occurred_time)
  values (v_ref, v_kind, p->>'title', (p->>'category_id')::smallint, p->>'description',
          nullif(p->>'colour', ''), nullif(p->>'brand', ''), (p->>'location_id')::smallint,
          nullif(p->>'location_detail', ''), (p->>'occurred_on')::date, coalesce(p->>'occurred_time', 'unknown'))
  returning id into v_id;

  insert into public.lf_private (report_id, contact_name, contact_email, contact_phone, preferred_contact,
                                 private_details, hidden_detail, manage_token_hash, device_hash, ip_hash)
  values (v_id, p->>'contact_name', nullif(p->>'contact_email', ''), nullif(p->>'contact_phone', ''),
          coalesce(p->>'preferred_contact', 'email')::public.contact_method,
          nullif(p->>'private_details', ''),
          case when v_kind = 'found' then nullif(p->>'hidden_detail', '') else null end,
          p_token_hash, p_device_hash, p_ip_hash);

  return query select v_id, v_ref;
end $$;

-- ---------------------------------------------------------------------------
-- Daily jobs
-- ---------------------------------------------------------------------------
create or replace function public.expire_reports()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_count int;
begin
  update public.lf_reports
     set status = 'expired'
   where status in ('pending', 'approved')
     and archived_at is null
     and coalesce(expires_at, created_at + make_interval(days => public.setting_int('expiry_days', 60))) < now();
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Removes personal data from finished reports after the retention period.
create or replace function public.purge_personal_data()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare
  v_days int := public.setting_int('retention_days', 180);
  v_count int;
begin
  with finished as (
    select id from public.lf_reports
     where status in ('returned', 'closed', 'expired', 'rejected')
       and archived_at is null
       and updated_at < now() - make_interval(days => v_days)
  ), private_cleared as (
    update public.lf_private p
       set contact_name = null, contact_email = null, contact_phone = null,
           private_details = null, hidden_detail = null, device_hash = null, ip_hash = null
     where p.report_id in (select id from finished)
  ), claims_cleared as (
    update public.lf_claims c
       set claimant_name = null, claimant_email = null, claimant_phone = null,
           hidden_answer = null, device_hash = null, ip_hash = null
     where c.report_id in (select id from finished)
  )
  update public.lf_reports r set archived_at = now() where r.id in (select id from finished);
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- ---------------------------------------------------------------------------
-- Dashboard statistics (staff only)
-- ---------------------------------------------------------------------------
create or replace function public.dashboard_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not public.is_staff() then
    raise exception 'not allowed';
  end if;
  select jsonb_build_object(
    'by_status', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
                    from (select status, count(*) n from public.lf_reports where archived_at is null group by status) s),
    'by_kind', (select coalesce(jsonb_object_agg(kind, n), '{}'::jsonb)
                  from (select kind, count(*) n from public.lf_reports where archived_at is null group by kind) k),
    'by_category', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'count', n) order by n desc), '[]'::jsonb)
                      from (select category_id, count(*) n from public.lf_reports group by category_id) x
                      join public.categories c on c.id = x.category_id),
    'by_location', (select coalesce(jsonb_agg(jsonb_build_object('name', l.name, 'count', n) order by n desc), '[]'::jsonb)
                      from (select location_id, count(*) n from public.lf_reports where location_id is not null
                            group by location_id order by n desc limit 8) x
                      join public.locations l on l.id = x.location_id),
    'weekly', (select coalesce(jsonb_agg(jsonb_build_object('week', w, 'reported', reported, 'returned', returned) order by w), '[]'::jsonb)
                 from (select to_char(d, 'YYYY-MM-DD') w,
                              (select count(*) from public.lf_reports r where r.created_at >= d and r.created_at < d + interval '7 days') reported,
                              (select count(*) from public.lf_reports r where r.returned_at >= d and r.returned_at < d + interval '7 days') returned
                         from generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), interval '7 days') d) g),
    'pending_claims', (select count(*) from public.lf_claims where status in ('pending', 'info_requested')),
    'open_flags', (select count(distinct report_id) from public.flags where resolved_at is null),
    'expiring_soon', (select count(*) from public.lf_reports
                        where status = 'approved' and expires_at < now() + interval '7 days' and archived_at is null),
    'avg_days_to_return', (select round(avg(extract(epoch from (returned_at - created_at)) / 86400)::numeric, 1)
                             from public.lf_reports where returned_at is not null),
    'returned_total', (select count(*) from public.lf_reports where status = 'returned')
  ) into result;
  return result;
end $$;

-- ---------------------------------------------------------------------------
-- Public views: the only way anonymous visitors read data.
-- ---------------------------------------------------------------------------
create or replace view public.public_listings
with (security_invoker = false) as
select r.id, r.ref_code, r.kind, r.status, r.title, r.category_id, c.name as category, c.slug as category_slug,
       r.description, r.colour, r.brand, r.location_id, l.name as location, r.location_detail,
       r.occurred_on, r.occurred_time, r.approved_at, r.expires_at, r.returned_at, r.created_at, r.search,
       coalesce((select jsonb_agg(ph.public_path order by ph.sort_order)
                   from public.lf_photos ph
                  where ph.report_id = r.id and ph.public_path is not null and not c.is_sensitive), '[]'::jsonb) as photos
  from public.lf_reports r
  join public.categories c on c.id = r.category_id
  left join public.locations l on l.id = r.location_id
 where r.archived_at is null
   and r.approved_at is not null
   and r.status in ('approved', 'claimed', 'under_review', 'handover_arranged', 'returned');

create or replace view public.public_stats
with (security_invoker = false) as
select (select count(*) from public.lf_reports where status in ('approved', 'claimed', 'under_review', 'handover_arranged') and archived_at is null) as active,
       (select count(*) from public.lf_reports where status = 'returned') as returned;

create or replace view public.public_settings
with (security_invoker = false) as
select key, value from public.site_settings where is_public;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.categories enable row level security;
alter table public.locations enable row level security;
alter table public.admins enable row level security;
alter table public.lf_reports enable row level security;
alter table public.lf_private enable row level security;
alter table public.lf_photos enable row level security;
alter table public.lf_claims enable row level security;
alter table public.lf_handovers enable row level security;
alter table public.flags enable row level security;
alter table public.site_settings enable row level security;
alter table public.audit_log enable row level security;
alter table public.notifications enable row level security;
alter table public.rate_limits enable row level security;

-- Categories and locations: everyone reads active ones, staff read all, admins edit.
create policy "read active categories" on public.categories for select to anon, authenticated
  using (is_active or public.is_staff());
create policy "admins manage categories" on public.categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "read active locations" on public.locations for select to anon, authenticated
  using (is_active or public.is_staff());
create policy "admins manage locations" on public.locations for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Staff records: each person reads their own row, admins read all. Writes go through the admin-users function.
create policy "staff read own row" on public.admins for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- Lost-and-found tables: staff read. No direct writes from the browser.
create policy "staff read reports" on public.lf_reports for select to authenticated using (public.is_staff());
create policy "staff read private" on public.lf_private for select to authenticated using (public.is_staff());
create policy "staff read photos" on public.lf_photos for select to authenticated using (public.is_staff());
create policy "staff read claims" on public.lf_claims for select to authenticated using (public.is_staff());
create policy "staff read handovers" on public.lf_handovers for select to authenticated using (public.is_staff());
create policy "staff read flags" on public.flags for select to authenticated using (public.is_staff());
create policy "staff read notifications" on public.notifications for select to authenticated using (public.is_staff());

-- Settings: staff read, admins edit. The public reads public_settings instead.
create policy "staff read settings" on public.site_settings for select to authenticated using (public.is_staff());
create policy "admins edit settings" on public.site_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Audit log: admins read only. Rows are written by triggers and Edge Functions.
create policy "admins read audit" on public.audit_log for select to authenticated using (public.is_admin());

-- rate_limits: no policies, so only the service role can touch it.

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

grant select on public.public_listings, public.public_stats, public.public_settings to anon, authenticated;
grant select on public.categories, public.locations to anon, authenticated;
grant insert, update, delete on public.categories, public.locations to authenticated;
grant select on public.admins, public.lf_reports, public.lf_private, public.lf_photos, public.lf_claims,
                public.lf_handovers, public.flags, public.site_settings, public.audit_log, public.notifications
             to authenticated;
grant update on public.site_settings to authenticated;

grant execute on function public.is_staff(), public.is_admin() to anon, authenticated;
grant execute on function public.dashboard_stats() to authenticated;
grant execute on all functions in schema public to service_role;
grant all on all tables in schema public to service_role;
grant execute on function public.set_updated_at() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Audit trail for direct staff edits (categories, locations, settings).
-- Edge Functions write their own audit rows with the acting staff member.
-- ---------------------------------------------------------------------------
create or replace function public.audit_row_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := auth.uid();
begin
  if v_actor is null then
    return coalesce(new, old);
  end if;
  insert into public.audit_log (actor_id, actor_email, action, entity, entity_id, details)
  values (v_actor,
          (select email from public.admins where user_id = v_actor),
          lower(tg_op), tg_table_name,
          coalesce(to_jsonb(new)->>'id', to_jsonb(new)->>'key', to_jsonb(old)->>'id', to_jsonb(old)->>'key'),
          jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new)));
  return coalesce(new, old);
end $$;

create trigger categories_audit after insert or update or delete on public.categories
  for each row execute function public.audit_row_change();
create trigger locations_audit after insert or update or delete on public.locations
  for each row execute function public.audit_row_change();
create trigger settings_audit after insert or update or delete on public.site_settings
  for each row execute function public.audit_row_change();

-- ---------------------------------------------------------------------------
-- Storage: uploads stay private; approved photos are copied to a public bucket.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-uploads', 'report-uploads', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
       ('public-photos', 'public-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "staff read uploads" on storage.objects for select to authenticated
  using (bucket_id = 'report-uploads' and public.is_staff());
