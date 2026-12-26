-- Command centre upgrade: team roles, Campus Issues, QR tag recoveries, duplicate checks,
-- strong match pairs and richer statistics. Run after 20261224000100_roles.sql.

-- ---------------------------------------------------------------------------
-- Roles
--   is_staff()     admins and moderators: may read private lost-and-found data (unchanged meaning).
--   is_team()      any active team member, including maintenance and analysts.
--   can_maintain() admins and maintenance managers: run Campus Issues.
-- ---------------------------------------------------------------------------
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid() and a.is_active and a.role in ('admin', 'moderator'));
$$;

create or replace function public.is_team()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid() and a.is_active);
$$;

create or replace function public.can_maintain()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid() and a.is_active and a.role in ('admin', 'maintenance'));
$$;

grant execute on function public.is_team(), public.can_maintain() to anon, authenticated;

-- Every team member can see who else is on the team (for assignment), not just admins.
drop policy if exists "team read team" on public.admins;
create policy "team read team" on public.admins for select to authenticated using (public.is_team());

-- ---------------------------------------------------------------------------
-- Public views: extra columns appended (Postgres only allows adding at the end)
-- ---------------------------------------------------------------------------
create or replace view public.public_listings
with (security_invoker = false) as
select r.id, r.ref_code, r.kind, r.status, r.title, r.category_id, c.name as category, c.slug as category_slug,
       r.description, r.colour, r.brand, r.location_id, l.name as location, r.location_detail,
       r.occurred_on, r.occurred_time, r.approved_at, r.expires_at, r.returned_at, r.created_at, r.search,
       coalesce((select jsonb_agg(ph.public_path order by ph.sort_order)
                   from public.lf_photos ph
                  where ph.report_id = r.id and ph.public_path is not null and not c.is_sensitive), '[]'::jsonb) as photos,
       r.updated_at
  from public.lf_reports r
  join public.categories c on c.id = r.category_id
  left join public.locations l on l.id = r.location_id
 where r.archived_at is null
   and r.approved_at is not null
   and r.status in ('approved', 'claimed', 'under_review', 'handover_arranged', 'returned');

-- ---------------------------------------------------------------------------
-- QR tags: optional category, and a count of times the owner got the item back
-- ---------------------------------------------------------------------------
alter table public.tags add column if not exists category_id smallint references public.categories (id);
alter table public.tags add column if not exists recovered_count int not null default 0;
alter table public.tags add column if not exists recovered_at timestamptz;

create or replace view public.public_stats
with (security_invoker = false) as
select (select count(*) from public.lf_reports where status in ('approved', 'claimed', 'under_review', 'handover_arranged') and archived_at is null) as active,
       (select count(*) from public.lf_reports where status = 'returned') as returned,
       (select count(*) from public.lf_reports where kind = 'found' and approved_at is not null) as found_total,
       (select count(distinct location_id) from public.lf_reports
         where location_id is not null and archived_at is null and status in ('approved', 'claimed', 'under_review', 'handover_arranged')) as active_locations,
       (select coalesce(sum(recovered_count), 0) from public.tags) as tag_recoveries,
       (select count(*) from public.lf_reports where status in ('returned', 'closed') and approved_at is not null) as resolved;

-- ---------------------------------------------------------------------------
-- Duplicate check: match_candidates gains same_kind (posts of the same kind that look identical)
-- ---------------------------------------------------------------------------
create or replace function public.match_candidates(p jsonb)
returns table (id uuid, ref_code text, kind public.lf_kind, status public.lf_status, title text, category text,
               category_slug text, location text, location_detail text, occurred_on date, photos jsonb, score int)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_kind public.lf_kind := (p->>'kind')::public.lf_kind;
  v_same boolean := coalesce((p->>'same_kind')::boolean, false);
  v_cat smallint := nullif(p->>'category_id', '')::smallint;
  v_loc smallint := nullif(p->>'location_id', '')::smallint;
  v_date date := nullif(p->>'occurred_on', '')::date;
  v_words text[] := public.lf_words(concat_ws(' ', p->>'text', p->>'colour', p->>'brand'));
  v_limit int := least(greatest(coalesce((p->>'limit')::int, 6), 1), 12);
  v_min int := greatest(coalesce((p->>'min_score')::int, case when v_same then 85 else 45 end), 30);
