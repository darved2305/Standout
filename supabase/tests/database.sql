\set ON_ERROR_STOP on
-- Runs against a disposable PostgreSQL with the real migrations (see run-local.sh).
-- Every block raises an exception when an expectation fails.
begin;

insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000001', 'first@example.test'),
  ('10000000-0000-4000-8000-000000000002', 'second@example.test');

create function public.test_resume(variant text default 'valid') returns jsonb language plpgsql as $$
declare
  r jsonb := '{"schema_version":1,"basics":{"name":"Asha Rao","headline":null,"email":"asha@example.in","phone":"+919876543210","location":null,"summary":null,
    "links":[{"id":"l1","label":"GitHub","url":"https://github.com/asha","kind":"github"}]},
    "education":[],"experience":[{"id":"e1","start":{"text":"30 Feb 2024","year":2024,"month":2,"present":false,"issue":"invalid_day"},
    "end":{"text":"Present","year":null,"month":null,"present":true,"issue":null},"organization":"Razorpay","title":"Intern",
    "employment_type":"internship","location":null,"highlights":["Cut report time from 40s to 6s"]}],
    "projects":[],"activities":[],"achievements":[],"certifications":[],"publications":[],"skills":[{"id":"s1","category":null,"items":["Go","SQL"]}],
    "languages":[],"interests":[],"other":[]}';
begin
  return case variant
    when 'valid' then r
    when 'extra_key' then jsonb_set(r, '{basics,nickname}', '"A"')
    when 'missing_key' then r - 'skills'
    when 'bad_enum' then jsonb_set(r, '{experience,0,employment_type}', '"ceo"')
    when 'bad_month' then jsonb_set(r, '{experience,0,start,month}', '13')
    when 'fraction' then jsonb_set(r, '{experience,0,start,year}', '2024.5')
    when 'too_long' then jsonb_set(r, '{basics,name}', to_jsonb(repeat('x', 121)))
    when 'empty_item' then jsonb_set(r, '{skills,0,items}', '[""]')
    when 'wrong_type' then jsonb_set(r, '{experience}', '{}')
    when 'too_many' then jsonb_set(r, '{interests}', (select jsonb_agg('x'::text) from generate_series(1, 41)))
    when 'version' then jsonb_set(r, '{schema_version}', '2')
  end;
end $$;
grant execute on function public.test_resume(text) to authenticated, service_role;

/* The shape check ---------------------------------------------------------- */
do $$
declare v text;
begin
  if not public.resume_conforms(public.test_resume()) then raise exception 'A valid resume was rejected'; end if;
  foreach v in array array['extra_key','missing_key','bad_enum','bad_month','fraction','too_long','empty_item','wrong_type','too_many','version'] loop
    if public.resume_conforms(public.test_resume(v)) then raise exception 'Malformed resume accepted: %', v; end if;
  end loop;
end $$;

/* Logged-out visitors get nothing ------------------------------------------ */
set local role anon;
do $$
begin
  begin perform 1 from public.candidate_profiles; raise exception 'anon read profiles'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.resume_documents; raise exception 'anon read documents'; exception when insufficient_privilege then null; end;
  begin perform public.save_candidate_profile_step(1, 0, '{}'); raise exception 'anon saved'; exception when insufficient_privilege then null; end;
end $$;
reset role;

/* A student cannot touch pipeline state or other students ------------------ */
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
begin
  begin
    insert into public.resume_documents (user_id, sha256, source, parser_version) values ('10000000-0000-4000-8000-000000000001', repeat('a', 64), 'paste', 'x');
    raise exception 'Direct document insert succeeded';
  exception when insufficient_privilege then null; end;
  begin perform public.resume_begin('10000000-0000-4000-8000-000000000001', repeat('a', 64), 'paste', null, null, null, null, null, 10, 'v1');
    raise exception 'resume_begin is callable by students'; exception when insufficient_privilege then null; end;
  begin perform public.rate_limit_take('x', 1, 1, 1); raise exception 'rate_limit_take is callable by students'; exception when insufficient_privilege then null; end;
  begin perform public.llm_budget_reserve('m', array['000000000000'], 1); raise exception 'budget is callable by students'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.llm_calls; raise exception 'Students read the model call log'; exception when insufficient_privilege then null; end;
end $$;
reset role;

/* The server pipeline: start, duplicate, finish, cache, retry -------------- */
set local role service_role;
do $$
declare
  u constant uuid := '10000000-0000-4000-8000-000000000001';
  r record;
  doc public.resume_documents;
