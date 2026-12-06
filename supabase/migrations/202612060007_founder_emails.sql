-- Founder email findings. Each founder keeps every address we tried and the
-- evidence for it; one is marked best and is the only one students can see.
-- Written by supabase/pipeline/emails.ts with the secret key, never by the app.

begin;

create table public.email_domains (
  domain text primary key check (domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  has_mx boolean not null,
  mx_hosts text[] not null default '{}',
  provider text not null check (provider in ('google', 'microsoft', 'zoho', 'gateway', 'other', 'none')),
  catch_all boolean,
  smtp_reachable boolean,
  published jsonb not null default '[]'::jsonb,
  pattern text,
  pages_read integer not null default 0,
  checked_at timestamptz not null default now()
);

create table public.founder_emails (
  id uuid primary key default gen_random_uuid(),
  founder_id uuid not null references public.startup_founders (id) on delete cascade,
  email text not null check (email = lower(email) and email ~ '^[a-z0-9][a-z0-9._-]{0,63}@[a-z0-9.-]+\.[a-z]{2,}$'),
  status text not null check (status in ('verified', 'likely', 'risky', 'unknown', 'invalid')),
  confidence numeric(3, 2) not null check (confidence between 0 and 1),
  method text not null check (method in ('published', 'smtp', 'pattern', 'dns')),
  pattern text,
  evidence_url text check (evidence_url ~ '^https://'),
  rcpt text check (rcpt in ('accepted', 'rejected', 'blocked', 'temporary')),
  is_best boolean not null default false,
  checked_at timestamptz not null default now(),
  unique (founder_id, email)
);
create unique index founder_emails_one_best on public.founder_emails (founder_id) where is_best;
create index founder_emails_status on public.founder_emails (status) where is_best;

alter table public.email_domains enable row level security;
alter table public.founder_emails enable row level security;
revoke all on public.email_domains, public.founder_emails from public, anon, authenticated;
grant select on public.founder_emails to authenticated;
grant select, insert, update, delete on public.email_domains, public.founder_emails to service_role;

create policy "Students see the best address for current founders" on public.founder_emails for select to authenticated
  using (is_best and exists (select 1 from public.startup_founders f where f.id = founder_id and f.is_active));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.founder_emails;
  end if;
exception when duplicate_object then null;
end
$$;

commit;
