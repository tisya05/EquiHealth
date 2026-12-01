// Pure health-reading logic (no React Native), shared by the patient's Health
// tab and the caregiver view. Targets are general guideline values; the UI
// always says the person's doctor may set different ones.
//   Blood pressure: below 130/80 (AHA/ACC 2017)
//   Glucose: fasting 80-130 mg/dL, 1-2 h after a meal below 180 (ADA)
//   LDL cholesterol: below 100 mg/dL

export const KINDS = ['bp', 'glucose', 'cholesterol'];
export const TARGETS = {
  bp: { systolic: 130, diastolic: 80 },
  glucose: { fastingLow: 80, fastingHigh: 130, afterMealHigh: 180 },
  cholesterol: { ldl: 100 }
};

// Accepted input ranges (same as the database checks).
export const LIMITS = {
  systolic: [60, 260],
  diastolic: [30, 160],
  pulse: [30, 220],
  glucose_mgdl: [20, 700],
  ldl: [10, 400],
  hdl: [5, 200],
  total_cholesterol: [50, 600]
};

const DAY = 86400000;
const toMs = (iso) => (iso ? Date.parse(String(iso).replace(/(\.\d{3})\d+/, '$1')) : 0);

export function rangeStart(range, now = new Date()) {
  const days = range === 'month' ? 30 : 7;
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return new Date(d.getTime() - (days - 1) * DAY);
}

export function readingsOfKind(readings, kind) {
  return readings
    .filter((r) => !r.deleted_at && r.kind === kind)
    .sort((a, b) => toMs(a.measured_at) - toMs(b.measured_at));
}

export function readingsInRange(readings, kind, range, now = new Date()) {
  const from = rangeStart(range, now).getTime();
  const to = now.getTime() + 60000;
  return readingsOfKind(readings, kind).filter((r) => {
    const t = toMs(r.measured_at);
    return t >= from && t <= to;
  });
}

export function isAboveTarget(r) {
  if (r.kind === 'bp') return r.systolic >= TARGETS.bp.systolic || r.diastolic >= TARGETS.bp.diastolic;
  if (r.kind === 'glucose') {
    if (r.glucose_context === 'fasting') return r.glucose_mgdl > TARGETS.glucose.fastingHigh;
    return r.glucose_mgdl >= TARGETS.glucose.afterMealHigh;
  }
  if (r.kind === 'cholesterol') return r.ldl >= TARGETS.cholesterol.ldl;
  return false;
}

export function isBelowTarget(r) {
  if (r.kind === 'glucose') return r.glucose_mgdl < 70;
  if (r.kind === 'bp') return r.systolic < 90 || r.diastolic < 60;
  return false;
}

const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + Number(b), 0) / xs.length) : null);

export function summarize(kind, list) {
  const out = { count: list.length, above: list.filter(isAboveTarget).length, below: list.filter(isBelowTarget).length, latest: list[list.length - 1] || null };
  if (kind === 'bp') out.avg = { systolic: avg(list.map((r) => r.systolic)), diastolic: avg(list.map((r) => r.diastolic)) };
  if (kind === 'glucose') out.avg = { glucose: avg(list.map((r) => r.glucose_mgdl)) };
  if (kind === 'cholesterol') out.avg = { ldl: avg(list.map((r) => r.ldl)) };
  return out;
}

export function formatValue(r) {
  if (!r) return '';
  if (r.kind === 'bp') return `${r.systolic}/${r.diastolic}`;
  if (r.kind === 'glucose') return `${r.glucose_mgdl}`;
  if (r.kind === 'cholesterol') return `${r.ldl}`;
  return '';
}

export const UNIT = { bp: 'mmHg', glucose: 'mg/dL', cholesterol: 'mg/dL' };

// Safety message for a just-entered reading, or null.
//   urgent: blood pressure 180/120 or higher, glucose below 54 mg/dL
//   warn:   low BP, low glucose (54-69), very high glucose (300+)
export function readingAlert(r) {
  if (r.kind === 'bp') {
    if (r.systolic >= 180 || r.diastolic >= 120) return { level: 'urgent', key: 'alertBpCrisis' };
    if (r.systolic < 90 || r.diastolic < 60) return { level: 'warn', key: 'alertBpLow' };
  }
  if (r.kind === 'glucose') {
    if (r.glucose_mgdl < 54) return { level: 'urgent', key: 'alertGlucoseVeryLow' };
    if (r.glucose_mgdl < 70) return { level: 'warn', key: 'alertGlucoseLow' };
    if (r.glucose_mgdl >= 300) return { level: 'warn', key: 'alertGlucoseVeryHigh' };
  }
  return null;
}

// Validates form input; returns { row } or { error: translationKey }.
export function buildReading(kind, fields) {
  const num = (v) => {
    const s = String(v ?? '').trim();
    if (!s) return null;
    const n = Number(s.replace(',', '.'));
    return Number.isFinite(n) ? Math.round(n) : NaN;
  };
  const inRange = (key, n) => n !== null && !Number.isNaN(n) && n >= LIMITS[key][0] && n <= LIMITS[key][1];
  const optional = (key, n) => n === null || inRange(key, n);

  if (kind === 'bp') {
    const systolic = num(fields.systolic);
    const diastolic = num(fields.diastolic);
    const pulse = num(fields.pulse);
    if (!inRange('systolic', systolic) || !inRange('diastolic', diastolic)) return { error: 'readingErrBp' };
    if (systolic <= diastolic) return { error: 'readingErrBpOrder' };
    if (!optional('pulse', pulse)) return { error: 'readingErrPulse' };
    return { row: { kind, systolic, diastolic, pulse } };
  }
  if (kind === 'glucose') {
    const g = num(fields.glucose);
    if (!inRange('glucose_mgdl', g)) return { error: 'readingErrGlucose' };
    return { row: { kind, glucose_mgdl: g, glucose_context: fields.glucoseContext || 'other' } };
  }
  if (kind === 'cholesterol') {
    const ldl = num(fields.ldl);
    const hdl = num(fields.hdl);
    const total = num(fields.total);
    if (!inRange('ldl', ldl)) return { error: 'readingErrLdl' };
    if (!optional('hdl', hdl) || !optional('total_cholesterol', total)) return { error: 'readingErrChol' };
    return { row: { kind, ldl, hdl, total_cholesterol: total } };
  }
  return { error: 'readingErrGeneric' };
}

// Old phone-only logs ({ value: "128/82" | "121 mg/dL" | "LDL 95", note, createdAt })
// -> health_readings rows (without id/user). Returns null if unparseable.
export function parseLegacyReading(metricKey, entry) {
  const v = String(entry?.value || '');
  const measured_at = entry?.createdAt || new Date().toISOString();
  const note = entry?.note ? String(entry.note).slice(0, 300) : null;
  let built;
  if (metricKey === 'bloodPressure') {
    const m = v.match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
    if (!m) return null;
    built = buildReading('bp', { systolic: m[1], diastolic: m[2] });
  } else if (metricKey === 'bloodGlucose') {
    const m = v.match(/(\d{2,3})/);
    if (!m) return null;
    built = buildReading('glucose', { glucose: m[1], glucoseContext: 'other' });
  } else if (metricKey === 'cholesterol') {
    const m = v.match(/(\d{2,3})/);
    if (!m) return null;
    built = buildReading('cholesterol', { ldl: m[1] });
  }
  if (!built?.row) return null;
  return { ...built.row, measured_at, note };
}
