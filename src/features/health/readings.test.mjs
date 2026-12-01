// node src/features/health/readings.test.mjs
import assert from 'node:assert/strict';
import { buildReading, isAboveTarget, parseLegacyReading, readingAlert, readingsInRange, summarize, formatValue } from './readings.js';

const now = new Date(2026, 11, 1, 10, 0); // 1 Dec 2026, 10:00 local
const daysAgo = (n, h = 9) => { const d = new Date(now); d.setDate(d.getDate() - n); d.setHours(h, 0, 0, 0); return d.toISOString(); };
const bp = (s, d, n) => ({ kind: 'bp', systolic: s, diastolic: d, measured_at: daysAgo(n) });
const readings = [
  bp(132, 84, 0), bp(128, 82, 1), bp(141, 90, 3), bp(126, 78, 6), bp(150, 95, 7), bp(120, 76, 29), bp(118, 70, 30),
  { kind: 'glucose', glucose_mgdl: 121, glucose_context: 'fasting', measured_at: daysAgo(0) },
  { ...bp(200, 100, 0), deleted_at: daysAgo(0) }
];

const week = readingsInRange(readings, 'bp', 'week', now);
assert.equal(week.length, 4, 'week = today + previous 6 days, excludes deleted');
assert.ok(week[0].measured_at < week[3].measured_at, 'sorted oldest first');
const month = readingsInRange(readings, 'bp', 'month', now);
assert.equal(month.length, 6, 'month = 30 days');

const s = summarize('bp', week);
assert.deepEqual(s.avg, { systolic: 132, diastolic: 84 });
assert.equal(s.above, 3, '132/84, 141/90 above; 128/82 above (diastolic >= 80); 126/78 ok');
assert.equal(formatValue(s.latest), '132/84');

assert.equal(isAboveTarget({ kind: 'glucose', glucose_mgdl: 131, glucose_context: 'fasting' }), true);
assert.equal(isAboveTarget({ kind: 'glucose', glucose_mgdl: 170, glucose_context: 'after_meal' }), false);
assert.equal(isAboveTarget({ kind: 'cholesterol', ldl: 99 }), false);

assert.equal(readingAlert({ kind: 'bp', systolic: 182, diastolic: 100 }).level, 'urgent');
assert.equal(readingAlert({ kind: 'bp', systolic: 150, diastolic: 121 }).level, 'urgent');
assert.equal(readingAlert({ kind: 'bp', systolic: 85, diastolic: 55 }).key, 'alertBpLow');
assert.equal(readingAlert({ kind: 'bp', systolic: 128, diastolic: 82 }), null);
assert.equal(readingAlert({ kind: 'glucose', glucose_mgdl: 50 }).level, 'urgent');
assert.equal(readingAlert({ kind: 'glucose', glucose_mgdl: 65 }).key, 'alertGlucoseLow');
assert.equal(readingAlert({ kind: 'glucose', glucose_mgdl: 320 }).key, 'alertGlucoseVeryHigh');

assert.deepEqual(buildReading('bp', { systolic: '128', diastolic: '82', pulse: '' }).row, { kind: 'bp', systolic: 128, diastolic: 82, pulse: null });
assert.equal(buildReading('bp', { systolic: '82', diastolic: '128' }).error, 'readingErrBpOrder');
assert.equal(buildReading('bp', { systolic: '1280', diastolic: '82' }).error, 'readingErrBp');
assert.equal(buildReading('bp', { systolic: 'abc', diastolic: '82' }).error, 'readingErrBp');
assert.equal(buildReading('glucose', { glucose: '121', glucoseContext: 'fasting' }).row.glucose_mgdl, 121);
assert.equal(buildReading('glucose', { glucose: '' }).error, 'readingErrGlucose');
assert.equal(buildReading('cholesterol', { ldl: '95', hdl: '1000' }).error, 'readingErrChol');

assert.deepEqual(parseLegacyReading('bloodPressure', { value: '128/82', note: 'Morning', createdAt: '2026-11-20T08:00:00Z' }),
  { kind: 'bp', systolic: 128, diastolic: 82, pulse: null, measured_at: '2026-11-20T08:00:00Z', note: 'Morning' });
assert.equal(parseLegacyReading('bloodGlucose', { value: '121 mg/dL', createdAt: 'x' }).glucose_mgdl, 121);
assert.equal(parseLegacyReading('cholesterol', { value: 'LDL 95' }).ldl, 95);
assert.equal(parseLegacyReading('bloodPressure', { value: 'garbage' }), null);
console.log('readings: all assertions passed');
