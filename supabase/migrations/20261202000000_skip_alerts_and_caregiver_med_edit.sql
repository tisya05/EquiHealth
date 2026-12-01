-- 1) Caregivers may manage medicines, if the patient allows it.
-- 2) "Skipped" doses notify caregivers right away (with an optional reason).

-- ---------------------------------------------------------------------------
-- 1. Patient-controlled permission: "Can change my medicines"
-- ---------------------------------------------------------------------------
alter table public.caregiver_links add column can_manage_meds boolean not null default false;

create or replace function public.guard_caregiver_link_update()
returns trigger
language plpgsql
as $$
declare
  me uuid := auth.uid();
begin
  if new.patient_id is distinct from old.patient_id or new.caregiver_id is distinct from old.caregiver_id
     or new.created_at is distinct from old.created_at then
    raise exception 'link parties cannot change';
  end if;
  if me = old.patient_id then
    if new.grace_minutes is distinct from old.grace_minutes or new.alerts_enabled is distinct from old.alerts_enabled then
      raise exception 'only the caregiver can change their alert settings';
    end if;
  elsif me = old.caregiver_id then
    if new.share_readings is distinct from old.share_readings
       or new.relationship_label is distinct from old.relationship_label
       or new.can_manage_meds is distinct from old.can_manage_meds then
      raise exception 'only the patient can change sharing and permissions';
    end if;
  elsif me is not null then
    raise exception 'not a party to this link';
  end if;
  new.server_updated_at := now();
  return new;
end;
$$;

create or replace function public.can_manage_meds_of(patient uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.caregiver_links l
    where l.patient_id = patient and l.caregiver_id = (select auth.uid()) and l.can_manage_meds
  );
$$;

-- Caregivers with permission can add and edit (incl. soft-delete via
-- deleted_at) the patient's medicines and times. No hard deletes, and they
-- still cannot record doses for the patient.
create policy medications_caregiver_insert on public.medications for insert to authenticated
  with check (public.can_manage_meds_of(user_id));
create policy medications_caregiver_update on public.medications for update to authenticated
  using (public.can_manage_meds_of(user_id)) with check (public.can_manage_meds_of(user_id));

create policy med_schedules_caregiver_insert on public.med_schedules for insert to authenticated
  with check (
    public.can_manage_meds_of(user_id)
    and exists (select 1 from public.medications m where m.id = medication_id and m.user_id = med_schedules.user_id)
  );
create policy med_schedules_caregiver_update on public.med_schedules for update to authenticated
  using (public.can_manage_meds_of(user_id))
  with check (
    public.can_manage_meds_of(user_id)
    and exists (select 1 from public.medications m where m.id = medication_id and m.user_id = med_schedules.user_id)
  );

-- ---------------------------------------------------------------------------
-- 2. Skip reasons + immediate caregiver notification
-- ---------------------------------------------------------------------------
alter table public.dose_logs add column skip_reason text
  check (skip_reason in ('felt_unwell', 'ran_out', 'doctor_advice', 'other'));

alter table public.dose_alerts add column reason text not null default 'not_marked'
  check (reason in ('not_marked', 'skipped'));
alter table public.dose_alerts drop constraint dose_alerts_caregiver_id_medication_id_scheduled_for_key;
alter table public.dose_alerts add constraint dose_alerts_one_per_reason unique (caregiver_id, medication_id, scheduled_for, reason);

-- Sends one push to all of a caregiver's Android phones. Returns phone count.
create or replace function public.push_to_caregiver(caregiver uuid, patient uuid, title text, body text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  tokens text[];
begin
  select array_agg(pt.token) into tokens
  from public.push_tokens pt
  where pt.user_id = caregiver and pt.platform = 'android';
  if tokens is null then
    return 0;
  end if;
  perform net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    body := (
      select jsonb_agg(jsonb_build_object(
        'to', t, 'title', title, 'body', body, 'sound', 'default', 'priority', 'high',
        'channelId', 'caregiver-alerts',
        'data', jsonb_build_object('kind', 'caregiverAlert', 'patientId', patient)
      ))
      from unnest(tokens) as t
    ),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json')
  );
  return cardinality(tokens);
end;
$$;

-- Not-marked alerts now use the shared sender.
create or replace function public.send_dose_alerts(at_time timestamptz default now())
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  title text;
  body text;
  sent int;
  n int := 0;
