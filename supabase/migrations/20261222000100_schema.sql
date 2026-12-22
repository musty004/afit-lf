-- AFIT Lost & Found Hub: core schema
-- Public users never write to these tables directly. Every public submission goes
-- through an Edge Function that uses the service role. Staff read through Row Level
-- Security, and staff writes to lost-and-found records also go through Edge Functions.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.lf_kind as enum ('lost', 'found');
create type public.lf_status as enum (
  'pending', 'approved', 'claimed', 'under_review', 'handover_arranged',
  'returned', 'rejected', 'hidden', 'expired', 'closed'
);
create type public.claim_kind as enum ('claim', 'sighting');
create type public.claim_status as enum ('pending', 'info_requested', 'approved', 'rejected', 'withdrawn');
create type public.staff_role as enum ('admin', 'moderator');
create type public.contact_method as enum ('email', 'phone', 'whatsapp');
create type public.flag_reason as enum ('scam', 'fake', 'offensive', 'personal_info', 'duplicate', 'other');

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------
create table public.categories (
  id smallint generated always as identity primary key,
  name text not null unique check (char_length(name) between 2 and 40),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  -- Sensitive categories (ID cards, bank cards) never get public photos.
  is_sensitive boolean not null default false,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.locations (
  id smallint generated always as identity primary key,
  name text not null unique check (char_length(name) between 2 and 60),
  zone text check (char_length(zone) <= 40),
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Staff (admins and AFIT News moderators). Public users have no accounts.
-- ---------------------------------------------------------------------------
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 80),
  email text not null,
  role public.staff_role not null default 'moderator',
  can_record_handover boolean not null default true,
  notify_new_reports boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admins a where a.user_id = auth.uid() and a.is_active
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admins a
    where a.user_id = auth.uid() and a.is_active and a.role = 'admin'
  );
$$;