begin
  select * into r from public.resume_begin(u, repeat('b', 64), 'upload', 'cv.pdf', 'application/pdf', 52000, 2, u::text || '/x.pdf', 3000, 'v1');
  if r.outcome <> 'started' then raise exception 'First begin: %', r.outcome; end if;
  select * into r from public.resume_begin(u, repeat('b', 64), 'upload', 'cv.pdf', 'application/pdf', 52000, 2, u::text || '/x.pdf', 3000, 'v1');
  if r.outcome <> 'in_progress' then raise exception 'A duplicate request started a second parse: %', r.outcome; end if;

  begin
    perform public.resume_finish(r.document_id, u, 'parsed', 'model', 'm', public.test_resume('extra_key'), '{}', '{}', null);
    raise exception 'A malformed resume was stored';
  exception when check_violation then null; end;
  begin
    perform public.resume_finish(r.document_id, u, 'failed', 'model', 'm', null, null, '{}', null);
    raise exception 'A failure without an error code was stored';
  exception when check_violation then null; end;
  begin
    perform public.resume_finish(r.document_id, '10000000-0000-4000-8000-000000000002', 'parsed', 'model', 'm', public.test_resume(), '{}', '{}', null);
    raise exception 'Finished another user''s document';
  exception when no_data_found then null; end;

  doc := public.resume_finish(r.document_id, u, 'parsed', 'model', 'm', public.test_resume(), '{"unplaced":[]}', '{"total_ms":1200}', null);
  if doc.status <> 'parsed' or doc.parsed_at is null then raise exception 'Document not parsed'; end if;

  select * into r from public.resume_begin(u, repeat('b', 64), 'upload', 'cv.pdf', 'application/pdf', 52000, 2, null, 3000, 'v1');
  if r.outcome <> 'cached' or r.document->>'status' <> 'parsed' then raise exception 'Same file was not served from cache'; end if;
  select * into r from public.resume_begin(u, repeat('b', 64), 'upload', 'cv.pdf', 'application/pdf', 52000, 2, null, 3000, 'v2');
  if r.outcome <> 'started' then raise exception 'A new parser version did not re-parse'; end if;
  perform public.resume_finish(r.document_id, u, 'parsed', 'model', 'm', public.test_resume(), '{}', '{}', null);

  -- A second document that never parsed, owned by the same user.
  select * into r from public.resume_begin(u, repeat('c', 64), 'paste', null, null, null, null, null, 900, 'v2');
  perform public.resume_finish(r.document_id, u, 'failed', 'rules', null, null, null, '{}', 'no_text');

  begin
    perform public.resume_begin(u, 'not-a-hash', 'paste', null, null, null, null, null, 10, 'v1');
    raise exception 'A bad hash was accepted';
  exception when check_violation then null; end;
  begin
    perform public.resume_begin(u, repeat('d', 64), 'upload', 'x.exe', 'application/x-msdownload', 10, 1, null, 10, 'v1');
    raise exception 'An executable was accepted';
  exception when check_violation then null; end;
  begin
    perform public.resume_begin(u, repeat('e', 64), 'upload', 'x.pdf', 'application/pdf', 10, 1, '10000000-0000-4000-8000-000000000002/x.pdf', 10, 'v1');
    raise exception 'A path in another user''s folder was accepted';
  exception when check_violation then null; end;
end $$;

/* Rate limiting ----------------------------------------------------------- */
do $$
declare r record; i int;
begin
  for i in 1..3 loop
    select * into r from public.rate_limit_take('test:burst', 3, 0.001, 1);
    if not r.allowed then raise exception 'Request % was refused inside the burst', i; end if;
  end loop;
  select * into r from public.rate_limit_take('test:burst', 3, 0.001, 1);
  if r.allowed or r.retry_after_ms < 900000 then raise exception 'The fourth request was not refused with a retry time: %', r; end if;
  perform public.rate_limit_refund('test:burst', 3, 1);
  select * into r from public.rate_limit_take('test:burst', 3, 0.001, 1);
  if not r.allowed then raise exception 'A refunded token was not usable'; end if;
  begin perform public.rate_limit_take('test:bad', 1, 1, 5); raise exception 'A cost above capacity was accepted'; exception when invalid_parameter_value then null; end;
end $$;

