-- Founder-safe contact: how many different students may write to one founder
-- in a rolling window, and who asked not to be written to at all.
--
--   contact_limits       the two numbers, in one row; every check reads them from here.
--   contact_suppressions addresses and whole domains that must not be contacted.
--   contact_log          one row per student and founder once an email is sent.
--                        Deleting the outreach row does not free the spot.
--
-- Students never read these tables. They call contact_state(), which returns
-- counts and a date, never who the other students are or what they wrote.

begin;

create table public.contact_limits (
  id boolean primary key default true check (id),
  max_students integer not null check (max_students between 1 and 50),
  window_days integer not null check (window_days between 1 and 365)
);
insert into public.contact_limits (max_students, window_days) values (3, 30);

create table public.contact_suppressions (
  kind text not null check (kind in ('email', 'domain')),
  value text not null check (
    value = lower(value) and char_length(value) <= 254 and (
      (kind = 'email' and value ~ '^[a-z0-9][a-z0-9._%-]{0,63}@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$')
      or (kind = 'domain' and value ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$')
    )
  ),
  created_at timestamptz not null default now(),
  primary key (kind, value)
);

create table public.contact_log (
  founder_id uuid not null references public.startup_founders (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  contacted_at timestamptz not null default now(),
  primary key (founder_id, user_id)
);
create index contact_log_recent on public.contact_log (founder_id, contacted_at);

alter table public.contact_limits enable row level security;
alter table public.contact_suppressions enable row level security;
alter table public.contact_log enable row level security;
revoke all on public.contact_limits, public.contact_suppressions, public.contact_log from public, anon, authenticated;
grant select on public.contact_limits to anon, authenticated, service_role;
grant select, insert, delete on public.contact_suppressions to service_role;
grant select, insert, update, delete on public.contact_log to service_role;
create policy "Anyone can read the limits" on public.contact_limits for select to anon, authenticated using (true);

insert into public.contact_log (founder_id, user_id, contacted_at)
select o.founder_id, o.user_id, coalesce(o.test_sent_at, o.updated_at) from public.outreach o where o.stage <> 'draft'
on conflict do nothing;

/* Suppression -------------------------------------------------------------- */

-- True when any address we hold for the founder, or its domain (or a parent domain),
-- or the company's own domain, is on the list.
create function public.contact_suppressed(p_founder_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.contact_suppressions s
    where (s.kind = 'email' and exists (select 1 from public.founder_emails e where e.founder_id = p_founder_id and e.email = s.value))
       or (s.kind = 'domain' and exists (
         select 1 from (
           select split_part(e.email, '@', 2) as d from public.founder_emails e where e.founder_id = p_founder_id
           union
           select regexp_replace(st.domain, '^www\.', '') from public.startup_founders f join public.startups st on st.id = f.startup_id where f.id = p_founder_id and st.domain is not null
         ) found
         where found.d = s.value or right(found.d, char_length(s.value) + 1) = '.' || s.value
       ))
  )
$$;

/* Counts ------------------------------------------------------------------- */

create function public.contact_state_for(p_user uuid, p_founder_ids uuid[])
returns table (founder_id uuid, suppressed boolean, students integer, max_students integer, window_days integer, mine boolean, opens_at timestamptz, others integer)
language sql
stable
security definer
set search_path = ''
as $$
  with cfg as (select l.max_students, l.window_days from public.contact_limits l),
  recent as (
    select c.founder_id, c.user_id, c.contacted_at,
      row_number() over (partition by c.founder_id order by c.contacted_at) as rn,
      count(*) over (partition by c.founder_id) as n
    from public.contact_log c cross join cfg
    where c.founder_id = any (p_founder_ids) and c.contacted_at > now() - make_interval(days => cfg.window_days)
  )
  select f.id, public.contact_suppressed(f.id), count(r.user_id)::integer, cfg.max_students, cfg.window_days,
    coalesce(bool_or(r.user_id = p_user), false),
    -- A spot opens when enough of the oldest contacts leave the window to get below the limit.
    max(r.contacted_at) filter (where r.rn = r.n - cfg.max_students + 1) + make_interval(days => cfg.window_days),
    (select count(*)::integer from public.startup_founders o where o.startup_id = f.startup_id and o.id <> f.id and o.is_active)
  from public.startup_founders f
  cross join cfg
  left join recent r on r.founder_id = f.id
  where f.id = any (p_founder_ids[1:200])
  group by f.id, f.startup_id, cfg.max_students, cfg.window_days
$$;

create function public.contact_state(p_founder_ids uuid[])
returns table (founder_id uuid, suppressed boolean, students integer, max_students integer, window_days integer, mine boolean, opens_at timestamptz, others integer)
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.contact_state_for((select auth.uid()), p_founder_ids)
$$;

create function public.contact_summary()
returns table (emails integer, domains integer, founders_suppressed integer, founders_at_limit integer, founders_contacted integer, max_students integer, window_days integer)
language sql
stable
security definer
set search_path = ''
as $$
  with cfg as (select l.max_students, l.window_days from public.contact_limits l),
  per_founder as (
    select c.founder_id, count(*) as n from public.contact_log c cross join cfg
    where c.contacted_at > now() - make_interval(days => cfg.window_days) group by c.founder_id
  )
  select
    (select count(*)::integer from public.contact_suppressions where kind = 'email'),
    (select count(*)::integer from public.contact_suppressions where kind = 'domain'),
    (select count(*)::integer from public.startup_founders f where f.is_active and public.contact_suppressed(f.id)),
    (select count(*)::integer from per_founder p cross join cfg where p.n >= cfg.max_students),
    (select count(*)::integer from per_founder),
    cfg.max_students, cfg.window_days
  from cfg
$$;

revoke all on function public.contact_suppressed(uuid), public.contact_state_for(uuid, uuid[]), public.contact_state(uuid[]), public.contact_summary() from public, anon, authenticated;
grant execute on function public.contact_suppressed(uuid), public.contact_state_for(uuid, uuid[]) to service_role;
grant execute on function public.contact_state(uuid[]), public.contact_summary() to authenticated, service_role;

/* The rule itself, whichever way outreach is written ------------------------ */

-- Runs for every new outreach row and whenever a draft is marked sent, for the
-- server and the browser alike. The lock makes two students racing for the
-- last spot take turns.
create function public.outreach_contact_gate() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s record;
begin
  if tg_op = 'UPDATE' and not (old.stage = 'draft' and new.stage <> 'draft') then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.founder_id::text, 0));
  select * into s from public.contact_state_for(new.user_id, array[new.founder_id]);
  if s.suppressed then
    raise exception 'This founder asked not to be contacted.' using errcode = 'P0001', hint = 'opted_out';
  end if;
  if not s.mine and s.students >= s.max_students then
    raise exception 'This founder has already heard from as many students as we allow.' using errcode = 'P0001', hint = 'at_limit';
  end if;
  if new.stage <> 'draft' then
    insert into public.contact_log (founder_id, user_id) values (new.founder_id, new.user_id)
    on conflict (founder_id, user_id) do update set contacted_at = now()
      where public.contact_log.contacted_at <= now() - make_interval(days => s.window_days);
  end if;
  return new;
end;
$$;
create trigger outreach_contact_gate before insert or update of stage on public.outreach for each row execute function public.outreach_contact_gate();

commit;
