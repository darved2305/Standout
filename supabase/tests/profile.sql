\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000001', 'first@example.test'),
  ('10000000-0000-4000-8000-000000000002', 'second@example.test');

set local role anon;
do $$
begin
  begin
    perform user_id from public.candidate_profiles;
    raise exception 'Anonymous profile read succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_candidate_profile_step(1, 0, '{}');
    raise exception 'Anonymous RPC succeeded';
  exception when insufficient_privilege then null;
  end;
end $$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
declare
  profile public.candidate_profiles;
begin
  begin
    perform public.save_candidate_profile_step(3, 0, '{}');
    raise exception 'Completion without a profile succeeded';
  exception when serialization_failure then null;
  end;

  begin
    perform public.save_candidate_profile_step(1, 0, '{"opportunities":["exploring","internship"],"interests":[],"direction":""}');
    raise exception 'Conflicting opportunities accepted';
  exception when check_violation then null;
  end;

  select * into profile from public.save_candidate_profile_step(
    1, 0, '{"user_id":"10000000-0000-4000-8000-000000000002","opportunities":["internship"],"interests":["design"],"direction":"  Climate  "}'
  );
  if profile.user_id <> '10000000-0000-4000-8000-000000000001' or profile.next_step <> 2
    or profile.revision <> 1 or profile.direction <> 'Climate' or profile.completed_at is not null then
    raise exception 'Step 1 generated an unexpected profile';
  end if;

  begin
    perform public.save_candidate_profile_step(3, 1, '{}');
    raise exception 'The review step was not gated';
  exception when invalid_parameter_value then null;
  end;

  begin
    perform public.save_candidate_profile_step(1, 0, '{"opportunities":["research"],"interests":[],"direction":""}');
    raise exception 'A stale revision overwrote saved work';
  exception when serialization_failure then null;
  end;

  begin
    update public.candidate_profiles set completed_at = now();
    raise exception 'Direct table writes bypassed the RPC';
  exception when insufficient_privilege then null;
  end;

  select * into profile from public.save_candidate_profile_step(
    2, 1, '{"display_name":"  安  ","education_stage":null,"background":""}'
  );
  if profile.next_step <> 3 or profile.display_name <> '安' or profile.completed_at is not null then
    raise exception 'Step 2 did not accept the minimal, international profile';
  end if;
  select * into profile from public.save_candidate_profile_step(3, 2, '{}');
  if profile.completed_at is null or profile.revision <> 3 then
    raise exception 'Step 3 failed to mark onboarding complete';
  end if;
  select * into profile from public.save_candidate_profile_step(
    1, 3, '{"opportunities":["research"],"interests":[],"direction":"new interest"}'
  );
  if profile.completed_at is null or profile.next_step <> 3 or profile.direction <> 'new interest' then
    raise exception 'An existing user lost completion when editing their profile';
  end if;
end $$;

select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$
begin
  if exists (select 1 from public.candidate_profiles) then
    raise exception 'A second account read the first account profile';
  end if;
  perform public.save_candidate_profile_step(
    1, 0, '{"opportunities":["exploring"],"interests":[],"direction":""}'
  );
  if (select count(*) from public.candidate_profiles) <> 1 then
    raise exception 'The second account could not read its own independent profile';
  end if;
end $$;

select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":true}', true);
do $$
begin
  begin
    perform public.save_candidate_profile_step(2, 1, '{"display_name":"Guest","education_stage":null,"background":""}');
    raise exception 'An anonymous Auth session saved a profile';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
delete from auth.users where id = '10000000-0000-4000-8000-000000000001';
do $$
begin
  if exists (select 1 from public.candidate_profiles where user_id = '10000000-0000-4000-8000-000000000001') then
    raise exception 'Account deletion left its private profile behind';
  end if;
end $$;

rollback;
