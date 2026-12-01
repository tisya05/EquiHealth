// Demo data: a patient and a caregiver, already linked, with medicines, two
// weeks of dose history and health readings, so the app looks lived-in.
//
//   node supabase/seed-demo.mjs                 # local stack (supabase start)
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SECRET_KEY=... \
//     node supabase/seed-demo.mjs --remote      # a hosted project
//
// Re-running replaces the two demo accounts (and only them). The secret key
// is needed to create confirmed accounts; never commit it.
import { execSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { doseLogId } from '../src/sync/ids.js';

const remote = process.argv.includes('--remote');
let URL, SECRET, PUBLISHABLE;
if (remote) {
  URL = process.env.SUPABASE_URL;
  SECRET = process.env.SUPABASE_SECRET_KEY;
  PUBLISHABLE = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!URL || !SECRET || !PUBLISHABLE) throw new Error('Set SUPABASE_URL, SUPABASE_SECRET_KEY and SUPABASE_PUBLISHABLE_KEY');
} else {
  const st = JSON.parse(execSync('supabase status -o json', { stdio: ['ignore', 'pipe', 'ignore'] }).toString());
  URL = st.API_URL;
  SECRET = st.SECRET_KEY || st.SERVICE_ROLE_KEY;
  PUBLISHABLE = st.PUBLISHABLE_KEY || st.ANON_KEY;
}

const TZ = process.env.DEMO_TZ || Intl.DateTimeFormat().resolvedOptions().timeZone;
process.env.TZ = TZ; // local-date math below happens in the demo time zone
const PASSWORD = process.env.DEMO_PASSWORD || 'EquiHealthDemo1';
const PATIENT = { email: 'demo.patient@equihealth.app', name: 'Asha Sharma' };
const CAREGIVER = { email: 'demo.caregiver@equihealth.app', name: 'Ravi Sharma' };

const admin = createClient(URL, SECRET, { auth: { persistSession: false } });
const DAY = 86400000;
const now = new Date();

// Small deterministic random so re-runs look the same.
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const jitter = (n) => Math.round((rand() - 0.5) * 2 * n);

async function freshUser({ email, name }) {
  for (let page = 1; page < 20; page++) {
    const { data } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    const old = data.users.find((u) => u.email === email);
    if (old) {
      await admin.auth.admin.deleteUser(old.id);
      break;
    }
    if (data.users.length < 200) break;
  }
  const { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } });
  if (error) throw error;
  const db = createClient(URL, PUBLISHABLE, { auth: { persistSession: false } });
  const { error: e2 } = await db.auth.signInWithPassword({ email, password: PASSWORD });
  if (e2) throw e2;
  return { id: data.user.id, db };
}

const check = ({ error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
};

const localAt = (daysAgo, hh, mm = 0) => {
  const d = new Date(now);
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hh, mm, 0, 0);
  return d;
};

const patient = await freshUser(PATIENT);
const caregiver = await freshUser(CAREGIVER);
const longAgo = new Date(now.getTime() - 30 * DAY).toISOString();

// Profiles: mark setup done (updated_at after created_at) and set the zone.
check(await patient.db.from('profiles').update({
  display_name: PATIENT.name, language: 'en', conditions: ['hypertension', 'diabetes'], text_scale: 1.14, timezone: TZ, updated_at: new Date().toISOString()
}).eq('id', patient.id), 'patient profile');
check(await caregiver.db.from('profiles').update({
  display_name: CAREGIVER.name, language: 'en', conditions: ['hypertension'], text_scale: 1, timezone: TZ, updated_at: new Date().toISOString()
}).eq('id', caregiver.id), 'caregiver profile');

// Medicines and daily times (created a month ago, so history counts).
const meds = [
  { name: 'Losartan', dose_amount: 50, dose_unit: 'mg', instructions: null, times: ['08:00'] },
  { name: 'Metformin', dose_amount: 500, dose_unit: 'mg', instructions: 'Take with food', times: ['08:00', '20:00'] },
  { name: 'Atorvastatin', dose_amount: 10, dose_unit: 'mg', instructions: null, times: ['21:00'] }
];
const schedules = [];
for (const m of meds) {
  const id = crypto.randomUUID();
  check(await patient.db.from('medications').insert({
    id, name: m.name, dose_amount: m.dose_amount, dose_unit: m.dose_unit, instructions: m.instructions, created_at: longAgo, updated_at: longAgo
  }), `medicine ${m.name}`);
  for (const time of m.times) {
    const sid = crypto.randomUUID();
    check(await patient.db.from('med_schedules').insert({ id: sid, medication_id: id, time_of_day: time, created_at: longAgo, updated_at: longAgo }), 'schedule');
    schedules.push({ id: sid, medication_id: id, name: m.name, time });
  }
}

