-- EquiHealth initial schema
--
-- Design notes
-- * Offline-first sync: the app creates row ids itself (uuid), deletes are soft
--   (`deleted_at`), `updated_at` is the DEVICE time of the edit and decides
--   last-write-wins, and `server_updated_at` is set by the server on every write
--   so a device can pull "everything changed since my last sync".
-- * Caregivers: a patient <-> caregiver link is many-to-many. Caregivers can
--   read the patient's medicines, schedules and dose logs; readings only when the
--   patient leaves `share_readings` on. Links are created only by redeeming an
--   invite code through `accept_invite()`.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Shared trigger: stamp server time, and enforce last-write-wins by device time
-- ---------------------------------------------------------------------------
create or replace function public.sync_stamp()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    -- An older offline edit arrived after a newer one: keep the newer row.
    return old;
  end if;
  new.server_updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user, created automatically on sign-up)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  display_name      text not null default '' check (char_length(display_name) <= 80),
  language          text not null default 'en' check (language in ('en', 'hi')),
  text_scale        numeric(3, 2) not null default 1 check (text_scale between 0.9 and 1.4),
  conditions        text[] not null default '{hypertension}'
                    check (conditions <@ array['hypertension', 'diabetes']::text[]),
  timezone          text not null default 'America/New_York',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  server_updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Medicines, their daily times, and taken/skipped logs
-- ---------------------------------------------------------------------------
create table public.medications (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name              text not null check (char_length(name) between 1 and 120),
  dose_amount       numeric check (dose_amount > 0),
  dose_unit         text check (dose_unit in ('mg', 'mcg', 'g', 'ml', 'tablet', 'capsule', 'units', 'puff', 'drop')),
  instructions      text check (char_length(instructions) <= 200),
  reminders_enabled boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  server_updated_at timestamptz not null default now(),
  deleted_at        timestamptz
);
create index medications_user_sync on public.medications (user_id, server_updated_at);

create table public.med_schedules (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  medication_id     uuid not null references public.medications (id) on delete cascade,
  time_of_day       time not null,
  -- ISO weekdays 1 = Monday .. 7 = Sunday. Default: every day.
  days_of_week      smallint[] not null default '{1,2,3,4,5,6,7}'
                    check (days_of_week <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[] and cardinality(days_of_week) > 0),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  server_updated_at timestamptz not null default now(),
  deleted_at        timestamptz
);
create index med_schedules_user_sync on public.med_schedules (user_id, server_updated_at);
create index med_schedules_medication on public.med_schedules (medication_id);

create table public.dose_logs (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  medication_id     uuid not null references public.medications (id) on delete cascade,
  schedule_id       uuid references public.med_schedules (id) on delete set null,
  scheduled_for     timestamptz not null,           -- the planned dose time
  status            text not null check (status in ('taken', 'skipped')),
  logged_at         timestamptz not null,           -- when the person tapped it (device clock)
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  server_updated_at timestamptz not null default now(),
  deleted_at        timestamptz,                    -- "undo" = soft delete
  unique (medication_id, scheduled_for)
);
create index dose_logs_user_sync on public.dose_logs (user_id, server_updated_at);
create index dose_logs_user_time on public.dose_logs (user_id, scheduled_for);

-- ---------------------------------------------------------------------------
-- Health readings
-- ---------------------------------------------------------------------------
create table public.health_readings (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind              text not null check (kind in ('bp', 'glucose', 'cholesterol')),
  systolic          smallint check (systolic between 60 and 260),
  diastolic         smallint check (diastolic between 30 and 160),
  pulse             smallint check (pulse between 30 and 220),
  glucose_mgdl      smallint check (glucose_mgdl between 20 and 700),
  glucose_context   text check (glucose_context in ('fasting', 'after_meal', 'other')),
  ldl               smallint check (ldl between 10 and 400),
  hdl               smallint check (hdl between 5 and 200),
  total_cholesterol smallint check (total_cholesterol between 50 and 600),
  measured_at       timestamptz not null,
  note              text check (char_length(note) <= 300),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  server_updated_at timestamptz not null default now(),
  deleted_at        timestamptz,
  constraint reading_fields_match_kind check (
    (kind = 'bp' and systolic is not null and diastolic is not null and systolic > diastolic)
    or (kind = 'glucose' and glucose_mgdl is not null)
    or (kind = 'cholesterol' and ldl is not null)
  )
);
create index health_readings_user_sync on public.health_readings (user_id, server_updated_at);
create index health_readings_user_time on public.health_readings (user_id, kind, measured_at);

