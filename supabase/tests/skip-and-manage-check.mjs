// Checks skip notifications and the "Can change my medicines" permission
// against a LOCAL stack. No push tokens are used, so nothing is sent.
//   supabase start && node supabase/tests/skip-and-manage-check.mjs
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
  const { data } = await admin.auth.admin.createUser({ email, password: 'test-password-123', email_confirm: true, user_metadata: { full_name: name } });
  const db = createClient(URL, status.PUBLISHABLE_KEY || status.ANON_KEY, { auth: { persistSession: false } });
  await db.auth.signInWithPassword({ email, password: 'test-password-123' });
  return { id: data.user.id, db };
}

const P = await user('skip-patient@equihealth.test', 'Asha');
const C = await user('skip-caregiver@equihealth.test', 'Ravi');
const C2 = await user('skip-caregiver2@equihealth.test', 'Priya');
for (const c of [C, C2]) {
  const { data: inv } = await P.db.rpc('create_invite');
  await c.db.rpc('accept_invite', { invite_code: inv[0].code });
}
await C2.db.from('caregiver_links').update({ alerts_enabled: false }).eq('patient_id', P.id);
const med = crypto.randomUUID();
await P.db.from('medications').insert({ id: med, name: 'Metformin', dose_amount: 500, dose_unit: 'mg' });

// ---- Permission: caregiver editing medicines ----
{
  const { error } = await C.db.from('medications').insert({ user_id: P.id, name: 'Sneaky' });
  check('caregiver cannot add medicines by default', !!error);
  const { error: e1 } = await C.db.from('caregiver_links').update({ can_manage_meds: true }).eq('patient_id', P.id);
  check('caregiver cannot grant themselves permission', !!e1);
  const { error: e2 } = await P.db.from('caregiver_links').update({ can_manage_meds: true }).eq('caregiver_id', C.id);
  check('patient grants "Can change my medicines"', !e2, e2?.message);

  const newMed = crypto.randomUUID();
  const { error: e3 } = await C.db.from('medications').insert({ id: newMed, user_id: P.id, name: 'Losartan', dose_amount: 50, dose_unit: 'mg' });
  check('caregiver with permission adds a medicine for patient', !e3, e3?.message);
  const sid = crypto.randomUUID();
  const { error: e4 } = await C.db.from('med_schedules').insert({ id: sid, user_id: P.id, medication_id: newMed, time_of_day: '08:00', days_of_week: [1, 3, 5] });
  check('caregiver sets Mon/Wed/Fri schedule', !e4, e4?.message);
  const { error: e5 } = await C.db.from('med_schedules').update({ days_of_week: [2, 4], updated_at: new Date(Date.now() + 1000).toISOString() }).eq('id', sid);
  const { data: s } = await P.db.from('med_schedules').select('days_of_week').eq('id', sid).single();
  check('caregiver changes weekdays; patient sees Tue/Thu', !e5 && JSON.stringify(s?.days_of_week) === '[2,4]', e5?.message || JSON.stringify(s));
  const { error: e6 } = await C.db.from('med_schedules').insert({ user_id: P.id, medication_id: newMed, time_of_day: '09:00', days_of_week: [] });
  check('empty weekday list rejected', !!e6);
  const { error: e7 } = await C.db.from('dose_logs').insert({ user_id: P.id, medication_id: newMed, scheduled_for: new Date().toISOString(), status: 'taken', logged_at: new Date().toISOString() });
  check('caregiver still cannot record doses for patient', !!e7);
  const { count } = await C.db.from('medications').delete({ count: 'exact' }).eq('id', newMed);
  const { data: still } = await P.db.from('medications').select('id').eq('id', newMed);
  check('caregiver cannot hard-delete (soft delete only)', !count && still?.length === 1);
  const { error: e8 } = await C2.db.from('medications').insert({ user_id: P.id, name: 'Other caregiver' });
  check('permission is per caregiver', !!e8);
  await P.db.from('caregiver_links').update({ can_manage_meds: false }).eq('caregiver_id', C.id);
  const { error: e9 } = await C.db.from('medications').update({ name: 'X', updated_at: new Date(Date.now() + 5000).toISOString() }).eq('id', newMed).select();
  const { data: unchanged } = await P.db.from('medications').select('name').eq('id', newMed).single();
  check('permission revoked -> caregiver edits blocked', unchanged?.name === 'Losartan', e9?.message || unchanged?.name);
}

// ---- Skip notifications ----
const alerts = async (reason) => {
  const { data } = await admin.from('dose_alerts').select('caregiver_id, reason, scheduled_for').eq('patient_id', P.id).eq('reason', reason);
  return data;
};
const recent = new Date(Date.now() - 30 * 60000);
recent.setSeconds(0, 0);
const logId = crypto.randomUUID();
await P.db.from('dose_logs').insert({ id: logId, medication_id: med, scheduled_for: recent.toISOString(), status: 'skipped', skip_reason: 'ran_out', logged_at: new Date().toISOString() });
let a = await alerts('skipped');
check('skip creates an alert for the caregiver with alerts on', a.length === 1 && a[0].caregiver_id === C.id, JSON.stringify(a));
check('no alert for caregiver with alerts off', !a.some((x) => x.caregiver_id === C2.id));
await P.db.from('dose_logs').update({ deleted_at: new Date().toISOString(), updated_at: new Date(Date.now() + 1000).toISOString() }).eq('id', logId);
await P.db.from('dose_logs').update({ deleted_at: null, updated_at: new Date(Date.now() + 2000).toISOString() }).eq('id', logId);
check('undo then skip again does not alert twice', (await alerts('skipped')).length === 1);
const { error: badReason } = await P.db.from('dose_logs').insert({ medication_id: med, scheduled_for: new Date(Date.now() - 3600000).toISOString(), status: 'skipped', skip_reason: 'bored', logged_at: new Date().toISOString() });
check('unknown skip reason rejected', !!badReason);
await P.db.from('dose_logs').insert({ medication_id: med, scheduled_for: new Date(Date.now() - 3 * 86400000).toISOString(), status: 'skipped', logged_at: new Date().toISOString() });
check('old skipped dose syncing late does not alert', (await alerts('skipped')).length === 1);

// A dose first alerted as "not marked" can still be reported as skipped.
const older = new Date(Date.now() - 2 * 3600000);
older.setSeconds(0, 0);
await admin.from('dose_alerts').insert({ patient_id: P.id, caregiver_id: C.id, medication_id: med, scheduled_for: older.toISOString(), reason: 'not_marked' });
await P.db.from('dose_logs').insert({ medication_id: med, scheduled_for: older.toISOString(), status: 'skipped', logged_at: new Date().toISOString() });
check('skip after a not-marked alert still notifies', (await alerts('skipped')).length === 2);
{
  const { data: n, error } = await admin.rpc('send_dose_alerts', {});
  check('not-marked sender still works after refactor', !error && Number.isInteger(n), error?.message);
  const { error: e } = await C.db.rpc('push_to_caregiver', { caregiver: C.id, patient: P.id, title: 'x', body: 'y' });
  check('app users cannot call push_to_caregiver', !!e);
}

for (const u of [P, C, C2]) await admin.auth.admin.deleteUser(u.id);
console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
