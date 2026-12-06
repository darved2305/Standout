-- More company sources (Peak XV's portfolio so far), who backs each company,
-- and a record of which source pages were read so each run can pick up where
-- the last one stopped.

begin;

alter table public.startups drop constraint startups_source_check;
alter table public.startups add constraint startups_source_check check (source in ('yc', 'peakxv', 'curated'));
alter table public.startups drop constraint startups_ats_provider_check;
alter table public.startups add constraint startups_ats_provider_check check (ats_provider in ('greenhouse', 'lever', 'ashby', 'smartrecruiters', 'none'));
alter table public.startup_jobs drop constraint startup_jobs_source_check;
alter table public.startup_jobs add constraint startup_jobs_source_check check (source in ('yc', 'greenhouse', 'lever', 'ashby', 'smartrecruiters'));

alter table public.startups add column backers text[] not null default '{}';
update public.startups set backers = array['Y Combinator'] where source = 'yc';

create function public.startups_backers() returns trigger language plpgsql as $$
begin
  if new.source = 'yc' and not ('Y Combinator' = any(new.backers)) then new.backers := array_append(new.backers, 'Y Combinator'); end if;
  return new;
end;
$$;
create trigger startups_backers before insert on public.startups for each row execute function public.startups_backers();

create table public.source_pages (
  source text not null check (source in ('peakxv')),
  key text not null check (char_length(key) <= 200),
  outcome text not null check (outcome in ('ok', 'not_india', 'unreadable', 'failed')),
  fetched_at timestamptz not null default now(),
  primary key (source, key)
);
alter table public.source_pages enable row level security;
revoke all on public.source_pages from public, anon, authenticated;
grant select, insert, update, delete on public.source_pages to service_role;

commit;
