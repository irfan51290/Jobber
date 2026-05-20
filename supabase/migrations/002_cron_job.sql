-- Enable pg_cron extension
create extension if not exists pg_cron;

-- Schedule fetch-jobs Edge Function daily at 6am UTC (4pm AEST)
select cron.schedule(
  'fetch-jobs-daily',
  '0 6 * * *',
  $$
  select net.http_post(
    url := current_setting('app.supabase_url') || '/functions/v1/fetch-jobs',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || current_setting('app.service_role_key'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  )
  $$
);

-- Schedule send-notifications daily at 7am UTC (5pm AEST)
select cron.schedule(
  'send-notifications-daily',
  '0 7 * * *',
  $$
  select net.http_post(
    url := current_setting('app.supabase_url') || '/functions/v1/send-notifications',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || current_setting('app.service_role_key'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb
  )
  $$
);