// Dose history: 14 days, mostly taken a little late, a few skipped/unmarked.
// The most recent dose that is at least 70 minutes past is left UNMARKED, so
// the caregiver sees "Not marked yet" and (Android, within ~5 min) gets an
// alert whenever the demo is seeded.
const plannedTimes = [];
for (const daysAgo of [1, 0]) {
  for (const s of schedules) {
    const [hh, mm] = s.time.split(':').map(Number);
    plannedTimes.push({ s, at: localAt(daysAgo, hh, mm) });
  }
}
const showcase = plannedTimes
  .filter((x) => x.at.getTime() <= now.getTime() - 70 * 60000)
  .sort((a, b) => b.at - a.at)[0];
const logs = [];
for (let daysAgo = 14; daysAgo >= 0; daysAgo--) {
  for (const s of schedules) {
    const [hh, mm] = s.time.split(':').map(Number);
    const planned = localAt(daysAgo, hh, mm);
    if (planned > now) continue;
    if (showcase && showcase.s.id === s.id && showcase.at.getTime() === planned.getTime()) continue;
    const r = rand();
    if (daysAgo > 0 && r < 0.06) continue; // never marked
    const status = daysAgo > 0 && r < 0.1 ? 'skipped' : 'taken';
    const loggedAt = new Date(planned.getTime() + Math.max(0, 5 + jitter(25)) * 60000);
    logs.push({
      id: doseLogId(s.medication_id, planned.toISOString()),
      medication_id: s.medication_id,
      schedule_id: s.id,
      scheduled_for: planned.toISOString(),
      status,
      logged_at: loggedAt.toISOString(),
      updated_at: loggedAt.toISOString()
    });
  }
}
check(await patient.db.from('dose_logs').insert(logs), 'dose logs');

// Readings: morning BP daily trending down slightly, glucose most days,
// two cholesterol results.
const readings = [];
for (let daysAgo = 29; daysAgo >= 0; daysAgo--) {
  const trend = daysAgo / 29; // 1 -> 0
  const morning = localAt(daysAgo, 7, 30 + jitter(10));
  if (morning > now) continue;
  if (daysAgo <= 14 || rand() < 0.5) {
    const sys = Math.round(128 + 10 * trend + jitter(6));
    const dia = Math.round(81 + 6 * trend + jitter(4));
    readings.push({ kind: 'bp', systolic: sys, diastolic: dia, pulse: 70 + jitter(6), measured_at: morning.toISOString() });
  }
  if (rand() < 0.7) {
    readings.push({ kind: 'glucose', glucose_mgdl: Math.round(118 + 12 * trend + jitter(14)), glucose_context: 'fasting', measured_at: new Date(morning.getTime() + 10 * 60000).toISOString() });
  }
  if (rand() < 0.25) {
    const afterLunch = localAt(daysAgo, 14, 15);
    if (afterLunch < now) readings.push({ kind: 'glucose', glucose_mgdl: 150 + jitter(25), glucose_context: 'after_meal', measured_at: afterLunch.toISOString() });
  }
}
// One high BP so the chart and "above target" count have something to show.
readings.push({ kind: 'bp', systolic: 146, diastolic: 92, pulse: 78, measured_at: localAt(3, 19, 0).toISOString(), note: 'After a salty dinner' });
readings.push({ kind: 'cholesterol', ldl: 118, hdl: 46, total_cholesterol: 196, measured_at: localAt(27, 10, 0).toISOString(), note: 'Lab report' });
readings.push({ kind: 'cholesterol', ldl: 104, hdl: 48, total_cholesterol: 182, measured_at: localAt(5, 10, 0).toISOString(), note: 'Lab report' });
check(await patient.db.from('health_readings').insert(readings.map((r) => ({ ...r, updated_at: r.measured_at }))), 'readings');

// Link the caregiver through the normal invite flow.
const { data: inv, error: invErr } = await patient.db.rpc('create_invite');
if (invErr) throw invErr;
const { error: accErr } = await caregiver.db.rpc('accept_invite', { invite_code: inv[0].code });
if (accErr) throw accErr;
check(await patient.db.from('caregiver_links').update({ relationship_label: 'son' }).eq('caregiver_id', caregiver.id), 'link label');

console.log(`Demo data ready on ${URL} (time zone ${TZ})`);
console.log(`  Patient:   ${PATIENT.email}  /  ${PASSWORD}   (${meds.length} medicines, ${logs.length} dose logs, ${readings.length} readings)`);
console.log(`  Caregiver: ${CAREGIVER.email}  /  ${PASSWORD}   (linked; sees Asha's medicines and readings)`);
if (showcase) console.log(`  Left unmarked for the demo: ${showcase.s.name} at ${showcase.at.toLocaleString()}`);
process.exit(0);
