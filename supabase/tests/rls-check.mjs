// Checks the access rules in supabase/migrations against a LOCAL stack.
//   supabase start          (from the repo root)
//   node supabase/tests/rls-check.mjs
// Uses the local stack's keys from `supabase status -o json`. Never point this at production.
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

async function user(email, fullName) {
  const password = 'test-password-123';
  const { data: list } = await admin.auth.admin.listUsers();
  const existing = list.users.find((u) => u.email === email);
  if (existing) await admin.auth.admin.deleteUser(existing.id);
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: fullName }
  });
  if (error) throw error;
  const client = createClient(URL, status.PUBLISHABLE_KEY || status.ANON_KEY, { auth: { persistSession: false } });
  const { error: e2 } = await client.auth.signInWithPassword({ email, password });
  if (e2) throw e2;
  return { id: data.user.id, db: client };
}

const asha = await user('asha@equihealth.test', 'Asha Sharma');
const ravi = await user('ravi@equihealth.test', 'Ravi Sharma');
const stranger = await user('stranger@equihealth.test', 'Stranger');

// Profile auto-created with the name from sign-up
{
  const { data } = await asha.db.from('profiles').select('display_name').eq('id', asha.id).single();
  check('profile created on sign-up with full_name', data?.display_name === 'Asha Sharma', JSON.stringify(data));
}

// Patient data
const medId = crypto.randomUUID();
const now = new Date();
{
  const { error } = await asha.db.from('medications').insert({ id: medId, name: 'Metformin', dose_amount: 500, dose_unit: 'mg' });
  check('patient can add a medicine', !error, error?.message);
  const { error: e2 } = await asha.db.from('med_schedules').insert({ medication_id: medId, time_of_day: '08:00' });
  check('patient can add a schedule', !e2, e2?.message);
  const { error: e3 } = await asha.db.from('dose_logs').insert({
    medication_id: medId, scheduled_for: now.toISOString(), status: 'taken', logged_at: now.toISOString()
  });
  check('patient can log a dose', !e3, e3?.message);
  const { error: e4 } = await asha.db.from('health_readings').insert({ kind: 'bp', systolic: 128, diastolic: 82, measured_at: now.toISOString() });
  check('patient can add a BP reading', !e4, e4?.message);
  const { error: e5 } = await asha.db.from('health_readings').insert({ kind: 'bp', systolic: 80, diastolic: 120, measured_at: now.toISOString() });
  check('rejects BP with bottom > top', !!e5);
}

// Last-write-wins by device time
{
  const later = new Date(now.getTime() + 60000).toISOString();
  const earlier = new Date(now.getTime() - 60000).toISOString();
  await asha.db.from('medications').update({ name: 'Metformin XR', updated_at: later }).eq('id', medId);
  await asha.db.from('medications').update({ name: 'STALE EDIT', updated_at: earlier }).eq('id', medId);
  const { data } = await asha.db.from('medications').select('name').eq('id', medId).single();
  check('older offline edit does not overwrite newer one', data?.name === 'Metformin XR', JSON.stringify(data));
}

// Strangers and not-yet-linked caregivers see nothing
{
  const { data } = await stranger.db.from('medications').select('id').eq('user_id', asha.id);
  check('stranger cannot see medicines', data?.length === 0, JSON.stringify(data));
  const { data: r } = await ravi.db.from('health_readings').select('id').eq('user_id', asha.id);
  check('unlinked caregiver cannot see readings', r?.length === 0, JSON.stringify(r));
  const { error } = await stranger.db.from('caregiver_links').insert({ patient_id: asha.id, caregiver_id: stranger.id });
  check('cannot create a link without an invite', !!error);
}

