-- Call prep: one brief per outreach and the student's practice calls. Only the
-- server writes them, so a brief or a piece of feedback is always one that
-- passed the checks against the real founder, company and resume.

begin;

create table public.call_briefs (
  outreach_id uuid primary key references public.outreach (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  brief jsonb not null check (jsonb_typeof(brief) = 'object'),
  reply_text text check (char_length(reply_text) <= 8000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.call_practice (
  id uuid primary key default gen_random_uuid(),
  outreach_id uuid not null references public.outreach (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'done')),
  plan jsonb not null check (jsonb_typeof(plan) = 'array' and jsonb_array_length(plan) between 1 and 5),
  turns jsonb not null default '[]'::jsonb check (jsonb_typeof(turns) = 'array' and jsonb_array_length(turns) <= 5),
  summary jsonb check (summary is null or jsonb_typeof(summary) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index call_practice_outreach on public.call_practice (outreach_id, created_at desc);
create index call_practice_user_done on public.call_practice (user_id) where status = 'done';

create function public.call_touch() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger call_briefs_touch before update on public.call_briefs for each row execute function public.call_touch();
create trigger call_practice_touch before update on public.call_practice for each row execute function public.call_touch();

alter table public.call_briefs enable row level security;
alter table public.call_practice enable row level security;
revoke all on public.call_briefs, public.call_practice from public, anon, authenticated;
grant select, delete on public.call_briefs, public.call_practice to authenticated;
grant select, insert, update, delete on public.call_briefs, public.call_practice to service_role;

create policy "Students read their own briefs" on public.call_briefs for select to authenticated using (user_id = (select auth.uid()));
create policy "Students delete their own briefs" on public.call_briefs for delete to authenticated using (user_id = (select auth.uid()));
create policy "Students read their own practice calls" on public.call_practice for select to authenticated using (user_id = (select auth.uid()));
create policy "Students delete their own practice calls" on public.call_practice for delete to authenticated using (user_id = (select auth.uid()));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.call_practice;
  end if;
exception when duplicate_object then null;
end
$$;

commit;
