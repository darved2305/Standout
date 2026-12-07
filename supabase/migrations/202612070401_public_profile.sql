-- Public profile: a page a founder can open from a link in the student's email.
--
-- Off by default. A student changes it only through set_public_profile(), which
-- takes the user from the verified token. The public edge function reads with the
-- service role and returns only the sections the student turned on. View counts
-- are one number per student per day: no visitor, address or device is stored.

begin;

-- Mirrors reservedHandles and handleProblem() in supabase/functions/_shared/profile/handle.ts.
create function public.public_handle_ok(h text) returns boolean
language sql immutable parallel safe
set search_path = ''
as $$
  select h ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(h) between 3 and 30 and h <> all (array[
    'about', 'admin', 'administrator', 'api', 'app', 'assets', 'auth', 'blog', 'contact', 'dashboard', 'data', 'discover',
    'email', 'film', 'forgot-password', 'founders', 'help', 'home', 'jobs', 'login', 'logout', 'mail', 'me', 'null',
    'official', 'onboarding', 'p', 'people', 'pipeline', 'preview', 'pricing', 'privacy', 'profile', 'public', 'root',
    'security', 'settings', 'signup', 'standout', 'startups', 'static', 'status', 'support', 'team', 'terms', 'undefined',
    'user', 'users', 'www'
  ])
$$;

create table public.public_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  handle text not null unique check (public.public_handle_ok(handle)),
  enabled boolean not null default false,
  sections text[] not null default '{}' check (sections <@ array['education', 'experience', 'projects', 'skills', 'links']),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.public_profiles enable row level security;
revoke all on public.public_profiles from public, anon, authenticated;
grant select on public.public_profiles to authenticated;
grant select on public.public_profiles to service_role;
create policy "Students read their own public profile settings"
  on public.public_profiles for select to authenticated
  using (user_id = (select auth.uid()));

create table public.profile_views (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  views integer not null default 0 check (views >= 0),
  primary key (user_id, day)
);

alter table public.profile_views enable row level security;
revoke all on public.profile_views from public, anon, authenticated;
grant select on public.profile_views to authenticated;
grant select, insert, update on public.profile_views to service_role;
create policy "Students read their own view counts"
  on public.profile_views for select to authenticated
  using (user_id = (select auth.uid()));

create function public.set_public_profile(p_enabled boolean, p_handle text, p_sections text[])
returns public.public_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_sections text[];
  v_row public.public_profiles;
begin
  if v_user_id is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then
    raise exception 'Sign in to share your profile' using errcode = '42501';
  end if;
  if p_enabled is null or p_handle is null or p_sections is null or array_position(p_sections, null) is not null then
    raise exception 'Invalid public profile' using errcode = '22023';
  end if;
  if not public.public_handle_ok(p_handle) then
    raise exception 'Choose another handle' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct s order by s), '{}') into v_sections from unnest(p_sections) as s;
  if not v_sections <@ array['education', 'experience', 'projects', 'skills', 'links'] then
    raise exception 'Unknown section' using errcode = '22023';
  end if;
  if p_enabled and not exists (select 1 from public.candidate_profiles where user_id = v_user_id and completed_at is not null) then
    raise exception 'Finish your profile first' using errcode = '22023';
  end if;

  insert into public.public_profiles as p (user_id, handle, enabled, sections)
  values (v_user_id, p_handle, p_enabled, v_sections)
  on conflict (user_id) do update set handle = excluded.handle, enabled = excluded.enabled, sections = excluded.sections, updated_at = now()
  returning p.* into v_row;
  return v_row;
exception when unique_violation then
  raise exception 'That handle is taken' using errcode = '23505';
end;
$$;

-- True when the handle is valid and nobody else holds it. For the signed-in student's form only.
create function public.public_handle_available(p_handle text) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select auth.uid() is not null and public.public_handle_ok(p_handle)
    and not exists (select 1 from public.public_profiles where handle = p_handle and user_id <> auth.uid())
$$;

create function public.profile_view_hit(p_user_id uuid) returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.profile_views as v (user_id, day, views)
  values (p_user_id, (now() at time zone 'Asia/Kolkata')::date, 1)
  on conflict (user_id, day) do update set views = v.views + 1
$$;

revoke all on function public.public_handle_ok(text) from public, anon;
grant execute on function public.public_handle_ok(text) to authenticated, service_role;
revoke all on function public.set_public_profile(boolean, text, text[]), public.public_handle_available(text), public.profile_view_hit(uuid) from public, anon, authenticated;
grant execute on function public.set_public_profile(boolean, text, text[]), public.public_handle_available(text) to authenticated;
grant execute on function public.profile_view_hit(uuid) to service_role;

commit;
