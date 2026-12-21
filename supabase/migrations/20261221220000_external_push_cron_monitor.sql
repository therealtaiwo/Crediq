create or replace function public.get_push_notification_cron_status()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, cron, net
as $$
declare
  local_now timestamp without time zone := timezone('Africa/Lagos', now());
  cron_is_active boolean;
  last_success_at timestamptz;
  last_attempt_at timestamptz;
  last_attempt_status integer;
  latest_cron_status text;
  is_expected_window boolean;
  healthy boolean;
begin
  select j.active into cron_is_active
  from cron.job j where j.jobid = 1;

  select d.status into latest_cron_status
  from cron.job_run_details d
  where d.jobid = 1 order by d.start_time desc limit 1;

  select r.created into last_success_at
  from net._http_response r
  where r.status_code between 200 and 299
    and r.content is not null
    and case when btrim(r.content) like '{%' then (r.content::jsonb ? 'watHour') else false end
  order by r.created desc limit 1;

  select r.created, r.status_code into last_attempt_at, last_attempt_status
  from net._http_response r
  where r.content is not null
    and case when btrim(r.content) like '{%' then (r.content::jsonb ? 'watHour') else false end
  order by r.created desc limit 1;

  is_expected_window := local_now::time >= time '06:45' and local_now::time <= time '21:45';
  healthy := case
    when not is_expected_window then coalesce(cron_is_active, false)
    else coalesce(cron_is_active, false)
      and last_success_at is not null
      and now() - last_success_at < interval '75 minutes'
  end;

  return jsonb_build_object(
    'healthy', healthy,
    'cron_active', coalesce(cron_is_active, false),
    'expected_window', is_expected_window,
    'last_success_at', last_success_at,
    'last_attempt_at', last_attempt_at,
    'last_attempt_status', last_attempt_status,
    'latest_cron_status', latest_cron_status,
    'checked_at_wat', local_now,
    'stale_threshold_minutes', 75
  );
end;
$$;

revoke all on function public.get_push_notification_cron_status() from public, anon, authenticated;
grant execute on function public.get_push_notification_cron_status() to service_role;
