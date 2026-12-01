// Checks caregiver "dose not marked" alert detection against a LOCAL stack.
//   supabase start && node supabase/tests/alerts-check.mjs
// Uses no push tokens, so nothing is sent to Expo.
import { execSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

const status = JSON.parse(execSync('supabase status -o json', { stdio: ['ignore', 'pipe', 'ignore'] }).toString());
const URL = status.API_URL;
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(URL)) throw new Error(`Refusing to run against non-local ${URL}`);
const admin = createClient(URL, status.SECRET_KEY || status.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${detail}`}`);
  if (!ok) failures += 1;
};

async function user(email, name) {
  const { data: list } = await admin.auth.admin.listUsers();
  const old = list.users.find((u) => u.email === email);
  if (old) await admin.auth.admin.deleteUser(old.id);
  const { data, error } = await admin.auth.admin.createUser({ email, password: 'test-password-123', email_confirm: true, user_metadata: { full_name: name } });
  if (error) throw error;
  const db = createClient(URL, status.PUBLISHABLE_KEY || status.ANON_KEY, { auth: { persistSession: false } });
  await db.auth.signInWithPassword({ email, password: 'test-password-123' });
  return { id: data.user.id, db };
}

const TZ = 'Asia/Kolkata';
const patient = await user('alert-patient@equihealth.test', 'Asha');
const cg = await user('alert-caregiver@equihealth.test', 'Ravi');
await patient.db.from('profiles').update({ timezone: TZ, updated_at: new Date().toISOString() }).eq('id', patient.id);
await cg.db.from('profiles').update({ language: 'hi', updated_at: new Date().toISOString() }).eq('id', cg.id);
{
  await patient.db.from('profiles').update({ timezone: 'Not/AZone', updated_at: new Date(Date.now() + 1000).toISOString() }).eq('id', patient.id);
  const { data } = await patient.db.from('profiles').select('timezone').eq('id', patient.id).single();
  check('invalid time zone is rejected (kept previous)', data.timezone === TZ, data.timezone);
}

// Link them
const { data: inv } = await patient.db.rpc('create_invite');
await cg.db.rpc('accept_invite', { invite_code: inv[0].code });

// A dose 90 minutes ago in the patient's zone, schedule created a day earlier
const at = new Date();
const dueAt = new Date(at.getTime() - 90 * 60000);
const local = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(dueAt);
const scheduledFor = new Date(Math.floor(dueAt.getTime() / 60000) * 60000); // minute precision like the app
const dayBefore = new Date(at.getTime() - 86400000).toISOString();
const medId = crypto.randomUUID();
await patient.db.from('medications').insert({ id: medId, name: 'Metformin', dose_amount: 500, dose_unit: 'mg', created_at: dayBefore });
const { error: sErr } = await patient.db.from('med_schedules').insert({ medication_id: medId, time_of_day: local, created_at: dayBefore });
if (sErr) throw sErr;

const pending = async (when = at) => {
  const { data, error } = await admin.rpc('pending_dose_alerts', { at_time: when.toISOString() });
  if (error) throw error;
  return data.filter((r) => r.patient_id === patient.id);
};

let rows = await pending();
check('unmarked dose past 60 min grace -> 1 alert', rows.length === 1, JSON.stringify(rows));
check('alert has Hindi-speaking caregiver, label and late minutes',
  rows[0]?.caregiver_language === 'hi' && rows[0]?.medication_label === 'Metformin 500 mg' && rows[0]?.minutes_late >= 89 && rows[0]?.minutes_late <= 91,
  JSON.stringify(rows[0]));
check('server computes the same planned instant as the app', Math.abs(Date.parse(rows[0]?.scheduled_for) - scheduledFor.getTime()) < 1000, `${rows[0]?.scheduled_for} vs ${scheduledFor.toISOString()}`);

check('not yet due at 45 min late', (await pending(new Date(dueAt.getTime() + 45 * 60000))).length === 0);

// Taken -> no alert; undo -> alert again
const logId = crypto.randomUUID();
await patient.db.from('dose_logs').insert({ id: logId, medication_id: medId, scheduled_for: rows[0].scheduled_for, status: 'taken', logged_at: at.toISOString() });
check('taken dose -> no alert', (await pending()).length === 0);
await patient.db.from('dose_logs').update({ deleted_at: at.toISOString(), updated_at: new Date(Date.now() + 2000).toISOString() }).eq('id', logId);
check('undone dose -> alert again', (await pending()).length === 1);

// Caregiver's settings
await cg.db.from('caregiver_links').update({ grace_minutes: 120 }).eq('patient_id', patient.id);
check('caregiver grace 2 h -> no alert yet', (await pending()).length === 0);
await cg.db.from('caregiver_links').update({ grace_minutes: 60, alerts_enabled: false }).eq('patient_id', patient.id);
check('alerts switched off -> no alert', (await pending()).length === 0);
await cg.db.from('caregiver_links').update({ alerts_enabled: true }).eq('patient_id', patient.id);

// Sending records once
{
  const { data: n1 } = await admin.rpc('send_dose_alerts', { at_time: at.toISOString() });
  const { data: n2 } = await admin.rpc('send_dose_alerts', { at_time: at.toISOString() });
  check('send records the alert once', n1 >= 1 && n2 === 0, `first=${n1} second=${n2}`);
  const { data: mine } = await cg.db.from('dose_alerts').select('medication_id');
  check('caregiver can see their alert history', mine?.length === 1);
  const { data: theirs } = await patient.db.from('dose_alerts').select('id');
  check('patient cannot read caregiver alert rows', theirs?.length === 0);
}

// Not callable from the app
{
  const { error } = await cg.db.rpc('pending_dose_alerts', {});
  check('app users cannot call pending_dose_alerts', !!error);
  const { error: e2 } = await cg.db.rpc('send_dose_alerts', {});
  check('app users cannot call send_dose_alerts', !!e2);
}

// A schedule created after the planned time never alerts
{
  const med2 = crypto.randomUUID();
  await patient.db.from('medications').insert({ id: med2, name: 'Losartan', created_at: at.toISOString() });
  await patient.db.from('med_schedules').insert({ medication_id: med2, time_of_day: local, created_at: at.toISOString() });
  const r = (await pending()).filter((x) => x.medication_id === med2);
  check('dose planned before the medicine was added -> no alert', r.length === 0);
}

for (const u of [patient, cg]) await admin.auth.admin.deleteUser(u.id);
console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