// Invite flow
let code;
{
  const { data, error } = await asha.db.rpc('create_invite');
  code = data?.[0]?.code;
  check('patient creates invite code like ABC-DEF', /^[A-Z2-9]{3}-[A-Z2-9]{3}$/.test(code || ''), error?.message || JSON.stringify(data));
  const { data: own } = await asha.db.from('care_invites').select('code');
  check('patient sees own invite', own?.length === 1);
  const { data: theirs } = await ravi.db.from('care_invites').select('code');
  check('others cannot list invites', theirs?.length === 0);
  const { error: selfErr } = await asha.db.rpc('accept_invite', { invite_code: code });
  check('patient cannot accept own invite', !!selfErr);
  const { data: prev } = await ravi.db.rpc('preview_invite', { invite_code: code.toLowerCase().replace('-', ' ') });
  check('caregiver previews invite (typed loosely)', prev?.[0]?.patient_name === 'Asha Sharma', JSON.stringify(prev));
  const { data: linkId, error: accErr } = await ravi.db.rpc('accept_invite', { invite_code: code });
  check('caregiver accepts invite', !!linkId && !accErr, accErr?.message);
  const { error: reuse } = await stranger.db.rpc('accept_invite', { invite_code: code });
  check('used invite cannot be reused', !!reuse);
}

// Linked caregiver access
{
  const { data: meds } = await ravi.db.from('medications').select('name').eq('user_id', asha.id);
  check('caregiver sees medicines', meds?.length === 1, JSON.stringify(meds));
  const { data: logs } = await ravi.db.from('dose_logs').select('status').eq('user_id', asha.id);
  check('caregiver sees dose logs', logs?.length === 1, JSON.stringify(logs));
  const { data: rd } = await ravi.db.from('health_readings').select('systolic').eq('user_id', asha.id);
  check('caregiver sees readings (shared by default)', rd?.length === 1, JSON.stringify(rd));
  const { data: prof } = await ravi.db.from('profiles').select('display_name').eq('id', asha.id);
  check('caregiver sees patient name', prof?.[0]?.display_name === 'Asha Sharma');
  const { data: prof2 } = await asha.db.from('profiles').select('display_name').eq('id', ravi.id);
  check('patient sees caregiver name', prof2?.[0]?.display_name === 'Ravi Sharma');
  const { data: strangerProf } = await stranger.db.from('profiles').select('id').eq('id', asha.id);
  check('stranger cannot see patient profile', strangerProf?.length === 0);

  const { error: w1 } = await ravi.db.from('medications').insert({ user_id: asha.id, name: 'Sneaky' });
  check('caregiver cannot add medicines for patient', !!w1);
  const { data: upd } = await ravi.db.from('dose_logs').update({ status: 'skipped' }).eq('user_id', asha.id).select();
  check('caregiver cannot change dose logs', !upd?.length, JSON.stringify(upd));
}

// Link settings: who can change what
{
  const { error: g } = await ravi.db.from('caregiver_links').update({ grace_minutes: 30 }).eq('patient_id', asha.id);
  check('caregiver changes own grace window', !g, g?.message);
  const { error: bad } = await ravi.db.from('caregiver_links').update({ grace_minutes: 45 }).eq('patient_id', asha.id);
  check('grace window limited to 15/30/60/120', !!bad);
  const { error: s1 } = await ravi.db.from('caregiver_links').update({ share_readings: true }).eq('patient_id', asha.id);
  check('caregiver cannot change share_readings... (no-op allowed)', !s1, s1?.message);
  const { error: s2 } = await ravi.db.from('caregiver_links').update({ share_readings: false }).eq('patient_id', asha.id);
  check('caregiver cannot turn off/on sharing', !!s2);
  const { error: p1 } = await asha.db.from('caregiver_links').update({ grace_minutes: 120 }).eq('caregiver_id', ravi.id);
  check("patient cannot change caregiver's grace window", !!p1);
  const { error: p2 } = await asha.db.from('caregiver_links').update({ share_readings: false }).eq('caregiver_id', ravi.id);
  check('patient turns off reading sharing', !p2, p2?.message);
  const { data: rd } = await ravi.db.from('health_readings').select('id').eq('user_id', asha.id);
  check('caregiver no longer sees readings', rd?.length === 0, JSON.stringify(rd));
  const { data: meds } = await ravi.db.from('medications').select('id').eq('user_id', asha.id);
  check('caregiver still sees medicines', meds?.length === 1);
}

// Removing the link
{
  const { error } = await asha.db.from('caregiver_links').delete().eq('caregiver_id', ravi.id);
  check('patient removes caregiver', !error, error?.message);
  const { data } = await ravi.db.from('dose_logs').select('id').eq('user_id', asha.id);
  check('removed caregiver loses access', data?.length === 0);
}

for (const u of [asha, ravi, stranger]) await admin.auth.admin.deleteUser(u.id);
console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
