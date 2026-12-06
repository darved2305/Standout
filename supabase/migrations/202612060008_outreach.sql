-- A student's outreach to one founder: the draft, what happened to it, and
-- what to do next. Students can write their own subject, body and notes; the
-- recipient, the evidence behind the draft and every "sent" mark are written
-- by the server only, so the test-send rule can't be bypassed from the browser.

begin;

create table public.outreach (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  startup_id uuid not null references public.startups (id) on delete cascade,
  founder_id uuid not null references public.startup_founders (id) on delete cascade,
  job_id uuid references public.startup_jobs (id) on delete set null,
  stage text not null default 'draft' check (stage in ('draft', 'sent', 'replied', 'call', 'won', 'closed')),
  subject text not null default '' check (char_length(subject) <= 200 and subject !~ '[\r\n]'),
  body text not null default '' check (char_length(body) <= 4000),
  facts jsonb not null default '[]'::jsonb check (jsonb_typeof(facts) = 'array' and jsonb_array_length(facts) <= 40),
  drafted_by text check (drafted_by in ('model', 'template')),
  to_email text check (char_length(to_email) <= 254),
  to_status text check (to_status in ('verified', 'likely', 'risky', 'unknown', 'invalid')),
  test_sent_at timestamptz,
  test_send_count integer not null default 0 check (test_send_count >= 0),
  provider_message_id text,
  reply_text text check (char_length(reply_text) <= 8000),
  next_action text check (char_length(next_action) <= 300),
  next_action_due date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, founder_id)
);
create index outreach_user_stage on public.outreach (user_id, stage, updated_at desc);

create function public.outreach_guard() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.startup_founders f where f.id = new.founder_id and f.startup_id = new.startup_id) then
      raise exception 'That founder does not work at that startup' using errcode = '23503';
    end if;
    if new.job_id is not null and not exists (select 1 from public.startup_jobs j where j.id = new.job_id and j.startup_id = new.startup_id) then
      raise exception 'That role is not at that startup' using errcode = '23503';
    end if;
    if auth.role() <> 'service_role' and new.stage <> 'draft' then
      raise exception 'New outreach starts as a draft' using errcode = '42501';
    end if;
    return new;
  end if;

  new.updated_at := now();
  if auth.role() <> 'service_role' then
    -- Only the server marks something sent, and a draft has to be sent before it moves on.
    if new.stage is distinct from old.stage and (new.stage = 'sent' or old.stage = 'draft') then
      raise exception 'Send the draft first' using errcode = '42501';
    end if;
    if old.stage <> 'draft' and (new.subject is distinct from old.subject or new.body is distinct from old.body) then
      raise exception 'A sent email can no longer be edited' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create trigger outreach_guard before insert or update on public.outreach for each row execute function public.outreach_guard();

alter table public.outreach enable row level security;
revoke all on public.outreach from public, anon, authenticated;
grant select, delete on public.outreach to authenticated;
grant insert (startup_id, founder_id, job_id, subject, body) on public.outreach to authenticated;
grant update (subject, body, job_id, stage, reply_text, next_action, next_action_due) on public.outreach to authenticated;
grant select, insert, update, delete on public.outreach to service_role;

create policy "Students read their own outreach" on public.outreach for select to authenticated using (user_id = (select auth.uid()));
create policy "Students start their own outreach" on public.outreach for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Students change their own outreach" on public.outreach for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Students delete their own outreach" on public.outreach for delete to authenticated using (user_id = (select auth.uid()));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.outreach;
  end if;
exception when duplicate_object then null;
end
$$;

commit;