/* Provider key budgets ------------------------------------------------------ */
do $$
declare r record;
begin
  -- Unknown keys are tried; the provider's headers then set the real limits.
  select * into r from public.llm_budget_reserve('model-a', array['aaaaaaaaaaaa', 'bbbbbbbbbbbb'], 5000);
  if r.key_id is null then raise exception 'No key reserved on a fresh budget'; end if;
  perform public.llm_budget_report(r.key_id, 'model-a', 8000, 1000, 30000, 999, 60000, null);
  -- The other key is chosen while the first is low.
  select * into r from public.llm_budget_reserve('model-a', array['aaaaaaaaaaaa', 'bbbbbbbbbbbb'], 5000);
  perform public.llm_budget_report(r.key_id, 'model-a', 8000, 500, 30000, 999, 60000, null);
  select * into r from public.llm_budget_reserve('model-a', array['aaaaaaaaaaaa', 'bbbbbbbbbbbb'], 5000);
  if r.key_id is not null or r.wait_ms < 1000 then raise exception 'An exhausted budget still handed out a key: %', r; end if;
  -- A 429 puts a key on cooldown even if tokens look available.
  perform public.llm_budget_report('aaaaaaaaaaaa', 'model-b', null, null, null, null, null, 0);
  select * into r from public.llm_budget_reserve('model-b', array['aaaaaaaaaaaa'], 10);
  perform public.llm_budget_report('aaaaaaaaaaaa', 'model-b', null, null, null, null, null, 20000);
  select * into r from public.llm_budget_reserve('model-b', array['aaaaaaaaaaaa'], 10);
  if r.key_id is not null then raise exception 'A key on cooldown was used'; end if;
end $$;
reset role;

/* The onboarding steps ------------------------------------------------------ */
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
declare
  p public.candidate_profiles;
  parsed uuid := (select id from public.resume_documents where sha256 = repeat('b', 64));
  failed uuid := (select id from public.resume_documents where sha256 = repeat('c', 64));
begin
  if (select count(*) from public.resume_documents) <> 2 then raise exception 'Student cannot read own documents'; end if;
  begin perform public.save_candidate_profile_step(2, 0, '{}'); raise exception 'Skipped the resume step'; exception when serialization_failure then null; end;
  begin perform public.save_candidate_profile_step(1, 0, jsonb_build_object('resume_document_id', failed)); raise exception 'Used a failed document'; exception when invalid_parameter_value then null; end;
  begin perform public.save_candidate_profile_step(1, 0, '{"resume_document_id":"not-a-uuid"}'); raise exception 'Bad uuid accepted'; exception when invalid_parameter_value then null; end;

  p := public.save_candidate_profile_step(1, 0, jsonb_build_object('resume_document_id', parsed));
  if p.resume_document_id <> parsed or p.resume->'basics'->>'name' <> 'Asha Rao' or p.display_name <> 'Asha Rao' or p.next_step <> 2 then
    raise exception 'The parsed resume was not copied into the profile: %', p;
  end if;
  begin perform public.save_candidate_profile_step(3, p.revision, '{"opportunities":["internship"],"interests":[],"direction":""}'); raise exception 'Skipped the profile step'; exception when invalid_parameter_value then null; end;
  begin
    perform public.save_candidate_profile_step(2, p.revision, jsonb_build_object('display_name', 'Asha', 'education_stage', null, 'background', '', 'resume', public.test_resume('bad_enum')));
    raise exception 'A malformed resume was saved through the profile';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.save_candidate_profile_step(2, p.revision, jsonb_build_object('display_name', '   ', 'education_stage', null, 'background', '', 'resume', null));
    raise exception 'A blank name was saved';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.save_candidate_profile_step(2, p.revision, jsonb_build_object('display_name', 'Asha', 'education_stage', 'astronaut', 'background', '', 'resume', null));
    raise exception 'An unknown education stage was saved';
  exception when check_violation then null; end;

  p := public.save_candidate_profile_step(2, p.revision, jsonb_build_object('display_name', ' Asha R ', 'education_stage', 'undergraduate', 'background', '', 'resume', public.test_resume()));
  if p.display_name <> 'Asha R' or p.next_step <> 3 then raise exception 'Profile step not saved'; end if;
  begin perform public.save_candidate_profile_step(3, p.revision - 1, '{"opportunities":["internship"],"interests":[],"direction":""}'); raise exception 'A stale edit won'; exception when serialization_failure then null; end;
  begin perform public.save_candidate_profile_step(3, p.revision, '{"opportunities":[],"interests":[],"direction":""}'); raise exception 'Completed without goals'; exception when invalid_parameter_value then null; end;
  begin perform public.save_candidate_profile_step(3, p.revision, '{"opportunities":["exploring","internship"],"interests":[],"direction":""}'); raise exception 'Conflicting goals accepted'; exception when check_violation then null; end;

  p := public.save_candidate_profile_step(3, p.revision, '{"opportunities":["internship","research"],"interests":["data"],"direction":"Climate"}');
  if p.completed_at is null then raise exception 'Profile not completed'; end if;

  -- Re-confirming the same document after completion keeps the student's edits.
  p := public.save_candidate_profile_step(1, p.revision, jsonb_build_object('resume_document_id', parsed));
  if p.display_name <> 'Asha R' or p.completed_at is null then raise exception 'Editing after completion lost data'; end if;
  -- Removing the resume is allowed.
  p := public.save_candidate_profile_step(1, p.revision, '{"resume_document_id":null}');
  p := public.save_candidate_profile_step(2, p.revision, jsonb_build_object('display_name', 'Asha R', 'education_stage', null, 'background', 'Built a bus tracker', 'resume', null));
  if p.resume is not null or p.resume_document_id is not null then raise exception 'Resume was not removed'; end if;
