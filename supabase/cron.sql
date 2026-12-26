-- Run once after deploying. Enable pg_cron and pg_net first; replace PROJECT and SECRET.
select cron.schedule('escalate', '* * * * *', $$
  select net.http_post(url := 'https://PROJECT.supabase.co/functions/v1/alert',
    headers := '{"Content-Type":"application/json","x-cron-secret":"SECRET"}'::jsonb,
    body := '{"sweep":true}'::jsonb) $$);
