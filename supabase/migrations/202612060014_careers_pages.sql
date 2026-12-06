-- Open roles read from a company's own careers page, for companies whose
-- hiring system has no public feed.

alter table public.startup_jobs drop constraint startup_jobs_source_check;
alter table public.startup_jobs add constraint startup_jobs_source_check check (source in ('yc', 'greenhouse', 'lever', 'ashby', 'smartrecruiters', 'careers'));
alter table public.startups add column careers_checked_at timestamptz;
create index startups_careers_due on public.startups (careers_checked_at nulls first) where status = 'active' and domain is not null;