begin
  for a in select * from public.pending_dose_alerts(at_time) loop
    insert into public.dose_alerts (link_id, patient_id, caregiver_id, medication_id, scheduled_for, reason)
    values (a.link_id, a.patient_id, a.caregiver_id, a.medication_id, a.scheduled_for, 'not_marked')
    on conflict do nothing;
    if not found then
      continue;
    end if;
    n := n + 1;
    if a.caregiver_language = 'hi' then
      title := coalesce(nullif(a.patient_name, ''), 'आपके परिजन') || ' ने दवा दर्ज नहीं की';
      body := a.medication_label || ' (' || a.local_time || ') अभी तक ली गई के रूप में दर्ज नहीं है।';
    else
      title := coalesce(nullif(a.patient_name, ''), 'Your family member') || ' has not marked a medicine';
      body := a.medication_label || ' (' || a.local_time || ') is not marked as taken yet.';
    end if;
    sent := public.push_to_caregiver(a.caregiver_id, a.patient_id, title, body);
    update public.dose_alerts set push_count = sent
    where caregiver_id = a.caregiver_id and medication_id = a.medication_id and scheduled_for = a.scheduled_for and reason = 'not_marked';
  end loop;
  return n;
end;
$$;

-- Fires when a dose becomes "skipped" (new log, or changed to skipped / un-undone).
create or replace function public.notify_dose_skipped()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  l record;
  med text;
  tz text;
  patient_name text;
  local_time text;
  reason_en text;
  reason_hi text;
  title text;
  body text;
  sent int;
begin
  if new.status <> 'skipped' or new.deleted_at is not null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'skipped' and old.deleted_at is null then
    return new; -- already skipped before; nothing new to tell
  end if;
  if new.scheduled_for < now() - interval '24 hours' then
    return new; -- old record syncing late: don't alert
  end if;

  select trim(m.name || ' ' || coalesce(trim(to_char(m.dose_amount, 'FM999999990.##')) || ' ' || coalesce(m.dose_unit, ''), '')),
         p.timezone, p.display_name
    into med, tz, patient_name
  from public.medications m
  join public.profiles p on p.id = m.user_id
  where m.id = new.medication_id;
  local_time := trim(to_char(new.scheduled_for at time zone tz, 'FMHH12:MI AM'));
  reason_en := case new.skip_reason when 'felt_unwell' then ' · felt unwell' when 'ran_out' then ' · ran out' when 'doctor_advice' then ' · doctor''s advice' else '' end;
  reason_hi := case new.skip_reason when 'felt_unwell' then ' · तबीयत ठीक नहीं' when 'ran_out' then ' · दवा खत्म' when 'doctor_advice' then ' · डॉक्टर की सलाह' else '' end;

  for l in
    select cl.id, cl.caregiver_id, c.language
    from public.caregiver_links cl
    join public.profiles c on c.id = cl.caregiver_id
    where cl.patient_id = new.user_id and cl.alerts_enabled
  loop
    insert into public.dose_alerts (link_id, patient_id, caregiver_id, medication_id, scheduled_for, reason)
    values (l.id, new.user_id, l.caregiver_id, new.medication_id, new.scheduled_for, 'skipped')
    on conflict do nothing;
    if not found then
      continue;
    end if;
    if l.language = 'hi' then
      title := coalesce(nullif(patient_name, ''), 'आपके परिजन') || ' ने एक दवा छोड़ी';
      body := med || ' (' || local_time || ')' || reason_hi;
    else
      title := coalesce(nullif(patient_name, ''), 'Your family member') || ' skipped a medicine';
      body := med || ' (' || local_time || ')' || reason_en;
    end if;
    sent := public.push_to_caregiver(l.caregiver_id, new.user_id, title, body);
    update public.dose_alerts set push_count = sent
    where caregiver_id = l.caregiver_id and medication_id = new.medication_id and scheduled_for = new.scheduled_for and reason = 'skipped';
  end loop;
  return new;
end;
$$;

create trigger dose_logs_notify_skipped after insert or update on public.dose_logs
  for each row execute function public.notify_dose_skipped();

revoke execute on function public.push_to_caregiver(uuid, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.send_dose_alerts(timestamptz) from public, anon, authenticated;
revoke execute on function public.notify_dose_skipped() from public, anon, authenticated;
