do $$
begin
  if exists (select 1 from cron.job where jobname = 'auction-verse-football-prematch-lineups') then
    perform cron.unschedule((select jobid from cron.job where jobname = 'auction-verse-football-prematch-lineups' limit 1));
  end if;
end $$;

select cron.schedule(
  'auction-verse-football-prematch-lineups',
  '*/10 * * * *',
  $cron$
  select net.http_post(
    url := 'https://ikivpztvhxwrbxzjqada.supabase.co/functions/v1/sync-football-prematch-lineups',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-cron-token',(select token from public.internal_service_tokens where name='sync-football-pitch')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $cron$
);