end $$;

/* Another student sees nothing and can use nothing ------------------------- */
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$
declare stolen uuid;
begin
  if exists (select 1 from public.resume_documents) or exists (select 1 from public.candidate_profiles) then
    raise exception 'Another student''s data is visible';
  end if;
  reset role;
  select id into stolen from public.resume_documents where sha256 = repeat('b', 64);
  set local role authenticated;
  begin perform public.save_candidate_profile_step(1, 0, jsonb_build_object('resume_document_id', stolen)); raise exception 'Attached another user''s resume'; exception when invalid_parameter_value then null; end;
end $$;

/* Storage: each student has a private folder ------------------------------- */
insert into storage.objects (bucket_id, name) values ('resumes', '10000000-0000-4000-8000-000000000002/' || repeat('f', 64) || '.pdf');
do $$
begin
  begin
    insert into storage.objects (bucket_id, name) values ('resumes', '10000000-0000-4000-8000-000000000001/' || repeat('f', 64) || '.pdf');
    raise exception 'Uploaded into another student''s folder';
  exception when insufficient_privilege then null; end;
  if (select count(*) from storage.objects) <> 1 then raise exception 'Cannot see own file, or can see others'; end if;
end $$;
reset role;
do $$
begin
  if (select public from storage.buckets where id = 'resumes') then raise exception 'The resume bucket is public'; end if;
end $$;

/* Startups, founders and email findings: students read, only the server writes - */
insert into public.startups (id, source, source_id, slug, name, status) values
  ('20000000-0000-4000-8000-000000000001', 'yc', 'a', 'acme', 'Acme', 'active'),
  ('20000000-0000-4000-8000-000000000002', 'yc', 'b', 'gone', 'Gone', 'acquired'),
  ('20000000-0000-4000-8000-000000000003', 'yc', 'c', 'other', 'Other', 'active');
insert into public.startup_founders (id, startup_id, source_id, full_name, is_active) values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'f1', 'Asha Rao', true),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'f2', 'Left Founder', false),
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', 'f3', 'Gone Founder', true),
  ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000003', 'f4', 'Other Founder', true);
insert into public.startup_jobs (startup_id, source, external_id, title, url, closed_at) values
  ('20000000-0000-4000-8000-000000000001', 'yc', '1', 'Open role', 'https://example.com/1', null),
  ('20000000-0000-4000-8000-000000000001', 'yc', '2', 'Closed role', 'https://example.com/2', now());
insert into public.founder_emails (founder_id, email, status, confidence, method, is_best) values
  ('30000000-0000-4000-8000-000000000001', 'asha@acme.in', 'verified', 0.9, 'smtp', true),
  ('30000000-0000-4000-8000-000000000001', 'asha.rao@acme.in', 'invalid', 0, 'smtp', false);

select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
do $$
begin
  if (select count(*) from public.startups) <> 2 then raise exception 'Students must see exactly the active startups'; end if;
  if (select count(*) from public.startup_founders) <> 2 then raise exception 'Students must see only current founders of active startups'; end if;
  if (select count(*) from public.startup_jobs) <> 1 then raise exception 'Students must see only open roles'; end if;
  if (select count(*) from public.founder_emails) <> 1 or (select email from public.founder_emails) <> 'asha@acme.in' then raise exception 'Students must see only the best address'; end if;
  begin update public.startups set name = 'Hacked'; raise exception 'Student changed a startup'; exception when insufficient_privilege then null; end;
  begin insert into public.startup_jobs (startup_id, source, external_id, title, url) values ('20000000-0000-4000-8000-000000000001', 'yc', '9', 'Fake', 'https://x.com/'); raise exception 'Student added a role'; exception when insufficient_privilege then null; end;
  begin update public.founder_emails set status = 'verified'; raise exception 'Student changed an email finding'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.sync_runs; raise exception 'Student read the sync log'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.email_domains; raise exception 'Student read the domain table'; exception when insufficient_privilege then null; end;
