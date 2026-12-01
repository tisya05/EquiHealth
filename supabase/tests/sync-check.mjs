// Exercises src/sync/engine.js against a LOCAL Supabase stack with two
// simulated phones for one user (offline edits, conflicts, deletes, paging).
//   supabase start && node supabase/tests/sync-check.mjs
import { execSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { createSyncEngine } from '../../src/sync/engine.js';
import { doseLogId, makeNewId } from '../../src/sync/ids.js';

const status = JSON.parse(execSync('supabase status -o json', { stdio: ['ignore', 'pipe', 'ignore'] }).toString());
const URL = status.API_URL;
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(URL)) throw new Error(`Refusing to run against non-local ${URL}`);
const admin = createClient(URL, status.SECRET_KEY || status.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${detail}`}`);
  if (!ok) failures += 1;
};

// In-memory AsyncStorage stand-in.
const memoryStorage = () => {
  const m = new Map();
  return {
    getItem: async (k) => (m.has(k) ? m.get(k) : null),
    setItem: async (k, v) => void m.set(k, v),
    removeItem: async (k) => void m.delete(k)
  };
};

// A "phone": its own storage, clock, and an on/off network switch.
async function phone(email, password, clockStart) {
  const net = { online: true };
  const fetchWithSwitch = (...args) => (net.online ? fetch(...args) : Promise.reject(new TypeError('Network request failed')));
  const client = createClient(URL, status.PUBLISHABLE_KEY || status.ANON_KEY, {
    auth: { persistSession: false },
    global: { fetch: fetchWithSwitch }
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  const clock = { t: clockStart };
  const engine = createSyncEngine({
    client,
    storage: memoryStorage(),
    userId: data.user.id,
    newId: makeNewId(),
    now: () => new Date(clock.t)
  });
  await engine.load();
  return { engine, net, clock, client, userId: data.user.id };
}

const email = 'sync@equihealth.test';
const password = 'test-password-123';
{
  const { data: list } = await admin.auth.admin.listUsers();
  const old = list.users.find((u) => u.email === email);
  if (old) await admin.auth.admin.deleteUser(old.id);
  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: 'Sync Tester' } });
  if (error) throw error;
}

// Clocks start at real time: rows created by the server (e.g. the profile) use real time.
const T0 = Date.now();
const A = await phone(email, password, T0);
const B = await phone(email, password, T0);

// 1. Offline writes queue up, then upload when back online
A.net.online = false;
const med = await A.engine.save('medications', { name: 'Metformin', dose_amount: 500, dose_unit: 'mg' });
const sched = await A.engine.save('med_schedules', { medication_id: med.id, time_of_day: '08:00' });
const scheduledFor = new Date(T0 + 5 * 3600_000).toISOString();
await A.engine.save('dose_logs', {
  id: doseLogId(med.id, scheduledFor), medication_id: med.id, schedule_id: sched.id,
  scheduled_for: scheduledFor, status: 'taken', logged_at: new Date(T0).toISOString()
});
let r = await A.engine.sync();
check('offline: sync fails without network', !r.ok);
check('offline: 3 changes waiting', A.engine.status().pending === 3, JSON.stringify(A.engine.status()));
check('offline: data readable locally', A.engine.getAll('medications').length === 1);
A.net.online = true;
r = await A.engine.sync();
check('online: sync succeeds', r.ok, r.error?.message);
check('online: outbox empty', A.engine.status().pending === 0);
{
  const { count } = await A.client.from('medications').select('*', { count: 'exact', head: true });
  check('server has the medicine', count === 1);
}

// 2. Second phone pulls everything
await B.engine.sync();
check('phone B pulls medicine, schedule, dose log',
  B.engine.getAll('medications').length === 1 && B.engine.getAll('med_schedules').length === 1 && B.engine.getAll('dose_logs').length === 1);
check('phone B pulls profile', B.engine.get('profiles', B.userId)?.display_name === 'Sync Tester');

// 3. Conflict: A edits offline FIRST (older), B edits later online -> B wins everywhere
A.net.online = false;
A.clock.t = T0 + 60_000;
await A.engine.save('medications', { id: med.id, name: 'Metformin (A, older)' });
B.clock.t = T0 + 120_000;
await B.engine.save('medications', { id: med.id, name: 'Metformin XR (B, newer)' });
await B.engine.sync();
A.net.online = true;
await A.engine.sync();
check('older offline edit loses on server', (await A.client.from('medications').select('name').eq('id', med.id).single()).data?.name === 'Metformin XR (B, newer)');
check('older offline edit replaced locally', A.engine.get('medications', med.id).name === 'Metformin XR (B, newer)', A.engine.get('medications', med.id).name);
check('no stuck outbox after losing conflict', A.engine.status().pending === 0);

