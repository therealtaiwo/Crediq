
-- Monitor the actual scheduled push-dispatch HTTP response, not only pg_cron enqueue success.
-- The app-monitor Edge Function is already configured to page the founder's Telegram.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.notification_cron_monitor_state (
  monitor_name text primary key,
  was_down boolean not null default false,
  last_alert_at timestamptz,
  updated_at timestamptz not null default now()
);
revoke all on table private.notification_cron_monitor_state from public, anon, authenticated;

create or replace function private.check_push_notification_cron_heartbeat()
returns void
language plpgsql
security invoker
set search_path = pg_catalog, cron, net, private
as $$
declare
  local_now timestamp without time zone := timezone('Africa/Lagos', now());
  last_success_at timestamptz;
  latest_attempt_at timestamptz;
  latest_attempt_status integer;
  last_cron_status text;
  cron_is_active boolean;
  is_stale boolean;
  state_row private.notification_cron_monitor_state%rowtype;
  should_alert boolean := false;
  alert_payload jsonb;
  -- Publishable anon key only; app-monitor verifies its own service-role access internally.
  public_anon_key text := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdsa3pqY2l1b3FkY2Zra2F2aW9qIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc2NjU3MDUsImV4cCI6MjEwMzI0MTcwNX0.eWPsiQNbjOtU7Q7C0PXDyLYRqqrNdv-YRza1B3m3FQ4';
begin
  -- Dispatcher runs hourly 05:30–21:30 WAT. Start checking at 06:45,
  -- and stop after 21:45 so the overnight quiet period never pages.
  if local_now::time < time '06:45' or local_now::time > time '21:45' then
    return;
  end if;

  select j.active into cron_is_active
  from cron.job j
  where j.jobid = 1;

  select d.status into last_cron_status
  from cron.job_run_details d
  where d.jobid = 1
  order by d.start_time desc
  limit 1;

  -- Successful dispatcher responses contain the watHour field. This avoids
  -- confusing app-monitor's own HTTP responses with notification dispatches.
  select r.created into last_success_at
  from net._http_response r
  where r.status_code between 200 and 299
    and r.content is not null
    and case when btrim(r.content) like '{%' then (r.content::jsonb ? 'watHour') else false end
  order by r.created desc
  limit 1;

  select r.created, r.status_code into latest_attempt_at, latest_attempt_status
  from net._http_response r
  where r.content is not null
    and case when btrim(r.content) like '{%' then (r.content::jsonb ? 'watHour') else false end
  order by r.created desc
  limit 1;

  is_stale := coalesce(cron_is_active, false) = false
    or last_success_at is null
    or now() - last_success_at >= interval '75 minutes';

  select * into state_row
  from private.notification_cron_monitor_state
  where monitor_name = 'push-dispatcher';

  if is_stale then
    should_alert := state_row.monitor_name is null
      or state_row.was_down = false
      or state_row.last_alert_at is null
      or now() - state_row.last_alert_at >= interval '30 minutes';

    if should_alert then
      alert_payload := jsonb_build_object(
        'event_name', 'push_cron_heartbeat_missed',
        'severity', 'critical',
        'feature', 'notifications',
        'error_code', 'PUSH_CRON_HEARTBEAT_MISSED',
        'error_message', 'No successful scheduled push-dispatch response has been recorded within 75 minutes. The notification cron may be stopped, delayed, or failing.',
        'route', 'Supabase pg_cron -> /api/send-notifications',
        'app_version', 'database-heartbeat',
        'metadata', jsonb_build_object(
          'checked_at_wat', local_now,
          'last_successful_dispatch_at', last_success_at,
          'latest_dispatch_attempt_at', latest_attempt_at,
          'latest_dispatch_http_status', latest_attempt_status,
          'latest_cron_run_status', last_cron_status,
          'cron_job_active', coalesce(cron_is_active, false),
          'stale_threshold_minutes', 75
        )
      );

      perform net.http_post(
        url := 'https://glkzjciuoqdcfkkavioj.supabase.co/functions/v1/app-monitor',
        body := alert_payload,
        headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', public_anon_key),
        timeout_milliseconds := 5000
      );

      insert into private.notification_cron_monitor_state
        (monitor_name, was_down, last_alert_at, updated_at)
      values ('push-dispatcher', true, now(), now())
      on conflict (monitor_name) do update
        set was_down = true, last_alert_at = now(), updated_at = now();
    end if;
  elsif coalesce(state_row.was_down, false) then
    alert_payload := jsonb_build_object(
      'event_name', 'push_cron_heartbeat_recovered',
      'severity', 'error',
      'feature', 'notifications',
      'error_code', 'PUSH_CRON_HEARTBEAT_RECOVERED',
      'error_message', 'The scheduled push-dispatcher heartbeat has recovered. Successful HTTP responses are being recorded again.',
      'route', 'Supabase pg_cron -> /api/send-notifications',
      'app_version', 'database-heartbeat',
      'metadata', jsonb_build_object(
        'recovered_at_wat', local_now,
        'last_successful_dispatch_at', last_success_at,
        'latest_cron_run_status', last_cron_status
      )
    );

    perform net.http_post(
      url := 'https://glkzjciuoqdcfkkavioj.supabase.co/functions/v1/app-monitor',
      body := alert_payload,
      headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', public_anon_key),
      timeout_milliseconds := 5000
    );

    update private.notification_cron_monitor_state
    set was_down = false, updated_at = now()
    where monitor_name = 'push-dispatcher';
  end if;
end;
$$;

revoke all on function private.check_push_notification_cron_heartbeat() from public, anon, authenticated;

select cron.unschedule(jobid)
from cron.job
where jobname = 'crediq-push-cron-heartbeat';

select cron.schedule(
  'crediq-push-cron-heartbeat',
  '*/15 * * * *',
  'select private.check_push_notification_cron_heartbeat();'
);
