-- Where each founder came from, with the words that show it, and when each
-- company's own site was last read for its team.

alter table public.startup_founders
  add column source text not null default 'yc' check (source in ('yc', 'peakxv', 'site')),
  add column evidence text check (char_length(evidence) <= 400),
  add column evidence_url text check (evidence_url ~ '^https://');
update public.startup_founders set source = 'peakxv' where source_id like 'peakxv:%';

alter table public.startups add column team_checked_at timestamptz;
create index startups_team_due on public.startups (team_checked_at nulls first) where status = 'active' and domain is not null;
