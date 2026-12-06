-- Live startup data: companies, founders and open roles, refreshed by the
-- startups-sync function. Students read everything that is active; only the
-- server writes. Rows that disappear from a source are closed, never shown.

begin;

create table public.startups (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('yc', 'curated')),
  source_id text not null check (char_length(source_id) <= 200),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,99}$'),
  name text not null check (char_length(name) between 1 and 200),
  website text check (website ~ '^https://'),
  domain text,
  logo_url text check (logo_url ~ '^https://'),
  one_liner text check (char_length(one_liner) <= 500),
  description text check (char_length(description) <= 6000),
  industry text,
  industries text[] not null default '{}',
  tags text[] not null default '{}',
  city text,
  locations text,
  team_size integer check (team_size >= 0),
  year_founded smallint check (year_founded between 1950 and 2100),
  batch text,
  stage text,
  status text not null check (status in ('active', 'inactive', 'acquired', 'public')),
  is_hiring boolean not null default false,
  open_jobs integer not null default 0 check (open_jobs >= 0),
  source_url text check (source_url ~ '^https://'),
  linkedin_url text check (linkedin_url ~ '^https://'),
  twitter_url text check (twitter_url ~ '^https://'),
  github_url text check (github_url ~ '^https://'),
  ats_provider text check (ats_provider in ('greenhouse', 'lever', 'ashby', 'none')),
  ats_slug text,
  ats_checked_at timestamptz,
  details_synced_at timestamptz,
  list_synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, source_id)
);
create index startups_active_hiring on public.startups (status, is_hiring desc, open_jobs desc);
create index startups_details_due on public.startups (details_synced_at nulls first) where status = 'active';
create index startups_search on public.startups using gin (to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(one_liner, '') || ' ' || coalesce(industry, '')));

create table public.startup_founders (
  id uuid primary key default gen_random_uuid(),
  startup_id uuid not null references public.startups (id) on delete cascade,
  source_id text not null check (char_length(source_id) <= 200),
  full_name text not null check (char_length(full_name) between 1 and 200),
  title text check (char_length(title) <= 200),
  bio text check (char_length(bio) <= 4000),
  avatar_url text check (avatar_url ~ '^https://'),
  linkedin_url text check (linkedin_url ~ '^https://'),
  twitter_url text check (twitter_url ~ '^https://'),
  is_active boolean not null default true,
  last_seen_at timestamptz not null default now(),
  unique (startup_id, source_id)
);
create index startup_founders_startup on public.startup_founders (startup_id) where is_active;

create table public.startup_jobs (
  id uuid primary key default gen_random_uuid(),
  startup_id uuid not null references public.startups (id) on delete cascade,
  source text not null check (source in ('yc', 'greenhouse', 'lever', 'ashby')),
  external_id text not null check (char_length(external_id) <= 200),
  title text not null check (char_length(title) between 1 and 300),
  role text,
  employment_type text,
  location text check (char_length(location) <= 300),
  remote boolean not null default false,
  salary text check (char_length(salary) <= 120),
  equity text check (char_length(equity) <= 120),
  min_experience text check (char_length(min_experience) <= 120),
  skills text[] not null default '{}',
  url text not null check (url ~ '^https://'),
  posted_at timestamptz,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  closed_at timestamptz,
  unique (startup_id, source, external_id)
);
create index startup_jobs_open on public.startup_jobs (startup_id) where closed_at is null;

create table public.sync_runs (
  id bigint generated always as identity primary key,
  job text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  outcome text check (outcome in ('ok', 'partial', 'failed')),
  stats jsonb not null default '{}'::jsonb,
  error text check (char_length(error) <= 1000)
);
create index sync_runs_recent on public.sync_runs (job, started_at desc);

alter table public.startups enable row level security;
alter table public.startup_founders enable row level security;
alter table public.startup_jobs enable row level security;
alter table public.sync_runs enable row level security;
revoke all on public.startups, public.startup_founders, public.startup_jobs, public.sync_runs from public, anon, authenticated;
grant select on public.startups, public.startup_founders, public.startup_jobs to authenticated;
grant select, insert, update, delete on public.startups, public.startup_founders, public.startup_jobs, public.sync_runs to service_role;
grant usage on sequence public.sync_runs_id_seq to service_role;

create policy "Students see active startups" on public.startups for select to authenticated using (status = 'active');
create policy "Students see current founders of active startups" on public.startup_founders for select to authenticated
  using (is_active and exists (select 1 from public.startups s where s.id = startup_id and s.status = 'active'));
create policy "Students see open roles at active startups" on public.startup_jobs for select to authenticated
  using (closed_at is null and exists (select 1 from public.startups s where s.id = startup_id and s.status = 'active'));

commit;
