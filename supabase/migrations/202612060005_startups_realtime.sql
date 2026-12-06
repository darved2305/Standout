-- Open pages follow the sync as it happens: new roles and companies appear
-- without a refresh. Row-level security still decides who receives a change.

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.startups, public.startup_jobs, public.startup_founders;
  end if;
exception when duplicate_object then null;
end
$$;
