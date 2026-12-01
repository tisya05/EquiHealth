-- Caregiver "dose not marked" alerts.
--
-- Every 5 minutes (pg_cron) the server works out, in the PATIENT's time zone,
-- which scheduled doses are past each caregiver's grace window with no taken /
-- skipped log, records one alert per caregiver per dose, and sends it to the
-- caregiver's Android phones through Expo's push service (pg_net). iPhones get
-- no push (no paid Apple account); caregivers there see status in the app.
-- Wording says "not marked yet", never "missed": the patient may simply be
-- offline and not synced.

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- Profiles store the phone's IANA time zone (set by the app). Guard against
-- bad values, which would break the whole alert run.
create or replace function public.guard_profile_timezone()
returns trigger
language plpgsql
as $$
begin
  if new.timezone is null or not exists (select 1 from pg_timezone_names where name = new.timezone) then
    new.timezone := coalesce(old.timezone, 'America/New_York');
  end if;
  return new;
end;
$$;

create trigger profiles_timezone_guard before insert or update of timezone on public.profiles
  for each row execute function public.guard_profile_timezone();

-- One row per alert sent (or due) so nobody is alerted twice for one dose.
create table public.dose_alerts (
  id             uuid primary key default gen_random_uuid(),
  link_id        uuid references public.caregiver_links (id) on delete cascade,
  patient_id     uuid not null references public.profiles (id) on delete cascade,
  caregiver_id   uuid not null references public.profiles (id) on delete cascade,
  medication_id  uuid not null references public.medications (id) on delete cascade,
  scheduled_for  timestamptz not null,
  push_count     int not null default 0,
  created_at     timestamptz not null default now(),
  unique (caregiver_id, medication_id, scheduled_for)
);
alter table public.dose_alerts enable row level security;
-- Caregivers may see the alerts sent to them; nobody writes through the API.
create policy dose_alerts_caregiver_read on public.dose_alerts for select to authenticated
  using (caregiver_id = (select auth.uid()));

-- Doses that should alert right now. Looks at today and yesterday in the
-- patient's zone (for doses near midnight), only the last 12 hours, never a
-- time before the schedule existed, and only links with alerts switched on.
create or replace function public.pending_dose_alerts(at_time timestamptz default now())
returns table (
  link_id uuid,
  caregiver_id uuid,
  caregiver_language text,
  patient_id uuid,
  patient_name text,
  medication_id uuid,
  medication_label text,
  scheduled_for timestamptz,
  local_time text,
  minutes_late int
)
language sql
stable
security definer
set search_path = ''
as $$
  with links as (
    select l.id as link_id, l.caregiver_id, l.patient_id, l.grace_minutes,
           p.display_name as patient_name, p.timezone as tz, c.language as caregiver_language
    from public.caregiver_links l
    join public.profiles p on p.id = l.patient_id
    join public.profiles c on c.id = l.caregiver_id
    where l.alerts_enabled
  ),
  days as (
    select links.*, d.day
    from links
    cross join lateral (values ((at_time at time zone links.tz)::date), ((at_time at time zone links.tz)::date - 1)) as d(day)
  ),
  doses as (
    select days.*, s.medication_id, s.created_at as schedule_created,
           trim(m.name || ' ' || coalesce(trim(to_char(m.dose_amount, 'FM999999990.##')) || ' ' || coalesce(m.dose_unit, ''), '')) as medication_label,
           ((days.day + s.time_of_day) at time zone days.tz) as scheduled_for
    from days
    join public.med_schedules s on s.user_id = days.patient_id and s.deleted_at is null
    join public.medications m on m.id = s.medication_id and m.deleted_at is null
    where extract(isodow from days.day)::smallint = any (s.days_of_week)
  )
  select d.link_id, d.caregiver_id, d.caregiver_language, d.patient_id, d.patient_name,
         d.medication_id, d.medication_label, d.scheduled_for,
         trim(to_char(d.scheduled_for at time zone d.tz, 'FMHH12:MI AM')) as local_time,
         floor(extract(epoch from (at_time - d.scheduled_for)) / 60)::int as minutes_late
  from doses d
  where d.scheduled_for + make_interval(mins => d.grace_minutes) <= at_time
    and d.scheduled_for > at_time - interval '12 hours'
    and d.scheduled_for >= d.schedule_created
    and not exists (
      select 1 from public.dose_logs dl
      where dl.medication_id = d.medication_id and dl.scheduled_for = d.scheduled_for and dl.deleted_at is null
    )
    and not exists (
      select 1 from public.dose_alerts a
      where a.caregiver_id = d.caregiver_id and a.medication_id = d.medication_id and a.scheduled_for = d.scheduled_for
    );
$$;

-- Records due alerts and pushes them to caregivers' Android phones.
-- Returns how many alerts were recorded.
create or replace function public.send_dose_alerts(at_time timestamptz default now())
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  tokens text[];
  title text;
  body text;
  messages jsonb;
  n int := 0;
begin
  for a in select * from public.pending_dose_alerts(at_time) loop
    insert into public.dose_alerts (link_id, patient_id, caregiver_id, medication_id, scheduled_for)
    values (a.link_id, a.patient_id, a.caregiver_id, a.medication_id, a.scheduled_for)
    on conflict do nothing;
    if not found then
      continue;
    end if;
    n := n + 1;

    select array_agg(pt.token) into tokens
    from public.push_tokens pt
    where pt.user_id = a.caregiver_id and pt.platform = 'android';
    if tokens is null then
      continue;
    end if;

    if a.caregiver_language = 'hi' then
      title := coalesce(nullif(a.patient_name, ''), 'आपके परिजन') || ' ने दवा दर्ज नहीं की';
      body := a.medication_label || ' (' || a.local_time || ') अभी तक ली गई के रूप में दर्ज नहीं है।';
    else
      title := coalesce(nullif(a.patient_name, ''), 'Your family member') || ' has not marked a medicine';
      body := a.medication_label || ' (' || a.local_time || ') is not marked as taken yet.';
    end if;

    select jsonb_agg(jsonb_build_object(
      'to', t,
      'title', title,
      'body', body,
      'sound', 'default',
      'priority', 'high',
      'channelId', 'caregiver-alerts',
      'data', jsonb_build_object('kind', 'caregiverAlert', 'patientId', a.patient_id)
    )) into messages
    from unnest(tokens) as t;

    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := messages,
      headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json')
    );
    update public.dose_alerts set push_count = cardinality(tokens)
    where caregiver_id = a.caregiver_id and medication_id = a.medication_id and scheduled_for = a.scheduled_for;
  end loop;
  return n;
end;
$$;

revoke execute on function public.pending_dose_alerts(timestamptz) from public, anon, authenticated;
revoke execute on function public.send_dose_alerts(timestamptz) from public, anon, authenticated;

-- Run every 5 minutes (re-running this migration replaces the job).
select cron.schedule('equihealth-dose-alerts', '*/5 * * * *', $$select public.send_dose_alerts()$$);

-- Caregiver screens also update live when medicines or times change.
alter publication supabase_realtime add table public.medications;
alter publication supabase_realtime add table public.med_schedules;