begin
  if v_kind is null then raise exception 'kind is required'; end if;
  return query
    select * from (
      select l.id, l.ref_code, l.kind, l.status, l.title, l.category, l.category_slug, l.location, l.location_detail,
             l.occurred_on, l.photos,
             public.match_score(v_kind, v_cat, v_loc, p->>'colour', p->>'brand', v_date, v_words,
                                l.category_id, l.location_id, l.colour, l.brand, l.occurred_on,
                                public.lf_words(concat_ws(' ', l.title, l.description, l.colour, l.brand))) as score
        from public.public_listings l
       where (case when v_same then l.kind = v_kind else l.kind <> v_kind end)
         and l.status in ('approved', 'claimed', 'under_review')
         and l.ref_code is distinct from (p->>'exclude_ref')
    ) m
   where m.score >= v_min
   order by m.score desc, m.occurred_on desc
   limit v_limit;
end $$;

-- Strong lost/found pairs among public posts, for the home page and the team's matches list.
create or replace function public.public_match_pairs(p_min int default 80, p_limit int default 6)
returns table (lost_ref text, lost_title text, found_ref text, found_title text, category_slug text, location text,
               found_photo text, score int)
language sql stable security definer set search_path = '' as $$
  with open_posts as (
    select l.*, public.lf_words(concat_ws(' ', l.title, l.description, l.colour, l.brand)) as words
      from public.public_listings l
     where l.status in ('approved', 'claimed', 'under_review')
       and l.created_at > now() - interval '120 days'
  )
  select lo.ref_code, lo.title, fo.ref_code, fo.title, fo.category_slug, coalesce(fo.location, fo.location_detail),
         fo.photos->>0,
         public.match_score('lost', lo.category_id, lo.location_id, lo.colour, lo.brand, lo.occurred_on, lo.words,
                            fo.category_id, fo.location_id, fo.colour, fo.brand, fo.occurred_on, fo.words) as score
    from open_posts lo
    join open_posts fo on fo.kind = 'found' and fo.category_id = lo.category_id
   where lo.kind = 'lost'
     and public.match_score('lost', lo.category_id, lo.location_id, lo.colour, lo.brand, lo.occurred_on, lo.words,
                            fo.category_id, fo.location_id, fo.colour, fo.brand, fo.occurred_on, fo.words)
         >= greatest(coalesce(p_min, 80), 45)
   order by score desc, fo.created_at desc
   limit least(greatest(coalesce(p_limit, 6), 1), 50)
$$;
grant execute on function public.public_match_pairs(int, int) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Campus Issues: maintenance reporting. Switched off until the setting issues_enabled is true.
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.issue_status as enum ('submitted', 'under_review', 'assigned', 'in_progress', 'waiting_parts', 'resolved', 'closed', 'duplicate');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.issue_urgency as enum ('low', 'normal', 'high', 'critical');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.issue_category as enum ('lighting', 'electrical', 'plumbing', 'roads', 'drainage', 'furniture',
    'windows_doors', 'sanitation', 'internet', 'equipment', 'unsafe_area', 'other');
exception when duplicate_object then null; end $$;

create table if not exists public.issues (
  id uuid primary key default gen_random_uuid(),
  ref_code text not null unique,
  title text not null check (char_length(title) between 4 and 100),
  category public.issue_category not null,
  location_id smallint references public.locations (id),
  location_detail text check (char_length(location_detail) <= 120),
  description text not null check (char_length(description) between 10 and 1500),
  urgency public.issue_urgency not null default 'normal',
  status public.issue_status not null default 'submitted',
  hidden boolean not null default false,
  assigned_to uuid references public.admins (user_id) on delete set null,
  duplicate_of uuid references public.issues (id) on delete set null,
  first_response_at timestamptz,
  resolved_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint issues_place check (location_id is not null or location_detail is not null)
);
create index if not exists issues_status_idx on public.issues (status, urgency, created_at desc);
create index if not exists issues_location_idx on public.issues (location_id);