end $$;

reset role;
do $$
begin
  insert into public.startup_founders (startup_id, source_id, full_name, source) values ('20000000-0000-4000-8000-000000000001', 'peakxv:x-y', 'X Y', 'yc'), ('20000000-0000-4000-8000-000000000001', '12345', 'Num Ber', 'site');
  if (select source from public.startup_founders where source_id = 'peakxv:x-y') <> 'peakxv' or (select source from public.startup_founders where source_id = '12345') <> 'yc' then raise exception 'Founder source does not follow its id'; end if;
  delete from public.startup_founders where source_id in ('peakxv:x-y', '12345');
end $$;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;

/* Outreach: students write drafts, only the server marks things sent ------------ */
do $$
declare mine uuid;
begin
  insert into public.outreach (startup_id, founder_id, subject, body) values ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Hello', 'Hi Asha') returning id into mine;
  if (select user_id from public.outreach where id = mine) <> '10000000-0000-4000-8000-000000000002' then raise exception 'Outreach is not owned by its author'; end if;
  begin insert into public.outreach (startup_id, founder_id) values ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001'); raise exception 'Two outreach rows for one founder'; exception when unique_violation then null; end;
  begin insert into public.outreach (user_id, startup_id, founder_id) values ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000004'); raise exception 'Wrote outreach as someone else'; exception when insufficient_privilege or foreign_key_violation then null; end;
  begin insert into public.outreach (startup_id, founder_id) values ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000004'); raise exception 'Founder from another startup accepted'; exception when foreign_key_violation then null; end;
  begin insert into public.outreach (startup_id, founder_id, stage) values ('20000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000004', 'sent'); raise exception 'Started outreach as sent'; exception when insufficient_privilege then null; end;
  begin update public.outreach set subject = E'two\nlines' where id = mine; raise exception 'Newline in subject'; exception when check_violation then null; end;
  begin update public.outreach set stage = 'sent' where id = mine; raise exception 'Student marked a draft sent'; exception when insufficient_privilege then null; end;
  begin update public.outreach set stage = 'replied' where id = mine; raise exception 'Draft skipped the send'; exception when insufficient_privilege then null; end;
  begin update public.outreach set to_email = 'ceo@acme.in' where id = mine; raise exception 'Student set the recipient'; exception when insufficient_privilege then null; end;
  begin update public.outreach set test_sent_at = now() where id = mine; raise exception 'Student faked a send'; exception when insufficient_privilege then null; end;
  update public.outreach set subject = 'New subject', body = 'New body, edited' where id = mine;
  if (select subject from public.outreach where id = mine) <> 'New subject' then raise exception 'Draft edit lost'; end if;
  begin insert into public.outreach (startup_id, founder_id, subject) values ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', repeat('x', 201)); raise exception 'Long subject'; exception when check_violation or unique_violation then null; end;
end $$;

reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
update public.outreach set stage = 'sent', to_email = 'asha@acme.in', test_sent_at = now();
reset role;

select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
do $$
begin
  begin update public.outreach set body = 'Rewritten after sending'; raise exception 'Edited a sent email'; exception when insufficient_privilege then null; end;
  update public.outreach set stage = 'replied', reply_text = 'Sounds good', next_action = 'Book a call', next_action_due = current_date + 2;
  update public.outreach set stage = 'call';
  if (select stage from public.outreach) <> 'call' then raise exception 'Student could not move their own pipeline'; end if;
end $$;

reset role;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
do $$
begin
  if exists (select 1 from public.outreach) then raise exception 'Another student''s outreach is visible'; end if;
  update public.outreach set stage = 'closed';
  if (select stage from public.outreach where user_id = '10000000-0000-4000-8000-000000000002') <> 'call' then raise exception 'Changed another student''s outreach'; end if;
  delete from public.outreach;
end $$;
reset role;
do $$ begin if not exists (select 1 from public.outreach) then raise exception 'Deleted another student''s outreach'; end if; end $$;

/* Deleting an account removes its data ------------------------------------- */
do $$
begin
  delete from auth.users where id = '10000000-0000-4000-8000-000000000001';
  if exists (select 1 from public.resume_documents where user_id = '10000000-0000-4000-8000-000000000001')
    or exists (select 1 from public.candidate_profiles where user_id = '10000000-0000-4000-8000-000000000001')
    or exists (select 1 from public.outreach where user_id = '10000000-0000-4000-8000-000000000001') then
    raise exception 'Account deletion left data behind';
  end if;
end $$;

rollback;
