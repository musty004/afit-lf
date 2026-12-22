-- Instant matches, match alerts and QR tags.
-- The scoring below mirrors matchScore() in supabase/functions/_shared/logic.ts. Change both together.

-- ---------------------------------------------------------------------------
-- Instant matches
-- ---------------------------------------------------------------------------
alter table public.lf_private
  add column if not exists notify_matches boolean not null default true;

-- One email per lost post and found post pair, so nobody is alerted twice.
create table if not exists public.match_alerts (
  lost_id uuid not null references public.lf_reports (id) on delete cascade,
  found_id uuid not null references public.lf_reports (id) on delete cascade,
  score int not null,
  sent_at timestamptz not null default now(),
  primary key (lost_id, found_id)
);
alter table public.match_alerts enable row level security;

-- Meaningful words of a text: lower case, three letters or more, common words removed.
create or replace function public.lf_words(t text)
returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct w), '{}'::text[])
    from unnest(regexp_split_to_array(lower(coalesce(t, '')), '[^a-z0-9]+')) as w
   where length(w) >= 3
     and w <> all (array['the','and','with','for','has','have','had','was','were','its','this','that','near','from',
                         'left','lost','found','item','one','some','very','not','but','are','you','your','his','her',
                         'they','them','there','here','inside','outside','around','about','please','someone','anyone',
                         'today','yesterday','morning','afternoon','evening','night','campus','afit'])
$$;

/*
  Points for how likely two posts describe the same item. q is the post being matched, c the candidate.
  Same category 40, same place 20, colour 15, brand 10, close dates up to 15, shared words 5 each up to 20.
  A found item dated more than two days before the loss loses 10.
*/
create or replace function public.match_score(
  q_kind public.lf_kind, q_category smallint, q_location smallint, q_colour text, q_brand text, q_date date, q_words text[],
  c_category smallint, c_location smallint, c_colour text, c_brand text, c_date date, c_words text[])
returns int language plpgsql immutable set search_path = '' as $$
declare
  s int := 0;
  gap int;
  shared int;
  lost_on date;
  found_on date;
  qc text := lower(trim(coalesce(q_colour, '')));
  cc text := lower(trim(coalesce(c_colour, '')));
  qb text := lower(trim(coalesce(q_brand, '')));
  cb text := lower(trim(coalesce(c_brand, '')));
begin
  if q_category is not null and q_category = c_category then s := s + 40; end if;
  if q_location is not null and q_location = c_location then s := s + 20; end if;
  if qc <> '' and cc <> '' and (position(qc in cc) > 0 or position(cc in qc) > 0) then s := s + 15; end if;
  if qb <> '' and cb <> '' and (position(qb in cb) > 0 or position(cb in qb) > 0) then s := s + 10; end if;
  if q_date is not null and c_date is not null then
    gap := abs(q_date - c_date);
    if gap <= 2 then s := s + 15; elsif gap <= 7 then s := s + 10; elsif gap <= 21 then s := s + 5; end if;
    if q_kind = 'lost' then lost_on := q_date; found_on := c_date; else lost_on := c_date; found_on := q_date; end if;
    if found_on < lost_on - 2 then s := s - 10; end if;
  end if;
  select count(*) into shared from unnest(coalesce(q_words, '{}')) w where w = any (coalesce(c_words, '{}'));
  s := s + least(shared * 5, 20);
  return s;
end $$;

/*
  Public posts that may match a description. Anyone may call it: it only reads what is already public.
  p: kind (of the post being matched; candidates are the opposite kind), category_id, location_id, colour,
     brand, occurred_on, text, exclude_ref, limit, min_score.
*/
create or replace function public.match_candidates(p jsonb)
returns table (id uuid, ref_code text, kind public.lf_kind, status public.lf_status, title text, category text,
               category_slug text, location text, location_detail text, occurred_on date, photos jsonb, score int)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_kind public.lf_kind := (p->>'kind')::public.lf_kind;
  v_cat smallint := nullif(p->>'category_id', '')::smallint;
  v_loc smallint := nullif(p->>'location_id', '')::smallint;
  v_date date := nullif(p->>'occurred_on', '')::date;
  v_words text[] := public.lf_words(concat_ws(' ', p->>'text', p->>'colour', p->>'brand'));
  v_limit int := least(greatest(coalesce((p->>'limit')::int, 6), 1), 12);
  v_min int := greatest(coalesce((p->>'min_score')::int, 45), 30);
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
       where l.kind <> v_kind
         and l.status in ('approved', 'claimed', 'under_review')
         and l.ref_code is distinct from (p->>'exclude_ref')
    ) m
   where m.score >= v_min
   order by m.score desc, m.occurred_on desc
   limit v_limit;
end $$;

-- Matches for a post that is already public (shown on its page).
create or replace function public.public_matches(p_ref text)
returns table (id uuid, ref_code text, kind public.lf_kind, status public.lf_status, title text, category text,
               category_slug text, location text, location_detail text, occurred_on date, photos jsonb, score int)
language sql stable security definer set search_path = '' as $$
  select m.*
    from public.public_listings l,
         lateral public.match_candidates(jsonb_build_object(
           'kind', l.kind, 'category_id', l.category_id, 'location_id', l.location_id, 'colour', l.colour,
           'brand', l.brand, 'occurred_on', l.occurred_on, 'text', concat_ws(' ', l.title, l.description),
           'exclude_ref', l.ref_code, 'limit', 4)) m
   where l.ref_code = upper(p_ref)
$$;