-- Contact details are optional and private. Anonymous reports store none.
create table if not exists public.issue_private (
  issue_id uuid primary key references public.issues (id) on delete cascade,
  anonymous boolean not null default true,
  contact_name text check (char_length(contact_name) <= 80),
  contact_email text check (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  contact_phone text check (char_length(contact_phone) <= 20),
  device_hash text,
  ip_hash text
);

-- Photos and short videos from reporters, and evidence from the team. Never public.
create table if not exists public.issue_media (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.issues (id) on delete cascade,
  storage_path text not null unique,
  kind text not null check (kind in ('photo', 'video', 'evidence')),
  uploaded boolean not null default false,
  created_by uuid references public.admins (user_id) on delete set null,
  created_at timestamptz not null default now()
);

-- The status timeline. Internal notes are seen only by the team.
create table if not exists public.issue_updates (
  id bigint generated always as identity primary key,
  issue_id uuid not null references public.issues (id) on delete cascade,
  status public.issue_status,
  note text check (char_length(note) <= 1000),
  is_internal boolean not null default false,
  actor uuid references public.admins (user_id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists issue_updates_issue_idx on public.issue_updates (issue_id, created_at);

drop trigger if exists issues_updated_at on public.issues;
create trigger issues_updated_at before update on public.issues for each row execute function public.set_updated_at();

alter table public.issues enable row level security;
alter table public.issue_private enable row level security;
alter table public.issue_media enable row level security;
alter table public.issue_updates enable row level security;

drop policy if exists issues_team_read on public.issues;
create policy issues_team_read on public.issues for select to authenticated using (public.can_maintain() or public.is_staff());
drop policy if exists issue_private_read on public.issue_private;
create policy issue_private_read on public.issue_private for select to authenticated using (public.can_maintain());
drop policy if exists issue_media_read on public.issue_media;
create policy issue_media_read on public.issue_media for select to authenticated using (public.can_maintain() or public.is_staff());
drop policy if exists issue_updates_read on public.issue_updates;
create policy issue_updates_read on public.issue_updates for select to authenticated using (public.can_maintain() or public.is_staff());

-- Public: issues the team has looked at, without contact details, media or internal notes.
create or replace view public.public_issues
with (security_invoker = false) as
select i.ref_code, i.title, i.category, i.location_id, l.name as location, i.location_detail, i.description,
       i.urgency, i.status, i.created_at, i.updated_at, i.resolved_at,
       (select d.ref_code from public.issues d where d.id = i.duplicate_of) as duplicate_of_ref
  from public.issues i
  left join public.locations l on l.id = i.location_id
 where not i.hidden
   and i.status <> 'submitted'
   and exists (select 1 from public.site_settings s where s.key = 'issues_enabled' and s.value = 'true'::jsonb);

create or replace view public.public_issue_updates
with (security_invoker = false) as
select i.ref_code, u.status, u.note, u.created_at
  from public.issue_updates u
  join public.issues i on i.id = u.issue_id
 where not u.is_internal and not i.hidden and i.status <> 'submitted'
   and exists (select 1 from public.site_settings s where s.key = 'issues_enabled' and s.value = 'true'::jsonb);

create or replace function public.new_issue_ref()
returns text language plpgsql volatile set search_path = '' as $$
declare candidate text;
begin
  loop
    candidate := 'IS-' || lpad((1000 + floor(random() * 9000))::int::text, 4, '0');
    exit when not exists (select 1 from public.issues where ref_code = candidate);
  end loop;
  return candidate;
end $$;

-- Private uploads for issues: photos up to 5 MB, short videos up to 20 MB (checked again by the server).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('issue-uploads', 'issue-uploads', false, 20971520,
        array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do nothing;
drop policy if exists "maintenance read issue uploads" on storage.objects;
create policy "maintenance read issue uploads" on storage.objects for select to authenticated
  using (bucket_id = 'issue-uploads' and (public.can_maintain() or public.is_staff()));

revoke all on public.issues, public.issue_private, public.issue_media, public.issue_updates from anon, authenticated;
grant select on public.issues, public.issue_private, public.issue_media, public.issue_updates to authenticated;
grant select on public.public_issues, public.public_issue_updates to anon, authenticated;
grant all on public.issues, public.issue_private, public.issue_media, public.issue_updates to service_role;
revoke execute on function public.new_issue_ref() from public, anon, authenticated;
grant execute on function public.new_issue_ref() to service_role;

-- ---------------------------------------------------------------------------
-- Statistics for the command centre. Analysts may read the numbers; no names or contacts here.
-- ---------------------------------------------------------------------------
create or replace function public.dashboard_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not public.is_team() then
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
                         from generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '7 days') d) g),
    'pending_claims', (select count(*) from public.lf_claims where status in ('pending', 'info_requested')),
    'open_flags', (select count(distinct report_id) from public.flags where resolved_at is null),
    'expiring_soon', (select count(*) from public.lf_reports
                        where status = 'approved' and expires_at < now() + interval '7 days' and archived_at is null),
    'avg_days_to_return', (select round(avg(extract(epoch from (returned_at - created_at)) / 86400)::numeric, 1)
                             from public.lf_reports where returned_at is not null),
    'returned_total', (select count(*) from public.lf_reports where status = 'returned'),
    'approval_rate', (select case when count(*) = 0 then null
                                  else round(100.0 * count(*) filter (where approved_at is not null) / count(*), 0) end
                        from public.lf_reports where status <> 'pending'),
    'handovers_total', (select count(*) from public.lf_handovers),
    'tags_total', (select count(*) from public.tags),
    'tag_scans_week', (select count(*) from public.tag_scans where created_at > now() - interval '7 days'),
    'tag_recoveries', (select coalesce(sum(recovered_count), 0) from public.tags),
    'strong_matches', (select count(*) from public.public_match_pairs(80, 50)),
    'issues', jsonb_build_object(
      'enabled', exists (select 1 from public.site_settings s where s.key = 'issues_enabled' and s.value = 'true'::jsonb),
      'open', (select count(*) from public.issues where status not in ('resolved', 'closed', 'duplicate')),
      'critical_open', (select count(*) from public.issues where urgency = 'critical' and status not in ('resolved', 'closed', 'duplicate')),
      'new', (select count(*) from public.issues where status = 'submitted'),
      'resolved', (select count(*) from public.issues where status in ('resolved', 'closed')),
      'avg_hours_to_first_response', (select round(avg(extract(epoch from (first_response_at - created_at)) / 3600)::numeric, 1)
                                        from public.issues where first_response_at is not null),
      'avg_days_to_resolve', (select round(avg(extract(epoch from (resolved_at - created_at)) / 86400)::numeric, 1)
                                from public.issues where resolved_at is not null),
      'by_category', (select coalesce(jsonb_agg(jsonb_build_object('name', category, 'count', n) order by n desc), '[]'::jsonb)
                        from (select category, count(*) n from public.issues group by category) x),
      'by_location', (select coalesce(jsonb_agg(jsonb_build_object('name', l.name, 'count', n) order by n desc), '[]'::jsonb)
                        from (select location_id, count(*) n from public.issues
                               where location_id is not null and status not in ('resolved', 'closed', 'duplicate')
                               group by location_id order by n desc limit 8) x
                        join public.locations l on l.id = x.location_id)
    )
  ) into result;
  return result;
end $$;
grant execute on function public.dashboard_stats() to authenticated;

-- ---------------------------------------------------------------------------
-- New settings
-- ---------------------------------------------------------------------------
insert into public.site_settings (key, value, is_public, description) values
  ('issues_enabled', 'false', true, 'Show Campus Issues (maintenance reporting). Turn on only after formal approval'),
  ('max_issues_per_day', '5', false, 'Campus issues one phone can report per day'),
  ('emergency_contact', '""', true, 'Campus security or emergency number, shown on the issue form (for example: Campus security 0800 000 0000)'),
  ('site_paused', 'false', true, 'Show a temporary maintenance page to the public (the team dashboard still works)'),
  ('site_paused_message', '"We are making some improvements. Please check back soon."', true, 'Message on the temporary maintenance page')
on conflict (key) do nothing;
