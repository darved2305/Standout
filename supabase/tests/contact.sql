\set ON_ERROR_STOP on
-- Contact limits and opt-out, on a disposable PostgreSQL with the real migrations.
begin;

insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-0000000000a1', 'a@example.test'), ('10000000-0000-4000-8000-0000000000a2', 'b@example.test'),
  ('10000000-0000-4000-8000-0000000000a3', 'c@example.test'), ('10000000-0000-4000-8000-0000000000a4', 'd@example.test');
insert into public.startups (id, source, source_id, slug, name, status, domain) values
  ('20000000-0000-4000-8000-0000000000b1', 'yc', 'cl1', 'limited', 'Limited', 'active', 'www.limited.test'),
  ('20000000-0000-4000-8000-0000000000b2', 'yc', 'cl2', 'plain', 'Plain', 'active', 'plain.test');
insert into public.startup_founders (id, startup_id, source_id, full_name) values
  ('30000000-0000-4000-8000-0000000000c1', '20000000-0000-4000-8000-0000000000b1', 'g1', 'Limit One'),
  ('30000000-0000-4000-8000-0000000000c2', '20000000-0000-4000-8000-0000000000b1', 'g2', 'Limit Two'),
  ('30000000-0000-4000-8000-0000000000c3', '20000000-0000-4000-8000-0000000000b2', 'g3', 'Plain One');
insert into public.founder_emails (founder_id, email, status, confidence, method, is_best) values
  ('30000000-0000-4000-8000-0000000000c1', 'one@limited.test', 'verified', 0.9, 'smtp', true),
  ('30000000-0000-4000-8000-0000000000c3', 'plain@mail.plain.test', 'verified', 0.9, 'smtp', true);

create function pg_temp.send_as(uid text, founder uuid, startup uuid) returns void language plpgsql as $$
begin
  insert into public.outreach (user_id, startup_id, founder_id) values (uid::uuid, startup, founder) on conflict (user_id, founder_id) do nothing;
  update public.outreach set stage = 'sent', test_sent_at = now() where user_id = uid::uuid and founder_id = founder;
end $$;

/* Three different students fill the limit; the fourth is refused ------------ */
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
do $$
declare s record; blocked boolean := false;
begin
  perform pg_temp.send_as('10000000-0000-4000-8000-0000000000a1', '30000000-0000-4000-8000-0000000000c1', '20000000-0000-4000-8000-0000000000b1');
  perform pg_temp.send_as('10000000-0000-4000-8000-0000000000a2', '30000000-0000-4000-8000-0000000000c1', '20000000-0000-4000-8000-0000000000b1');
  select * into s from public.contact_state_for('10000000-0000-4000-8000-0000000000a4', array['30000000-0000-4000-8000-0000000000c1']::uuid[]);
  if s.students <> 2 or s.mine or s.suppressed or s.opens_at is not null or s.others <> 1 then raise exception 'Two students: %', s; end if;
  perform pg_temp.send_as('10000000-0000-4000-8000-0000000000a3', '30000000-0000-4000-8000-0000000000c1', '20000000-0000-4000-8000-0000000000b1');
  select * into s from public.contact_state_for('10000000-0000-4000-8000-0000000000a4', array['30000000-0000-4000-8000-0000000000c1']::uuid[]);
  if s.students <> 3 or s.opens_at is null or s.opens_at < now() + interval '29 days' then raise exception 'Three students: %', s; end if;
  begin
    insert into public.outreach (user_id, startup_id, founder_id) values ('10000000-0000-4000-8000-0000000000a4', '20000000-0000-4000-8000-0000000000b1', '30000000-0000-4000-8000-0000000000c1');
  exception when sqlstate 'P0001' then blocked := true; end;
  if not blocked then raise exception 'A fourth student started a draft'; end if;
  select * into s from public.contact_state_for('10000000-0000-4000-8000-0000000000a1', array['30000000-0000-4000-8000-0000000000c1']::uuid[]);
  if not s.mine then raise exception 'A student already counted was treated as new'; end if;
  perform pg_temp.send_as('10000000-0000-4000-8000-0000000000a1', '30000000-0000-4000-8000-0000000000c2', '20000000-0000-4000-8000-0000000000b1');
end $$;

/* A draft made before the limit filled cannot be sent after it ---------------- */
reset role;
update public.contact_log set contacted_at = now() - interval '31 days' where user_id = '10000000-0000-4000-8000-0000000000a1' and founder_id = '30000000-0000-4000-8000-0000000000c1';
do $$
declare s record;
begin
  select * into s from public.contact_state_for('10000000-0000-4000-8000-0000000000a4', array['30000000-0000-4000-8000-0000000000c1']::uuid[]);
  if s.students <> 2 then raise exception 'A contact older than the window still counts: %', s; end if;
end $$;

