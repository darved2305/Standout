-- Runs startups-sync every 10 minutes. The function URL and its shared secret
-- are read from Vault at run time (secrets 'project_url' and
-- 'startups_sync_secret'), so neither lives in this file.
-- Skipped where pg_cron isn't available (the local test database).

do $outer$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    raise notice 'pg_cron not available; startups-sync is not scheduled';
    return;
  end if;
  create extension if not exists pg_cron;
  create extension if not exists pg_net with schema extensions;

  perform cron.unschedule(jobid) from cron.job where jobname = 'startups-sync';
  perform cron.schedule('startups-sync', '*/10 * * * *', $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/startups-sync',
      headers := jsonb_build_object(
        'content-type', 'application/json',
        'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'startups_sync_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 150000
    );
  $job$);

  -- Keep the run log small.
  perform cron.unschedule(jobid) from cron.job where jobname = 'sync-runs-cleanup';
  perform cron.schedule('sync-runs-cleanup', '17 3 * * *', $job$
    delete from public.sync_runs where started_at < now() - interval '30 days';
    delete from public.llm_calls where created_at < now() - interval '90 days';
    delete from public.rate_limit_buckets where updated_at < now() - interval '2 days';
  $job$);
end
$outer$;
