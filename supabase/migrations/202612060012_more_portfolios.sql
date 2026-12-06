-- Stellaris Venture Partners joins Peak XV as a portfolio source.

begin;
alter table public.startups drop constraint startups_source_check;
alter table public.startups add constraint startups_source_check check (source in ('yc', 'peakxv', 'stellaris', 'curated'));
alter table public.source_pages drop constraint source_pages_source_check;
alter table public.source_pages add constraint source_pages_source_check check (source in ('peakxv', 'stellaris'));
alter table public.startup_founders drop constraint startup_founders_source_check;
alter table public.startup_founders add constraint startup_founders_source_check check (source in ('yc', 'peakxv', 'stellaris', 'site'));
commit;
