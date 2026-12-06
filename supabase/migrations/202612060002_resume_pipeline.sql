-- Resume upload, parsing, rate limits and model usage.
--
-- Ownership rules:
--   * Students read their own rows through row-level security.
--   * Pipeline state (documents, budgets, the model call log) is written only by
--     the server, through functions granted to service_role. A signed-in user
--     cannot mark a document as parsed or change another user's data.
--   * Profile changes go through save_candidate_profile_step(), which derives
--     the user from the verified token.

begin;

/* A small JSON shape checker so malformed resumes can never be stored. ---- */

create function public.json_conforms(v jsonb, s jsonb) returns boolean
language plpgsql immutable parallel safe
set search_path = ''
as $$
declare
  t text := s->>'t';
  k text;
  item jsonb;
  n numeric;
begin
  if v is null or jsonb_typeof(v) = 'null' then
    return t like '%?';
  end if;
  t := rtrim(t, '?');
  if t = 'string' then
    return jsonb_typeof(v) = 'string'
      and char_length(v #>> '{}') between coalesce((s->>'min')::int, 1) and coalesce((s->>'max')::int, 2000);
  elsif t = 'int' then
    if jsonb_typeof(v) <> 'number' then return false; end if;
    n := (v #>> '{}')::numeric;
    return n = trunc(n) and n between coalesce((s->>'min')::numeric, -2147483648) and coalesce((s->>'max')::numeric, 2147483647);
  elsif t = 'bool' then
    return jsonb_typeof(v) = 'boolean';
  elsif t = 'enum' then
    return jsonb_typeof(v) = 'string' and (s->'of') ? (v #>> '{}');
  elsif t = 'array' then
    if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > (s->>'max')::int then return false; end if;
    for item in select value from jsonb_array_elements(v) loop
      if not public.json_conforms(item, s->'items') then return false; end if;
    end loop;
    return true;
  elsif t = 'object' then
    if jsonb_typeof(v) <> 'object' then return false; end if;
    -- Exactly the declared keys: nothing missing, nothing extra.
    if exists (select 1 from jsonb_object_keys(v) as key where not (s->'props') ? key) then return false; end if;
    for k in select jsonb_object_keys(s->'props') loop
      if not v ? k or not public.json_conforms(v->k, s->'props'->k) then return false; end if;
    end loop;
    return true;
  end if;
  return false;
end;
$$;

-- Mirrors the Resume type in supabase/functions/_shared/resume/schema.ts.
create function public.resume_shape() returns jsonb
language sql immutable parallel safe
set search_path = ''
as $$
  with parts as (
    select
      '{"t":"string","max":64}'::jsonb as id,
      '{"t":"string?","max":600}'::jsonb as txt,
      '{"t":"array","max":20,"items":{"t":"string","max":600}}'::jsonb as lines,
      jsonb_build_object('t', 'object?', 'props', jsonb_build_object(
        'text', '{"t":"string","max":60}'::jsonb,
        'year', '{"t":"int?","min":0,"max":9999}'::jsonb,
        'month', '{"t":"int?","min":1,"max":12}'::jsonb,
        'present', '{"t":"bool"}'::jsonb,
        'issue', '{"t":"enum?","of":["unreadable","invalid_month","invalid_day","implausible_year","in_future","end_before_start"]}'::jsonb
      )) as d
  )
  select jsonb_build_object('t', 'object', 'props', jsonb_build_object(
    'schema_version', '{"t":"int","min":1,"max":1}'::jsonb,
    'basics', jsonb_build_object('t', 'object', 'props', jsonb_build_object(
      'name', '{"t":"string?","max":120}'::jsonb,
      'headline', txt,
      'email', '{"t":"string?","max":254}'::jsonb,
      'phone', '{"t":"string?","max":40}'::jsonb,
      'location', '{"t":"string?","max":160}'::jsonb,
      'summary', '{"t":"string?","max":2000}'::jsonb,
      'links', jsonb_build_object('t', 'array', 'max', 20, 'items', jsonb_build_object('t', 'object', 'props', jsonb_build_object(
        'id', id, 'label', '{"t":"string?","max":60}'::jsonb, 'url', '{"t":"string","max":600}'::jsonb,
        'kind', '{"t":"enum","of":["linkedin","github","gitlab","portfolio","leetcode","codeforces","codechef","hackerrank","kaggle","behance","dribbble","medium","x","scholar","other"]}'::jsonb
      )))
    )),
    'education', jsonb_build_object('t', 'array', 'max', 12, 'items', jsonb_build_object('t', 'object', 'props', jsonb_build_object(
      'id', id, 'start', d, 'end', d, 'institution', txt, 'degree', txt, 'field', txt,
      'grade', '{"t":"string?","max":80}'::jsonb, 'location', '{"t":"string?","max":160}'::jsonb, 'details', lines
    ))),
    'experience', jsonb_build_object('t', 'array', 'max', 30, 'items', jsonb_build_object('t', 'object', 'props', jsonb_build_object(
      'id', id, 'start', d, 'end', d, 'organization', txt, 'title', txt,
      'employment_type', '{"t":"enum","of":["internship","full_time","part_time","contract","freelance","apprenticeship","research","other"]}'::jsonb,
      'location', '{"t":"string?","max":160}'::jsonb, 'highlights', lines
    ))),
    'projects', jsonb_build_object('t', 'array', 'max', 40, 'items', jsonb_build_object('t', 'object', 'props', jsonb_build_object(
      'id', id, 'start', d, 'end', d, 'name', txt, 'role', txt, 'url', txt,
      'technologies', '{"t":"array","max":40,"items":{"t":"string","max":80}}'::jsonb, 'highlights', lines
    ))),
    'activities', jsonb_build_object('t', 'array', 'max', 30, 'items', jsonb_build_object('t', 'object', 'props', jsonb_build_object(
      'id', id, 'start', d, 'end', d, 'organization', txt, 'role', txt,
      'kind', '{"t":"enum","of":["leadership","volunteering","club","event","other"]}'::jsonb, 'highlights', lines
    ))),
    'achievements', jsonb_build_object('t', 'array', 'max', 40, 'items', jsonb_build_object('t', 'object', 'props', jsonb_build_object(
      'id', id, 'title', txt, 'issuer', txt, 'date', d, 'details', '{"t":"string?","max":2000}'::jsonb
    ))),
    'certifications', jsonb_build_object('t', 'array', 'max', 40, 'items', jsonb_build_object('t', 'object', 'props', jsonb_build_object(
      'id', id, 'name', txt, 'issuer', txt, 'date', d, 'url', txt
    ))),
    'publications', jsonb_build_object('t', 'array', 'max', 30, 'items', jsonb_build_object('t', 'object', 'props', jsonb_build_object(
      'id', id, 'title', txt, 'venue', txt, 'date', d, 'url', txt
    ))),
    'skills', jsonb_build_object('t', 'array', 'max', 20, 'items', jsonb_build_object('t', 'object', 'props', jsonb_build_object(
      'id', id, 'category', '{"t":"string?","max":80}'::jsonb, 'items', '{"t":"array","max":80,"items":{"t":"string","max":80}}'::jsonb
    ))),
    'languages', jsonb_build_object('t', 'array', 'max', 20, 'items', jsonb_build_object('t', 'object', 'props', jsonb_build_object(
      'id', id, 'language', '{"t":"string","max":60}'::jsonb, 'proficiency', '{"t":"string?","max":80}'::jsonb
    ))),
    'interests', '{"t":"array","max":40,"items":{"t":"string","max":120}}'::jsonb,
    'other', jsonb_build_object('t', 'array', 'max', 20, 'items', jsonb_build_object('t', 'object', 'props', jsonb_build_object(
      'id', id, 'heading', '{"t":"string?","max":120}'::jsonb, 'items', '{"t":"array","max":60,"items":{"t":"string","max":600}}'::jsonb
    )))
  ))
  from parts
$$;

create function public.resume_conforms(r jsonb) returns boolean
language sql immutable parallel safe
set search_path = ''
as $$ select r is null or (pg_column_size(r) <= 262144 and public.json_conforms(r, public.resume_shape())) $$;

revoke all on function public.json_conforms(jsonb, jsonb), public.resume_shape(), public.resume_conforms(jsonb) from public, anon;
grant execute on function public.json_conforms(jsonb, jsonb), public.resume_shape(), public.resume_conforms(jsonb) to authenticated, service_role;

/* Uploaded resumes and their parse results -------------------------------- */

create table public.resume_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  source text not null check (source in ('upload', 'paste')),
  file_name text check (char_length(file_name) <= 255),
  mime_type text check (mime_type in (
    'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/png', 'image/jpeg', 'image/webp', 'text/plain'
  )),
  byte_size integer check (byte_size between 1 and 10485760),
  page_count smallint check (page_count between 0 and 50),
  storage_path text check (storage_path is null or storage_path like user_id::text || '/%'),
  text_chars integer not null default 0 check (text_chars between 0 and 100000),
  status text not null default 'parsing' check (status in ('parsing', 'parsed', 'failed')),
  attempts smallint not null default 1 check (attempts between 1 and 100),
  parser_version text not null,
  method text check (method in ('model', 'vision', 'rules')),
  model text,
  resume jsonb check (public.resume_conforms(resume)),
  report jsonb check (report is null or (jsonb_typeof(report) = 'object' and pg_column_size(report) <= 131072)),
  timings jsonb check (timings is null or jsonb_typeof(timings) = 'object'),
  error_code text check (char_length(error_code) <= 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  parsed_at timestamptz,
  unique (user_id, sha256),
  check (status <> 'parsed' or (resume is not null and report is not null and parsed_at is not null)),
  check (status <> 'failed' or error_code is not null)
);
create index resume_documents_user_created on public.resume_documents (user_id, created_at desc);

alter table public.resume_documents enable row level security;
revoke all on public.resume_documents from public, anon, authenticated;
grant select on public.resume_documents to authenticated;
grant select, insert, update, delete on public.resume_documents to service_role;
create policy "Students read their own resume documents"
  on public.resume_documents for select to authenticated
  using (user_id = (select auth.uid()));

/* Profiles carry the confirmed resume ------------------------------------- */

alter table public.candidate_profiles
  add column resume jsonb check (public.resume_conforms(resume)),
  add column resume_document_id uuid references public.resume_documents (id) on delete set null;
create index candidate_profiles_resume_document on public.candidate_profiles (resume_document_id);

-- Steps are now Resume (1), Profile (2) and Goals (3). Goals are required before completion, not at step 1.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.candidate_profiles'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%next_step = 1%cardinality(opportunities)%'
  loop
    execute format('alter table public.candidate_profiles drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.candidate_profiles
  add constraint candidate_profiles_goals_before_completion check (completed_at is null or cardinality(opportunities) > 0);

drop function public.save_candidate_profile_step(integer, integer, jsonb);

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
  v_document public.resume_documents;
  v_document_id uuid;
  v_opportunities text[];
  v_interests text[];
  v_display_name text;
begin
  if v_user_id is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then
    raise exception 'Sign in to update your profile' using errcode = '42501';
  end if;
  if p_step is null or p_step not between 1 and 3 or p_expected_revision is null
    or jsonb_typeof(p_values) is distinct from 'object' then
    raise exception 'Invalid profile step' using errcode = '22023';
  end if;

  if p_step = 1 and p_expected_revision = 0 then
    insert into public.candidate_profiles (user_id) values (v_user_id) on conflict (user_id) do nothing;
  end if;

  select * into v_profile from public.candidate_profiles where user_id = v_user_id for update;
  if not found or v_profile.revision <> p_expected_revision then
    raise exception 'Profile has changed' using errcode = '40001';
  end if;
  if p_step > v_profile.next_step then
    raise exception 'Complete the earlier steps first' using errcode = '22023';
  end if;

  if p_step = 1 then
    -- Resume: a parsed document of this user, or null when the student has no resume yet.
    if not p_values ? 'resume_document_id' or jsonb_typeof(p_values->'resume_document_id') not in ('string', 'null') then
      raise exception 'Invalid resume choice' using errcode = '22023';
    end if;
    begin
      v_document_id := nullif(p_values->>'resume_document_id', '')::uuid;
    exception when invalid_text_representation then
      raise exception 'Invalid resume choice' using errcode = '22023';
    end;
    if v_document_id is not null then
      select * into v_document from public.resume_documents where id = v_document_id and user_id = v_user_id;
      if not found or v_document.status <> 'parsed' then
        raise exception 'Resume is not ready' using errcode = '22023';
      end if;
      -- A new upload replaces the profile's resume. Re-confirming the same document keeps any edits.
      if v_profile.resume_document_id is distinct from v_document_id or v_profile.resume is null then
        v_profile.resume := v_document.resume;
        if coalesce(v_profile.display_name, '') = '' then
          v_profile.display_name := coalesce(left(v_document.resume->'basics'->>'name', 80), '');
        end if;
      end if;
    end if;
    v_profile.resume_document_id := v_document_id;
  elsif p_step = 2 then
    if jsonb_typeof(p_values->'display_name') is distinct from 'string'
      or jsonb_typeof(p_values->'background') is distinct from 'string'
      or jsonb_typeof(p_values->'education_stage') not in ('string', 'null')
      or jsonb_typeof(p_values->'resume') not in ('object', 'null') then
      raise exception 'Invalid profile details' using errcode = '22023';
    end if;
    v_display_name := btrim(p_values->>'display_name');
    if v_display_name = '' then raise exception 'Enter a name' using errcode = '22023'; end if;
    if jsonb_typeof(p_values->'resume') = 'object' and not public.resume_conforms(p_values->'resume') then
      raise exception 'Invalid resume' using errcode = '22023';
    end if;
    v_profile.display_name := v_display_name;
    v_profile.education_stage := p_values->>'education_stage';
    v_profile.background := btrim(p_values->>'background');
    v_profile.resume := nullif(p_values->'resume', 'null'::jsonb);
  else
    if jsonb_typeof(p_values->'opportunities') is distinct from 'array'
      or jsonb_typeof(p_values->'interests') is distinct from 'array'
      or jsonb_typeof(p_values->'direction') is distinct from 'string'
      or jsonb_array_length(p_values->'opportunities') not between 1 and 3
      or jsonb_array_length(p_values->'interests') > 8 then
      raise exception 'Invalid profile preferences' using errcode = '22023';
    end if;
    select array(select distinct x from jsonb_array_elements_text(p_values->'opportunities') as x order by x) into v_opportunities;
    select array(select distinct x from jsonb_array_elements_text(p_values->'interests') as x order by x) into v_interests;
    if array_position(v_opportunities, null) is not null or array_position(v_interests, null) is not null then
      raise exception 'Invalid profile preferences' using errcode = '22023';
    end if;
    v_profile.opportunities := v_opportunities;
    v_profile.interests := v_interests;
    v_profile.direction := btrim(p_values->>'direction');
    v_profile.completed_at := coalesce(v_profile.completed_at, now());
  end if;

  update public.candidate_profiles as profile set
    display_name = v_profile.display_name,
    opportunities = v_profile.opportunities,
    interests = v_profile.interests,
    direction = v_profile.direction,
    education_stage = v_profile.education_stage,
    background = v_profile.background,
    resume = v_profile.resume,
    resume_document_id = v_profile.resume_document_id,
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

/* Pipeline state, written by the server only ------------------------------ */

-- Starts a parse, or returns the earlier result for the same file. A second
-- request for a file that is already being parsed gets 'in_progress'.
create function public.resume_begin(
  p_user_id uuid, p_sha256 text, p_source text, p_file_name text, p_mime_type text,
  p_byte_size integer, p_page_count integer, p_storage_path text, p_text_chars integer, p_parser_version text
) returns table (document_id uuid, outcome text, document jsonb)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc public.resume_documents;
begin
  insert into public.resume_documents (user_id, sha256, source, file_name, mime_type, byte_size, page_count, storage_path, text_chars, parser_version)
  values (p_user_id, p_sha256, p_source, p_file_name, p_mime_type, p_byte_size, p_page_count, p_storage_path, p_text_chars, p_parser_version)
  on conflict (user_id, sha256) do nothing
  returning * into v_doc;
  if found then
    return query select v_doc.id, 'started'::text, null::jsonb;
    return;
  end if;

  select * into v_doc from public.resume_documents where user_id = p_user_id and sha256 = p_sha256 for update;
  if v_doc.status = 'parsed' and v_doc.parser_version = p_parser_version then
    return query select v_doc.id, 'cached'::text, to_jsonb(v_doc);
    return;
  end if;
  if v_doc.status = 'parsing' and v_doc.updated_at > now() - interval '90 seconds' then
    return query select v_doc.id, 'in_progress'::text, null::jsonb;
    return;
  end if;
  update public.resume_documents set
    status = 'parsing', attempts = least(attempts + 1, 100), parser_version = p_parser_version, error_code = null,
    file_name = p_file_name, storage_path = coalesce(p_storage_path, storage_path), text_chars = p_text_chars,
    page_count = p_page_count, updated_at = now()
  where id = v_doc.id;
  return query select v_doc.id, 'started'::text, null::jsonb;
end;
$$;

create function public.resume_finish(
  p_document_id uuid, p_user_id uuid, p_status text, p_method text, p_model text,
  p_resume jsonb, p_report jsonb, p_timings jsonb, p_error_code text
) returns public.resume_documents
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc public.resume_documents;
begin
  update public.resume_documents set
    status = p_status, method = p_method, model = p_model,
    resume = case when p_status = 'parsed' then p_resume else null end,
    report = case when p_status = 'parsed' then p_report else null end,
    timings = p_timings, error_code = case when p_status = 'failed' then p_error_code else null end,
    parsed_at = case when p_status = 'parsed' then now() else null end,
    updated_at = now()
  where id = p_document_id and user_id = p_user_id
  returning * into v_doc;
  if not found then raise exception 'Unknown document' using errcode = 'P0002'; end if;
  return v_doc;
end;
$$;

/* Rate limits: a token bucket per key, refilled continuously --------------- */

create table public.rate_limit_buckets (
  key text primary key check (char_length(key) <= 200),
  tokens double precision not null,
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.rate_limit_buckets enable row level security;
revoke all on public.rate_limit_buckets from public, anon, authenticated;
grant select, insert, update, delete on public.rate_limit_buckets to service_role;

create function public.rate_limit_take(p_key text, p_capacity integer, p_refill_per_second double precision, p_cost integer default 1)
returns table (allowed boolean, remaining double precision, retry_after_ms integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tokens double precision;
  v_updated timestamptz;
  v_now timestamptz := clock_timestamp();
begin
  if p_capacity < 1 or p_refill_per_second <= 0 or p_cost < 1 or p_cost > p_capacity then
    raise exception 'Invalid rate limit' using errcode = '22023';
  end if;
  insert into public.rate_limit_buckets (key, tokens, updated_at) values (p_key, p_capacity, v_now) on conflict (key) do nothing;
  select b.tokens, b.updated_at into v_tokens, v_updated from public.rate_limit_buckets b where b.key = p_key for update;
  v_tokens := least(p_capacity::double precision, v_tokens + greatest(0, extract(epoch from v_now - v_updated)) * p_refill_per_second);
  if v_tokens >= p_cost then
    update public.rate_limit_buckets set tokens = v_tokens - p_cost, updated_at = v_now where key = p_key;
    return query select true, v_tokens - p_cost, 0;
  else
    update public.rate_limit_buckets set tokens = v_tokens, updated_at = v_now where key = p_key;
    return query select false, v_tokens, ceil((p_cost - v_tokens) / p_refill_per_second * 1000)::integer;
  end if;
end;
$$;

-- Gives back a token when the work never reached the model (cached result, rejected input).
create function public.rate_limit_refund(p_key text, p_capacity integer, p_cost integer default 1) returns void
language sql
security definer
set search_path = ''
as $$
  update public.rate_limit_buckets set tokens = least(p_capacity::double precision, tokens + p_cost) where key = p_key
$$;

/* Model provider budgets --------------------------------------------------- */

-- One row per API key and model. Keys are never stored; key_id is a short hash.
-- Limits come from the provider's rate-limit headers, so the budget follows
-- the real account limits. Instances reserve tokens here before calling the
-- provider, so many concurrent functions share one view of what's left.
create table public.llm_key_budgets (
  key_id text not null check (key_id ~ '^[0-9a-f]{12}$'),
  model text not null check (char_length(model) <= 100),
  tokens_limit integer,
  tokens_remaining integer,
  tokens_reset_at timestamptz,
  requests_remaining integer,
  requests_reset_at timestamptz,
  cooldown_until timestamptz,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (key_id, model)
);
alter table public.llm_key_budgets enable row level security;
revoke all on public.llm_key_budgets from public, anon, authenticated;
grant select, insert, update, delete on public.llm_key_budgets to service_role;

create function public.llm_budget_reserve(p_model text, p_key_ids text[], p_estimate integer)
returns table (key_id text, wait_ms integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_row public.llm_key_budgets;
  v_available integer;
  v_wait integer := null;
  v_key text;
begin
  foreach v_key in array p_key_ids loop
    insert into public.llm_key_budgets (key_id, model) values (v_key, p_model) on conflict do nothing;
  end loop;
  -- Try keys with the most headroom first; skip rows another instance is updating right now.
  for v_row in
    select b.* from public.llm_key_budgets b
    where b.model = p_model and b.key_id = any(p_key_ids)
    order by (case when b.tokens_reset_at is null or b.tokens_reset_at <= v_now then coalesce(b.tokens_limit, 1000000) else coalesce(b.tokens_remaining, 0) end) desc
    for update skip locked
  loop
    if v_row.cooldown_until is not null and v_row.cooldown_until > v_now then
      v_wait := least(coalesce(v_wait, 2147483647), ceil(extract(epoch from v_row.cooldown_until - v_now) * 1000)::integer);
      continue;
    end if;
    if v_row.requests_remaining is not null and v_row.requests_remaining <= 0 and v_row.requests_reset_at > v_now then
      v_wait := least(coalesce(v_wait, 2147483647), ceil(extract(epoch from v_row.requests_reset_at - v_now) * 1000)::integer);
      continue;
    end if;
    v_available := case when v_row.tokens_reset_at is null or v_row.tokens_reset_at <= v_now
      then coalesce(v_row.tokens_limit, p_estimate) else coalesce(v_row.tokens_remaining, p_estimate) end;
    if v_available >= p_estimate or (v_row.tokens_limit is not null and p_estimate > v_row.tokens_limit and v_available = v_row.tokens_limit) then
      update public.llm_key_budgets b set
        tokens_remaining = greatest(v_available - p_estimate, 0),
        tokens_reset_at = case when b.tokens_reset_at is null or b.tokens_reset_at <= v_now then v_now + interval '60 seconds' else b.tokens_reset_at end,
        updated_at = v_now
      where b.key_id = v_row.key_id and b.model = p_model;
      return query select v_row.key_id, 0;
      return;
    end if;
    v_wait := least(coalesce(v_wait, 2147483647), greatest(ceil(extract(epoch from v_row.tokens_reset_at - v_now) * 1000)::integer, 250));
  end loop;
  return query select null::text, coalesce(v_wait, 1000);
end;
$$;

-- Records what the provider said about the key after a call (rate-limit headers, or a 429).
create function public.llm_budget_report(
  p_key_id text, p_model text, p_tokens_limit integer, p_tokens_remaining integer, p_tokens_reset_ms integer,
  p_requests_remaining integer, p_requests_reset_ms integer, p_cooldown_ms integer
) returns void
language sql
security definer
set search_path = ''
as $$
  update public.llm_key_budgets set
    tokens_limit = coalesce(p_tokens_limit, tokens_limit),
    tokens_remaining = coalesce(p_tokens_remaining, tokens_remaining),
    tokens_reset_at = case when p_tokens_reset_ms is null then tokens_reset_at else clock_timestamp() + p_tokens_reset_ms * interval '1 millisecond' end,
    requests_remaining = coalesce(p_requests_remaining, requests_remaining),
    requests_reset_at = case when p_requests_reset_ms is null then requests_reset_at else clock_timestamp() + p_requests_reset_ms * interval '1 millisecond' end,
    cooldown_until = case when p_cooldown_ms is null then cooldown_until else clock_timestamp() + p_cooldown_ms * interval '1 millisecond' end,
    updated_at = clock_timestamp()
  where key_id = p_key_id and model = p_model
$$;

/* A log of every model call, for debugging, cost and quality checks ------- */

create table public.llm_calls (
  id bigint generated always as identity primary key,
  request_id uuid not null,
  user_id uuid references auth.users (id) on delete set null,
  document_id uuid references public.resume_documents (id) on delete set null,
  purpose text not null check (char_length(purpose) <= 40),
  provider text not null check (char_length(provider) <= 40),
  model text not null check (char_length(model) <= 100),
  key_id text check (key_id ~ '^[0-9a-f]{12}$'),
  outcome text not null check (outcome in ('ok', 'rate_limited', 'timeout', 'provider_error', 'invalid_output', 'network_error', 'no_capacity')),
  http_status smallint,
  latency_ms integer check (latency_ms >= 0),
  prompt_tokens integer,
  completion_tokens integer,
  error text check (char_length(error) <= 500),
  created_at timestamptz not null default now()
);
create index llm_calls_created on public.llm_calls (created_at desc);
create index llm_calls_document on public.llm_calls (document_id);
create index llm_calls_user on public.llm_calls (user_id);
alter table public.llm_calls enable row level security;
revoke all on public.llm_calls from public, anon, authenticated;
grant select, insert on public.llm_calls to service_role;
grant usage on sequence public.llm_calls_id_seq to service_role;

revoke all on function
  public.resume_begin(uuid, text, text, text, text, integer, integer, text, integer, text),
  public.resume_finish(uuid, uuid, text, text, text, jsonb, jsonb, jsonb, text),
  public.rate_limit_take(text, integer, double precision, integer),
  public.rate_limit_refund(text, integer, integer),
  public.llm_budget_reserve(text, text[], integer),
  public.llm_budget_report(text, text, integer, integer, integer, integer, integer, integer)
from public, anon, authenticated;
grant execute on function
  public.resume_begin(uuid, text, text, text, text, integer, integer, text, integer, text),
  public.resume_finish(uuid, uuid, text, text, text, jsonb, jsonb, jsonb, text),
  public.rate_limit_take(text, integer, double precision, integer),
  public.rate_limit_refund(text, integer, integer),
  public.llm_budget_reserve(text, text[], integer),
  public.llm_budget_report(text, text, integer, integer, integer, integer, integer, integer)
to service_role;

/* Private file storage ----------------------------------------------------- */

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 10485760, array[
  'application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png', 'image/jpeg', 'image/webp', 'text/plain'
])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Files live under "<user id>/<sha256>.<ext>". Students can add, read and delete only their own folder.
create policy "Students upload resumes to their folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Students read their resumes"
  on storage.objects for select to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Students delete their resumes"
  on storage.objects for delete to authenticated
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
