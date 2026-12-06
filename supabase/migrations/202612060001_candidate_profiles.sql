begin;

create table public.candidate_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  opportunities text[] not null default '{}' check (
    cardinality(opportunities) <= 3
    and opportunities <@ array['internship', 'first_role', 'part_time', 'research', 'exploring']
    and (not ('exploring' = any(opportunities)) or cardinality(opportunities) = 1)
  ),
  interests text[] not null default '{}' check (
    interests <@ array['engineering', 'design', 'product', 'data', 'growth', 'business', 'research', 'operations']
    and cardinality(interests) <= 8
  ),
  direction text not null default '' check (char_length(direction) <= 120),
  education_stage text check (education_stage in (
    'school', 'undergraduate', 'postgraduate', 'vocational', 'independent', 'recent_graduate', 'other'
  )),
  background text not null default '' check (char_length(background) <= 1000),
  next_step smallint not null default 1 check (next_step between 1 and 3),
  completed_at timestamptz,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (next_step = 1 or cardinality(opportunities) > 0),
  check (next_step < 3 or char_length(display_name) > 0),
  check (completed_at is null or next_step = 3)
);

alter table public.candidate_profiles enable row level security;
revoke all on public.candidate_profiles from public, anon, authenticated;
grant select on public.candidate_profiles to authenticated;

create policy "Candidates read their own profile"
  on public.candidate_profiles for select to authenticated
  using (user_id = (select auth.uid()));

-- A single authenticated RPC owns the transition and column validation rules.
-- Use an empty search path and always derive the row ID from the verified JWT.
create function public.save_candidate_profile_step(
  p_step integer,
  p_expected_revision integer,
  p_values jsonb
) returns public.candidate_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_profile public.candidate_profiles;
  v_opportunities text[];
  v_interests text[];
  v_display_name text;
  v_stage text;
begin
  if v_user_id is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then
    raise exception 'Sign in to update your profile' using errcode = '42501';
  end if;
  if p_step is null or p_step not between 1 and 3 or p_expected_revision is null
    or jsonb_typeof(p_values) is distinct from 'object' then
    raise exception 'Invalid profile step' using errcode = '22023';
  end if;

  if p_step = 1 and p_expected_revision = 0 then
    insert into public.candidate_profiles (user_id)
    values (v_user_id)
    on conflict (user_id) do nothing;
  end if;

  select * into v_profile from public.candidate_profiles
    where user_id = v_user_id for update;

  if not found or v_profile.revision <> p_expected_revision then
    raise exception 'Profile has changed' using errcode = '40001';
  end if;
  if p_step > v_profile.next_step then
    raise exception 'Complete the earlier steps first' using errcode = '22023';
  end if;

  if p_step = 1 then
    if jsonb_typeof(p_values->'opportunities') is distinct from 'array'
      or jsonb_typeof(p_values->'interests') is distinct from 'array'
      or jsonb_typeof(p_values->'direction') is distinct from 'string'
      or jsonb_array_length(p_values->'opportunities') not between 1 and 3
      or jsonb_array_length(p_values->'interests') > 8 then
      raise exception 'Invalid profile preferences' using errcode = '22023';
    end if;

    select array(select distinct x from jsonb_array_elements_text(p_values->'opportunities') as x order by x)
      into v_opportunities;
    select array(select distinct x from jsonb_array_elements_text(p_values->'interests') as x order by x)
      into v_interests;
    if array_position(v_opportunities, null) is not null or array_position(v_interests, null) is not null then
      raise exception 'Invalid profile preferences' using errcode = '22023';
    end if;
    v_profile.opportunities := v_opportunities;
    v_profile.interests := v_interests;
    v_profile.direction := btrim(p_values->>'direction');
  elsif p_step = 2 then
    if jsonb_typeof(p_values->'display_name') is distinct from 'string'
      or jsonb_typeof(p_values->'background') is distinct from 'string'
      or jsonb_typeof(p_values->'education_stage') is null
      or jsonb_typeof(p_values->'education_stage') not in ('string', 'null') then
      raise exception 'Invalid profile background' using errcode = '22023';
    end if;
    v_display_name := btrim(p_values->>'display_name');
    v_stage := p_values->>'education_stage';
    if v_display_name = '' then
      raise exception 'Enter a name' using errcode = '22023';
    end if;
    v_profile.display_name := v_display_name;
    v_profile.education_stage := v_stage;
    v_profile.background := btrim(p_values->>'background');
  else
    if v_profile.completed_at is not null then
      return v_profile;
    end if;
    v_profile.completed_at := now();
  end if;

  update public.candidate_profiles as profile set
    display_name = v_profile.display_name,
    opportunities = v_profile.opportunities,
    interests = v_profile.interests,
    direction = v_profile.direction,
    education_stage = v_profile.education_stage,
    background = v_profile.background,
    next_step = greatest(v_profile.next_step, least(p_step + 1, 3)),
    completed_at = v_profile.completed_at,
    revision = v_profile.revision + 1,
    updated_at = now()
  where profile.user_id = v_user_id
  returning profile.* into v_profile;

  return v_profile;
end;
$$;

revoke all on function public.save_candidate_profile_step(integer, integer, jsonb) from public, anon, authenticated;
grant execute on function public.save_candidate_profile_step(integer, integer, jsonb) to authenticated;

commit;