-- ---------------------------------------------------------------------------
-- Lost-and-found reports. Only safe, publishable fields live here.
-- ---------------------------------------------------------------------------
create table public.lf_reports (
  id uuid primary key default gen_random_uuid(),
  ref_code text not null unique,
  kind public.lf_kind not null,
  status public.lf_status not null default 'pending',
  title text not null check (char_length(title) between 3 and 80),
  category_id smallint not null references public.categories (id),
  -- The public description. For found items this is the safe version.
  description text not null check (char_length(description) between 20 and 1000),
  colour text check (char_length(colour) <= 40),
  brand text check (char_length(brand) <= 60),
  location_id smallint references public.locations (id),
  location_detail text check (char_length(location_detail) <= 120),
  occurred_on date not null,
  occurred_time text check (occurred_time in ('morning', 'afternoon', 'evening', 'night', 'unknown')),
  status_before_hidden public.lf_status,
  rejection_reason text check (char_length(rejection_reason) <= 500),
  approved_at timestamptz,
  approved_by uuid references public.admins (user_id) on delete set null,
  expires_at timestamptz,
  expiry_reminded_at timestamptz,
  returned_at timestamptz,
  closed_at timestamptz,
  archived_at timestamptz,
  search tsvector generated always as (
    to_tsvector('simple',
      coalesce(title, '') || ' ' || coalesce(description, '') || ' ' ||
      coalesce(colour, '') || ' ' || coalesce(brand, '') || ' ' || coalesce(location_detail, ''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index lf_reports_status_idx on public.lf_reports (status, approved_at desc);
create index lf_reports_kind_idx on public.lf_reports (kind);
create index lf_reports_category_idx on public.lf_reports (category_id);
create index lf_reports_location_idx on public.lf_reports (location_id);
create index lf_reports_expires_idx on public.lf_reports (expires_at) where archived_at is null;
create index lf_reports_search_idx on public.lf_reports using gin (search);

-- Private data, kept apart so it can never leak through a public read.
create table public.lf_private (
  report_id uuid primary key references public.lf_reports (id) on delete cascade,
  contact_name text check (char_length(contact_name) between 2 and 80),
  contact_email text check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  contact_phone text check (contact_phone is null or contact_phone ~ '^\+?[0-9 ]{7,20}$'),
  preferred_contact public.contact_method not null default 'email',
  -- Lost items: identifying marks. Found items: the fuller description.
  private_details text check (char_length(private_details) <= 1000),
  -- Found items only: the detail the genuine owner should know.
  hidden_detail text check (char_length(hidden_detail) <= 300),
  manage_token_hash text not null,
  device_hash text,
  ip_hash text,
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.lf_photos (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.lf_reports (id) on delete cascade,
  storage_path text not null unique,         -- in the private report-uploads bucket
  public_path text unique,                   -- in the public-photos bucket, set on approval
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes int not null check (size_bytes between 1 and 5242880),
  sort_order smallint not null default 0,
  created_at timestamptz not null default now()
);
create index lf_photos_report_idx on public.lf_photos (report_id, sort_order);

-- Claims on found items, and "I found this" responses to lost items (sightings).
create table public.lf_claims (
  id uuid primary key default gen_random_uuid(),
  ref_code text not null unique,
  report_id uuid not null references public.lf_reports (id) on delete cascade,
  kind public.claim_kind not null,
  status public.claim_status not null default 'pending',
  claimant_name text check (char_length(claimant_name) between 2 and 80),
  claimant_email text check (claimant_email is null or claimant_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  claimant_phone text check (claimant_phone is null or claimant_phone ~ '^\+?[0-9 ]{7,20}$'),
  preferred_contact public.contact_method not null default 'email',
  description text not null check (char_length(description) between 20 and 1000),
  hidden_answer text check (char_length(hidden_answer) <= 300),
  info_request text check (char_length(info_request) <= 500),
  admin_note text check (char_length(admin_note) <= 1000),
  decided_by uuid references public.admins (user_id) on delete set null,
  decided_at timestamptz,
  device_hash text,
  ip_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lf_claims_report_idx on public.lf_claims (report_id, created_at desc);
create index lf_claims_status_idx on public.lf_claims (status);

create table public.lf_handovers (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.lf_reports (id) on delete cascade,
  claim_id uuid references public.lf_claims (id) on delete set null,
  recorded_by uuid references public.admins (user_id) on delete set null,
  handed_to_name text not null check (char_length(handed_to_name) between 2 and 80),
  -- Identity must be confirmed in person. Never store ID numbers.
  id_checked boolean not null check (id_checked),
  id_type text not null check (id_type in ('student_id', 'staff_id', 'national_id', 'other')),
  place text not null check (char_length(place) between 2 and 120),
  handed_over_at timestamptz not null,
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now()
);
create index lf_handovers_report_idx on public.lf_handovers (report_id);

create table public.flags (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.lf_reports (id) on delete cascade,
  reason public.flag_reason not null,
  details text check (char_length(details) <= 300),
  device_hash text not null,
  ip_hash text,
  resolved_at timestamptz,
  resolved_by uuid references public.admins (user_id) on delete set null,
  created_at timestamptz not null default now(),
  unique (report_id, device_hash)
);
create index flags_open_idx on public.flags (report_id) where resolved_at is null;

-- Site settings. Public keys are readable by everyone, the rest by staff only.
create table public.site_settings (
  key text primary key check (key ~ '^[a-z_]{2,40}$'),
  value jsonb not null,
  is_public boolean not null default false,
  description text,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.admins (user_id) on delete set null
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  actor_email text,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at desc);

-- Log of every email the platform tried to send.
create table public.notifications (
  id bigint generated always as identity primary key,
  recipient text not null,
  template text not null,
  subject text not null,
  report_id uuid references public.lf_reports (id) on delete set null,
  status text not null check (status in ('sent', 'failed', 'skipped')),
  error text,
  created_at timestamptz not null default now()
);
create index notifications_created_idx on public.notifications (created_at desc);

-- Rate limits, written only by Edge Functions.
create table public.rate_limits (
  key text not null,
  action text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (key, action, window_start)
);

-- updated_at triggers
create trigger categories_updated before update on public.categories for each row execute function public.set_updated_at();
create trigger locations_updated before update on public.locations for each row execute function public.set_updated_at();
create trigger admins_updated before update on public.admins for each row execute function public.set_updated_at();
create trigger lf_reports_updated before update on public.lf_reports for each row execute function public.set_updated_at();
create trigger lf_private_updated before update on public.lf_private for each row execute function public.set_updated_at();
create trigger lf_claims_updated before update on public.lf_claims for each row execute function public.set_updated_at();
create trigger site_settings_updated before update on public.site_settings for each row execute function public.set_updated_at();