-- ---------------------------------------------------------------------------
-- Caregiver links and invites
-- ---------------------------------------------------------------------------
create table public.caregiver_links (
  id                 uuid primary key default gen_random_uuid(),
  patient_id         uuid not null references public.profiles (id) on delete cascade,
  caregiver_id       uuid not null references public.profiles (id) on delete cascade,
  relationship_label text check (char_length(relationship_label) <= 40),  -- set by patient, e.g. "son"
  share_readings     boolean not null default true,                     -- controlled by patient
  grace_minutes      smallint not null default 60 check (grace_minutes in (15, 30, 60, 120)), -- by caregiver
  alerts_enabled     boolean not null default true,                     -- controlled by caregiver
  created_at         timestamptz not null default now(),
  server_updated_at  timestamptz not null default now(),
  unique (patient_id, caregiver_id),
  check (patient_id <> caregiver_id)
);
create index caregiver_links_caregiver on public.caregiver_links (caregiver_id);

create table public.care_invites (
  code        text primary key,
  patient_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '48 hours',
  used_by     uuid references public.profiles (id) on delete set null,
  used_at     timestamptz
);

-- Expo push tokens (Android caregiver alerts).
create table public.push_tokens (
  token       text primary key,
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  platform    text not null check (platform in ('android', 'ios')),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create trigger profiles_sync        before insert or update on public.profiles        for each row execute function public.sync_stamp();
create trigger medications_sync     before insert or update on public.medications     for each row execute function public.sync_stamp();
create trigger med_schedules_sync   before insert or update on public.med_schedules   for each row execute function public.sync_stamp();
create trigger dose_logs_sync       before insert or update on public.dose_logs       for each row execute function public.sync_stamp();
create trigger health_readings_sync before insert or update on public.health_readings for each row execute function public.sync_stamp();

-- Who may change which caregiver_links columns.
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
    if new.share_readings is distinct from old.share_readings or new.relationship_label is distinct from old.relationship_label then
      raise exception 'only the patient can change sharing';
    end if;
  elsif me is not null then
    raise exception 'not a party to this link';
  end if;
  new.server_updated_at := now();
  return new;
end;
$$;

create trigger caregiver_links_guard before update on public.caregiver_links
  for each row execute function public.guard_caregiver_link_update();

-- ---------------------------------------------------------------------------
-- Helper functions used by RLS (security definer avoids recursive RLS lookups)
-- ---------------------------------------------------------------------------
create or replace function public.is_caregiver_of(patient uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.caregiver_links l
    where l.patient_id = patient and l.caregiver_id = (select auth.uid())
  );
$$;

create or replace function public.can_see_readings_of(patient uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.caregiver_links l
    where l.patient_id = patient and l.caregiver_id = (select auth.uid()) and l.share_readings
  );
$$;

create or replace function public.is_patient_of(caregiver uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.caregiver_links l
    where l.caregiver_id = caregiver and l.patient_id = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles        enable row level security;
alter table public.medications     enable row level security;
alter table public.med_schedules   enable row level security;
alter table public.dose_logs       enable row level security;
alter table public.health_readings enable row level security;
alter table public.caregiver_links enable row level security;
alter table public.care_invites    enable row level security;
alter table public.push_tokens     enable row level security;

-- profiles: see yourself, the people you care for, and your caregivers.
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_caregiver_of(id) or public.is_patient_of(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Patient-owned data: owner has full access; caregivers can read.
create policy medications_owner on public.medications for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy medications_caregiver_read on public.medications for select to authenticated
  using (public.is_caregiver_of(user_id));

create policy med_schedules_owner on public.med_schedules for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.medications m where m.id = medication_id and m.user_id = (select auth.uid()))
  );
create policy med_schedules_caregiver_read on public.med_schedules for select to authenticated
  using (public.is_caregiver_of(user_id));

create policy dose_logs_owner on public.dose_logs for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.medications m where m.id = medication_id and m.user_id = (select auth.uid()))
  );
create policy dose_logs_caregiver_read on public.dose_logs for select to authenticated
  using (public.is_caregiver_of(user_id));

create policy health_readings_owner on public.health_readings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy health_readings_caregiver_read on public.health_readings for select to authenticated
  using (public.can_see_readings_of(user_id));

