-- Runs jobs-enrich every 10 minutes, two minutes after startups-sync, using the same Vault secrets.

do $outer$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    raise notice 'pg_cron not available; jobs-enrich is not scheduled';
    return;
  end if;
  perform cron.unschedule(jobid) from cron.job where jobname = 'jobs-enrich';
  perform cron.schedule('jobs-enrich', '2-52/10 * * * *', $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/jobs-enrich',
      headers := jsonb_build_object(
        'content-type', 'application/json',
        'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'startups_sync_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 150000
    );
  $job$);
end
$outer$;