/* Deleting the outreach row does not free the spot ----------------------------- */
delete from public.outreach where user_id = '10000000-0000-4000-8000-0000000000a2';
do $$
declare s record;
begin
  select * into s from public.contact_state_for('10000000-0000-4000-8000-0000000000a4', array['30000000-0000-4000-8000-0000000000c1']::uuid[]);
  if s.students <> 2 then raise exception 'Deleting an outreach freed a spot: %', s; end if;
end $$;

/* Opt-outs: by address, by domain, and by a parent domain ------------------------ */
insert into public.contact_suppressions (kind, value) values ('email', 'plain@mail.plain.test');
do $$
begin
  if not public.contact_suppressed('30000000-0000-4000-8000-0000000000c3') then raise exception 'An opted-out address was not suppressed'; end if;
  if public.contact_suppressed('30000000-0000-4000-8000-0000000000c2') then raise exception 'Another founder was suppressed'; end if;
  delete from public.contact_suppressions;
  insert into public.contact_suppressions (kind, value) values ('domain', 'plain.test');
  if not public.contact_suppressed('30000000-0000-4000-8000-0000000000c3') then raise exception 'A parent domain did not cover a subdomain address'; end if;
  delete from public.contact_suppressions;
  insert into public.contact_suppressions (kind, value) values ('domain', 'limited.test');
  if not public.contact_suppressed('30000000-0000-4000-8000-0000000000c2') then raise exception 'The company domain did not cover a founder with no address'; end if;
  delete from public.contact_suppressions;
  insert into public.contact_suppressions (kind, value) values ('domain', 'notlimited.test');
  if public.contact_suppressed('30000000-0000-4000-8000-0000000000c1') then raise exception 'A longer domain that merely ends the same way was suppressed'; end if;
  delete from public.contact_suppressions;
  begin insert into public.contact_suppressions (kind, value) values ('email', 'Not Valid'); raise exception 'Bad address accepted'; exception when check_violation then null; end;
  begin insert into public.contact_suppressions (kind, value) values ('domain', 'localhost'); raise exception 'Bad domain accepted'; exception when check_violation then null; end;
  begin insert into public.contact_suppressions (kind, value) values ('email', 'UPPER@plain.test'); raise exception 'Unnormalised address accepted'; exception when check_violation then null; end;
end $$;

insert into public.contact_suppressions (kind, value) values ('email', 'plain@mail.plain.test');
do $$
declare blocked boolean := false;
begin
  begin
    insert into public.outreach (user_id, startup_id, founder_id) values ('10000000-0000-4000-8000-0000000000a4', '20000000-0000-4000-8000-0000000000b2', '30000000-0000-4000-8000-0000000000c3');
  exception when sqlstate 'P0001' then blocked := true; end;
  if not blocked then raise exception 'A draft was started for an opted-out founder'; end if;
end $$;

/* Students see counts only ------------------------------------------------------- */
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-0000000000a4","role":"authenticated"}', true);
set local role authenticated;
do $$
declare s record; summary record;
begin
  select * into s from public.contact_state(array['30000000-0000-4000-8000-0000000000c1', '30000000-0000-4000-8000-0000000000c3']::uuid[]) where founder_id = '30000000-0000-4000-8000-0000000000c3';
  if not s.suppressed or s.students <> 0 then raise exception 'A student did not see the opt-out'; end if;
  select * into summary from public.contact_summary();
  if summary.emails <> 1 or summary.domains <> 0 or summary.founders_suppressed <> 1 or summary.max_students <> 3 then raise exception 'Summary is wrong: %', summary; end if;
  begin perform 1 from public.contact_log; raise exception 'A student read the log'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.contact_suppressions; raise exception 'A student read the opt-out list'; exception when insufficient_privilege then null; end;
  begin insert into public.contact_suppressions (kind, value) values ('email', 'x@example.test'); raise exception 'A student wrote the opt-out list'; exception when insufficient_privilege then null; end;
  begin perform * from public.contact_state_for('10000000-0000-4000-8000-0000000000a1', array[]::uuid[]); raise exception 'A student called the internal state function'; exception when insufficient_privilege then null; end;
  begin update public.contact_limits set max_students = 50; raise exception 'A student changed the limit'; exception when insufficient_privilege then null; end;
end $$;
reset role;

/* A student's own browser can't dodge the limit either ---------------------------- */
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-0000000000a4","role":"authenticated"}', true);
set local role authenticated;
do $$
declare blocked boolean := false;
begin
  begin
    insert into public.outreach (startup_id, founder_id) values ('20000000-0000-4000-8000-0000000000b2', '30000000-0000-4000-8000-0000000000c3');
  exception when sqlstate 'P0001' then blocked := true; end;
  if not blocked then raise exception 'The browser started a draft for an opted-out founder'; end if;
end $$;
reset role;

rollback;