-- Links: both parties can see and delete (remove / leave). Updates are column-
-- guarded by the trigger above. No insert policy: links come from accept_invite().
create policy caregiver_links_select on public.caregiver_links for select to authenticated
  using (patient_id = (select auth.uid()) or caregiver_id = (select auth.uid()));
create policy caregiver_links_update on public.caregiver_links for update to authenticated
  using (patient_id = (select auth.uid()) or caregiver_id = (select auth.uid()));
create policy caregiver_links_delete on public.caregiver_links for delete to authenticated
  using (patient_id = (select auth.uid()) or caregiver_id = (select auth.uid()));

-- Invites: only the patient sees their own codes (caregivers use the RPCs).
create policy care_invites_owner on public.care_invites for select to authenticated
  using (patient_id = (select auth.uid()));
create policy care_invites_delete on public.care_invites for delete to authenticated
  using (patient_id = (select auth.uid()));

create policy push_tokens_owner on public.push_tokens for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Invite RPCs
-- ---------------------------------------------------------------------------
-- Codes look like "K7Q-4MP": 6 characters without look-alikes (no 0/O, 1/I/L).
create or replace function public.create_invite()
returns table (code text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  me uuid := auth.uid();
  c text;
  i int;
begin
  if me is null then
    raise exception 'sign in first';
  end if;
  -- One live invite per patient: replace any unused one.
  delete from public.care_invites ci where ci.patient_id = me and ci.used_at is null;
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + (get_byte(extensions.gen_random_bytes(1), 0) % length(alphabet)), 1);
    end loop;
    c := substr(c, 1, 3) || '-' || substr(c, 4, 3);
    begin
      insert into public.care_invites (code, patient_id) values (c, me);
      exit;
    exception when unique_violation then
      -- extremely unlikely; try another code
    end;
  end loop;
  return query select ci.code, ci.expires_at from public.care_invites ci where ci.code = c;
end;
$$;

-- Normalizes user-typed codes: "k7q4mp", "K7Q 4MP" -> "K7Q-4MP".
create or replace function public.normalize_invite_code(raw text)
returns text
language sql
immutable
as $$
  select case
    when char_length(regexp_replace(upper(coalesce(raw, '')), '[^A-Z0-9]', '', 'g')) = 6 then
      substr(regexp_replace(upper(raw), '[^A-Z0-9]', '', 'g'), 1, 3) || '-' ||
      substr(regexp_replace(upper(raw), '[^A-Z0-9]', '', 'g'), 4, 3)
    else ''
  end;
$$;

-- What the caregiver sees before connecting ("Asha Sharma wants to share with you").
create or replace function public.preview_invite(invite_code text)
returns table (patient_name text, expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.display_name, ci.expires_at
  from public.care_invites ci
  join public.profiles p on p.id = ci.patient_id
  where ci.code = public.normalize_invite_code(invite_code)
    and ci.used_at is null
    and ci.expires_at > now()
    and auth.uid() is not null
    and ci.patient_id <> auth.uid();
$$;

create or replace function public.accept_invite(invite_code text)
returns uuid  -- the new link id
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  inv public.care_invites%rowtype;
  link_id uuid;
begin
  if me is null then
    raise exception 'sign in first';
  end if;
  select * into inv from public.care_invites
   where code = public.normalize_invite_code(invite_code)
   for update;
  if not found or inv.used_at is not null or inv.expires_at <= now() then
    raise exception 'invite code is invalid or expired' using errcode = 'P0002';
  end if;
  if inv.patient_id = me then
    raise exception 'you cannot use your own invite';
  end if;

  insert into public.caregiver_links (patient_id, caregiver_id)
  values (inv.patient_id, me)
  on conflict (patient_id, caregiver_id) do update set server_updated_at = now()
  returning id into link_id;

  update public.care_invites set used_by = me, used_at = now() where code = inv.code;
  return link_id;
end;
$$;

revoke execute on function public.create_invite() from anon, public;
revoke execute on function public.preview_invite(text) from anon, public;
revoke execute on function public.accept_invite(text) from anon, public;
grant execute on function public.create_invite() to authenticated;
grant execute on function public.preview_invite(text) to authenticated;
grant execute on function public.accept_invite(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: caregivers see dose logs as they happen.
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.dose_logs;
alter publication supabase_realtime add table public.health_readings;