-- Lost posts to alert when a found post goes live. Server only: it returns contact emails.
create or replace function public.lost_matches_for_alert(p_found_id uuid)
returns table (lost_id uuid, ref_code text, title text, contact_name text, contact_email text, score int)
language sql stable security definer set search_path = '' as $$
  select r.id, r.ref_code, r.title, pr.contact_name, pr.contact_email,
         public.match_score('found', f.category_id, f.location_id, f.colour, f.brand, f.occurred_on,
                            public.lf_words(concat_ws(' ', f.title, f.description, f.colour, f.brand)),
                            r.category_id, r.location_id, r.colour, r.brand, r.occurred_on,
                            public.lf_words(concat_ws(' ', r.title, r.description, r.colour, r.brand))) as score
    from public.lf_reports f
    join public.lf_reports r on r.kind = 'lost' and r.status = 'approved' and r.archived_at is null
    join public.lf_private pr on pr.report_id = r.id and pr.notify_matches and pr.contact_email is not null
   where f.id = p_found_id and f.kind = 'found'
     and not exists (select 1 from public.match_alerts a where a.lost_id = r.id and a.found_id = f.id)
     and public.match_score('found', f.category_id, f.location_id, f.colour, f.brand, f.occurred_on,
                            public.lf_words(concat_ws(' ', f.title, f.description, f.colour, f.brand)),
                            r.category_id, r.location_id, r.colour, r.brand, r.occurred_on,
                            public.lf_words(concat_ws(' ', r.title, r.description, r.colour, r.brand)))
         >= public.setting_int('match_alert_min_score', 60)
   order by score desc
   limit 20
$$;

-- ---------------------------------------------------------------------------
-- QR tags: stickers owners put on their things. A finder scans one and the owner is emailed.
-- ---------------------------------------------------------------------------
create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  label text not null check (char_length(label) between 2 and 60),
  note text check (char_length(note) <= 200),
  owner_name text check (char_length(owner_name) between 2 and 80),
  owner_email text check (owner_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  manage_token_hash text not null,
  is_active boolean not null default true,
  scan_count int not null default 0,
  last_scanned_at timestamptz,
  device_hash text,
  ip_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tag_scans (
  id uuid primary key default gen_random_uuid(),
  tag_id uuid not null references public.tags (id) on delete cascade,
  location_id smallint references public.locations (id),
  location_detail text check (char_length(location_detail) <= 120),
  message text check (char_length(message) <= 500),
  finder_name text check (char_length(finder_name) <= 80),
  finder_contact text check (char_length(finder_contact) <= 120),
  device_hash text,
  ip_hash text,
  created_at timestamptz not null default now()
);
create index if not exists tag_scans_tag_idx on public.tag_scans (tag_id, created_at desc);

drop trigger if exists tags_updated_at on public.tags;
create trigger tags_updated_at before update on public.tags
  for each row execute function public.set_updated_at();

alter table public.tags enable row level security;
alter table public.tag_scans enable row level security;

-- Codes like TG-7K3M9Q: no 0, O, 1, I or L, so they read clearly off a sticker.
create or replace function public.new_tag_code()
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  candidate text;
begin
  loop
    candidate := 'TG-' || (select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '')
                             from generate_series(1, 6));
    exit when not exists (select 1 from public.tags where code = candidate);
  end loop;
  return candidate;
end $$;

-- What a finder sees after scanning. A switched-off tag shows no label or note.
create or replace view public.public_tags
with (security_invoker = false) as
select code, is_active,
       case when is_active then label end as label,
       case when is_active then note end as note
  from public.tags;

create policy tags_staff_read on public.tags for select to authenticated using (public.is_staff());
create policy tags_admin_update on public.tags for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy tag_scans_staff_read on public.tag_scans for select to authenticated using (public.is_staff());
create policy match_alerts_staff_read on public.match_alerts for select to authenticated using (public.is_staff());

-- Clears finders' contact details and messages once the retention period has passed.
create or replace function public.purge_tag_scans()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_count int;
begin
  update public.tag_scans
     set message = null, finder_name = null, finder_contact = null, device_hash = null, ip_hash = null
   where created_at < now() - make_interval(days => public.setting_int('retention_days', 180))
     and (message is not null or finder_contact is not null or finder_name is not null);
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function public.lf_words(text), public.new_tag_code(), public.purge_tag_scans(),
  public.lost_matches_for_alert(uuid) from public, anon, authenticated;
revoke execute on function public.match_score(public.lf_kind, smallint, smallint, text, text, date, text[],
  smallint, smallint, text, text, date, text[]) from public, anon, authenticated;
revoke all on public.tags, public.tag_scans, public.match_alerts from anon, authenticated;

grant execute on function public.match_candidates(jsonb), public.public_matches(text) to anon, authenticated;
grant select on public.public_tags to anon, authenticated;
grant select on public.tags, public.tag_scans, public.match_alerts to authenticated;
grant update (is_active) on public.tags to authenticated;

grant all on public.tags, public.tag_scans, public.match_alerts to service_role;
grant execute on function public.lf_words(text), public.new_tag_code(), public.purge_tag_scans(),
  public.lost_matches_for_alert(uuid), public.match_candidates(jsonb), public.public_matches(text),
  public.match_score(public.lf_kind, smallint, smallint, text, text, date, text[], smallint, smallint, text, text, date, text[])
  to service_role;

-- New settings (admins can change them in the dashboard).
insert into public.site_settings (key, value, is_public, description) values
  ('max_tags_per_day', '3', false, 'QR tags one phone can create per day'),
  ('max_tag_scans_per_day', '10', false, 'Tag messages one phone can send per day'),
  ('match_alert_min_score', '60', false, 'Match points needed before a lost-item owner is emailed. Same category is 40, same place 20; 60 is a good level')
on conflict (key) do nothing;
