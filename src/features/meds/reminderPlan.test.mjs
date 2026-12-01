// node src/features/meds/reminderPlan.test.mjs
import assert from 'node:assert/strict';
import { plannedNotifications } from './reminderPlan.js';
import { doseLogId } from '../../sync/ids.js';

const now = new Date(2026, 11, 1, 9, 0); // Tue 1 Dec 2026, 09:00
const meds = [
  { id: 'm1', name: 'Metformin', dose_amount: 500, dose_unit: 'mg' },
  { id: 'm2', name: 'Losartan', dose_amount: 50, dose_unit: 'mg', reminders_enabled: false },
  { id: 'm3', name: 'Vitamin D', dose_amount: 1, dose_unit: 'tablet' }
];
const schedules = [
  { id: 's1', medication_id: 'm1', time_of_day: '08:00' },                       // every day
  { id: 's2', medication_id: 'm1', time_of_day: '20:00' },
  { id: 's3', medication_id: 'm2', time_of_day: '08:00' },                       // reminders off
  { id: 's4', medication_id: 'm3', time_of_day: '10:00', days_of_week: [1, 3, 5] } // Mon/Wed/Fri
];
const tonight = new Date(2026, 11, 1, 20, 0).toISOString();
let plan = plannedNotifications({ medications: meds, schedules, logs: [], language: 'en', now });
const doses = plan.filter((p) => p.content.data.kind === 'dose');
assert.ok(doses.every((p) => p.date > now), 'only future doses');
assert.ok(!doses.some((p) => p.content.data.medicationId === 'm2'), 'reminders-off medicine skipped');
assert.ok(!doses.some((p) => p.content.data.scheduleId === 's1' && p.date.getDate() === 1), "today's 8:00 already passed");
const vitD = doses.filter((p) => p.content.data.medicationId === 'm3').map((p) => p.date.getDay());
assert.ok(vitD.length > 0 && vitD.every((d) => [1, 3, 5].includes(d)), 'weekday schedule only on Mon/Wed/Fri');
assert.ok(plan.length <= 60, 'fits under the iOS limit');
assert.equal(plan.filter((p) => p.content.data.kind === 'keepalive').length, 1, 'one keep-alive notice');
assert.equal(new Set(plan.map((p) => p.identifier)).size, plan.length, 'unique identifiers');

// Taking tonight's dose early removes just that reminder
const withLog = plannedNotifications({ medications: meds, schedules, logs: [{ id: doseLogId('m1', tonight), status: 'taken' }], language: 'en', now });
assert.equal(withLog.length, plan.length - 1);
assert.ok(!withLog.some((p) => p.content.data.scheduledFor === tonight));
// ...and undo (soft-deleted log) brings it back
const undone = plannedNotifications({ medications: meds, schedules, logs: [{ id: doseLogId('m1', tonight), status: 'taken', deleted_at: 'x' }], language: 'en', now });
assert.equal(undone.length, plan.length);

// Many doses a day shrink the window to stay under the limit
const many = Array.from({ length: 10 }, (_, i) => ({ id: `x${i}`, medication_id: 'm1', time_of_day: `${String(8 + i).padStart(2, '0')}:30` }));
const big = plannedNotifications({ medications: meds, schedules: many, logs: [], language: 'en', now });
assert.ok(big.length <= 60, `big plan ${big.length} <= 60`);

// Changing the name/language changes identifiers (so stale text is replaced)
const hi = plannedNotifications({ medications: meds, schedules, logs: [], language: 'hi', now });
assert.ok(!hi.some((p) => plan.find((q) => q.identifier === p.identifier)), 'new ids after language change');
assert.equal(plan[0].content.data.scheduledFor, plan[0].date.toISOString(), 'exact planned time carried in data');
console.log('reminderPlan: all assertions passed');
