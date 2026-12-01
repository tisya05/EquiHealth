// node src/features/meds/doses.test.mjs
import assert from 'node:assert/strict';
import { dosesForDay, groupByPart, formatDose, isEveryDay, normalizeTime } from './doses.js';
import { doseLogId } from '../../sync/ids.js';

const at = (h, m = 0) => { const d = new Date(2026, 10, 30, h, m); return d; }; // Mon 30 Nov 2026 local
const meds = [
  { id: 'm1', name: 'Metformin', dose_amount: 500, dose_unit: 'mg' },
  { id: 'm2', name: 'Losartan', dose_amount: '50', dose_unit: 'mg' },
  { id: 'm3', name: 'Old med', deleted_at: '2026-11-01T00:00:00Z' }
];
const created = '2026-11-01T00:00:00Z';
const schedules = [
  { id: 's1', medication_id: 'm1', time_of_day: '08:00:00', days_of_week: [1, 2, 3, 4, 5, 6, 7], created_at: created },
  { id: 's2', medication_id: 'm1', time_of_day: '20:00', days_of_week: [1, 2, 3, 4, 5, 6, 7], created_at: created },
  { id: 's3', medication_id: 'm2', time_of_day: '08:00', days_of_week: [1, 2, 3, 4, 5, 6, 7], created_at: created },
  { id: 's4', medication_id: 'm2', time_of_day: '13:00', days_of_week: [6, 7], created_at: created }, // weekends only
  { id: 's5', medication_id: 'm3', time_of_day: '09:00', created_at: created },                         // deleted med
  { id: 's6', medication_id: 'm1', time_of_day: '22:00', deleted_at: created, created_at: created }       // deleted schedule
];
const now = at(9, 15);
const losartanMorning = doseLogId('m2', at(8).toISOString());
const logs = [{ id: losartanMorning, status: 'taken', logged_at: at(8, 2).toISOString() }];

let doses = dosesForDay({ medications: meds, schedules, logs, now, doseId: doseLogId });
assert.equal(doses.length, 3, 'only active meds/schedules on matching weekdays');
const byKey = Object.fromEntries(doses.map((d) => [`${d.medication.name}@${d.time.getHours()}`, d]));
assert.equal(byKey['Losartan@8'].status, 'taken');
assert.equal(byKey['Metformin@8'].status, 'notMarked', '75 min late > 60 grace');
assert.equal(byKey['Metformin@8'].minutesLate, 75);
assert.equal(byKey['Metformin@20'].status, 'upcoming');

doses = dosesForDay({ medications: meds, schedules, logs, now, graceMinutes: 120, doseId: doseLogId });
assert.equal(doses.find((d) => d.medication.name === 'Metformin' && d.time.getHours() === 8).status, 'due', 'within 2h grace');

// Medicine added at 9:00 today: the 8:00 dose is not "not marked"
const late = [{ ...schedules[0], created_at: at(9, 0).toISOString() }];
doses = dosesForDay({ medications: meds, schedules: late, logs: [], now: at(11), doseId: doseLogId });
assert.equal(doses[0].status, 'due');

// Undo (soft-deleted log) => back to notMarked
doses = dosesForDay({ medications: meds, schedules, logs: [{ ...logs[0], deleted_at: at(9).toISOString() }], now, doseId: doseLogId });
assert.equal(doses.find((d) => d.medication.name === 'Losartan').status, 'notMarked');

// Weekend schedule appears on Saturday
const sat = new Date(2026, 10, 28, 12, 0);
doses = dosesForDay({ medications: meds, schedules, logs: [], now: sat, doseId: doseLogId });
assert.ok(doses.some((d) => d.scheduleId === 's4'));

const groups = groupByPart(dosesForDay({ medications: meds, schedules, logs, now, doseId: doseLogId }));
assert.deepEqual(groups.map((g) => g.part), ['morning', 'evening']);
assert.equal(formatDose(meds[1]), '50 mg');
assert.equal(formatDose({ dose_amount: 2.5, dose_unit: 'ml' }), '2.5 ml');
assert.equal(isEveryDay([7, 1, 2, 3, 4, 5, 6]), true);
assert.equal(isEveryDay([1, 3]), false);
assert.equal(normalizeTime('8:5:00'), '08:05');
console.log('doses: all assertions passed');