// 4. Conflict the other way: A's offline edit is NEWER -> A wins
B.clock.t = T0 + 180_000;
await B.engine.save('medications', { id: med.id, dose_amount: 750 });
await B.engine.sync();
A.net.online = false;
A.clock.t = T0 + 240_000;
await A.engine.save('medications', { id: med.id, dose_amount: 1000 });
await A.engine.sync(); // offline, fails
A.net.online = true;
await A.engine.sync();
await B.engine.sync();
check('newer offline edit wins after reconnect', Number(B.engine.get('medications', med.id).dose_amount) === 1000, B.engine.get('medications', med.id).dose_amount);

// 5. Soft delete propagates
A.clock.t = T0 + 300_000;
await A.engine.remove('med_schedules', sched.id);
await A.engine.sync();
await B.engine.sync();
check('deleted schedule hidden on phone B', B.engine.getAll('med_schedules').length === 0 && !!B.engine.get('med_schedules', sched.id)?.deleted_at);

// 6. Same dose marked on both phones -> one row, newest status
A.clock.t = T0 + 400_000;
B.clock.t = T0 + 410_000;
const id1 = doseLogId(med.id, scheduledFor);
const id2 = doseLogId(med.id, new Date(scheduledFor).getTime());
check('dose id is the same on both phones', id1 === id2);
await A.engine.save('dose_logs', { id: id1, medication_id: med.id, scheduled_for: scheduledFor, status: 'taken', logged_at: new Date(A.clock.t).toISOString() });
await B.engine.save('dose_logs', { id: id2, medication_id: med.id, scheduled_for: scheduledFor, status: 'skipped', logged_at: new Date(B.clock.t).toISOString() });
await A.engine.sync();
await B.engine.sync();
await A.engine.sync();
{
  const { data } = await A.client.from('dose_logs').select('status');
  check('one dose row on server, newest status kept', data?.length === 1 && data[0].status === 'skipped', JSON.stringify(data));
  check('phone A shows newest status', A.engine.get('dose_logs', id1)?.status === 'skipped');
}

// 7. A bad row doesn't block good ones
A.clock.t = T0 + 500_000;
await A.engine.save('health_readings', { kind: 'bp', systolic: 70, diastolic: 120, measured_at: new Date(A.clock.t).toISOString() });
await A.engine.save('health_readings', { kind: 'bp', systolic: 128, diastolic: 82, measured_at: new Date(A.clock.t).toISOString() });
for (let i = 0; i < 6; i++) await A.engine.sync();
{
  const { count } = await A.client.from('health_readings').select('*', { count: 'exact', head: true });
  check('good reading uploaded despite a bad one', count === 1, `count=${count}`);
  const st = A.engine.status();
  check('bad row dropped and reported to the user', st.pending === 0 && st.rejected.length === 1 && st.rejected[0].table === 'health_readings', JSON.stringify(st));
  await A.engine.sync();
  check('report survives the next successful sync', A.engine.status().rejected.length === 1);
  await A.engine.clearRejected();
  check('report cleared after the user sees it', A.engine.status().rejected.length === 0);
}

// 8. Big batch: 600 readings from one phone all reach a brand-new phone (paging)
A.net.online = false;
for (let i = 0; i < 600; i++) {
  A.clock.t = T0 + 600_000 + i * 1000;
  await A.engine.save('health_readings', { kind: 'glucose', glucose_mgdl: 90 + (i % 60), glucose_context: 'fasting', measured_at: new Date(A.clock.t).toISOString() });
}
A.net.online = true;
await A.engine.sync();
const C = await phone(email, password, T0 + 999_999);
await C.engine.sync();
check('new phone pulls all 601 readings across pages', C.engine.getAll('health_readings').length === 601, C.engine.getAll('health_readings').length);

// 9. Profile settings sync
A.clock.t = T0 + 2_000_000;
await A.engine.save('profiles', { language: 'hi', text_scale: 1.2 });
await A.engine.sync();
await B.engine.sync();
check('profile settings sync to other phone', B.engine.get('profiles', B.userId)?.language === 'hi');

// 9b. Phone with a clock that is behind: its edit loses on the server, and the
//     phone must show the server's version instead of its own forever.
B.clock.t = T0 + 3_000_000;
await B.engine.save('medications', { id: med.id, instructions: 'with food (B, newer)' });
await B.engine.sync();
A.clock.t = T0 + 2_500_000; // A's clock is behind B's
await A.engine.save('medications', { id: med.id, instructions: 'stale (A)' });
await A.engine.sync();
check('losing edit is replaced by server version right after upload', A.engine.get('medications', med.id).instructions === 'with food (B, newer)', A.engine.get('medications', med.id).instructions);

// 10. Local cache survives an app restart
{
  const storage = memoryStorage();
  const e1 = createSyncEngine({ client: A.client, storage, userId: A.userId, newId: makeNewId() });
  await e1.load();
  await e1.sync();
  const e2 = createSyncEngine({ client: A.client, storage, userId: A.userId, newId: makeNewId() });
  await e2.load();
  check('data available offline after restart', e2.getAll('health_readings').length === 601 && e2.getAll('medications').length === 1);
}

await admin.auth.admin.deleteUser(A.userId);
console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
