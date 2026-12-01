// Pure dose logic shared by the Today screen, notifications and (later) the
// caregiver view. No React Native imports, so it is testable in Node.

export const DEFAULT_GRACE_MINUTES = 60;

// Preset times offered when adding a medicine.
export const TIME_SLOTS = [
  { key: 'morning', time: '08:00' },
  { key: 'afternoon', time: '13:00' },
  { key: 'evening', time: '20:00' },
  { key: 'bedtime', time: '22:00' }
];

export const DOSE_UNITS = ['mg', 'tablet', 'capsule', 'ml', 'units', 'mcg', 'puff', 'drop', 'g'];

// "08:00" / "08:00:00" -> { h, m }
export function parseTime(t) {
  const [h, m] = String(t || '0:0').split(':').map((x) => parseInt(x, 10) || 0);
  return { h, m };
}

export const normalizeTime = (t) => {
  const { h, m } = parseTime(t);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

// ISO weekday 1 = Monday .. 7 = Sunday
export const isoWeekday = (date) => (date.getDay() === 0 ? 7 : date.getDay());

// Planned dose time for a schedule on a given local day.
export function scheduledDate(day, timeOfDay) {
  const { h, m } = parseTime(timeOfDay);
  const d = new Date(day);
  d.setHours(h, m, 0, 0);
  return d;
}

export function partOfDay(date) {
  const h = date.getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  if (h < 21) return 'evening';
  return 'night';
}

const toMs = (iso) => (iso ? Date.parse(String(iso).replace(/(\.\d{3})\d+/, '$1')) : 0);

// All doses planned for the local day containing `now`, with their status:
//   taken | skipped     - logged by the person
//   upcoming            - planned time still ahead
//   due                 - time has come, still inside the grace window
//   notMarked           - grace window passed with no log ("Not marked yet")
// `doseId(medicationId, scheduledForISO)` maps a dose to its log id.
export function dosesForDay({ medications, schedules, logs, now = new Date(), graceMinutes = DEFAULT_GRACE_MINUTES, doseId }) {
  const meds = new Map(medications.filter((m) => !m.deleted_at).map((m) => [m.id, m]));
  const logById = new Map(logs.filter((l) => !l.deleted_at).map((l) => [l.id, l]));
  const weekday = isoWeekday(now);
  const out = [];

  for (const s of schedules) {
    if (s.deleted_at) continue;
    const med = meds.get(s.medication_id);
    if (!med) continue;
    const days = s.days_of_week?.length ? s.days_of_week.map(Number) : [1, 2, 3, 4, 5, 6, 7];
    if (!days.includes(weekday)) continue;

    const when = scheduledDate(now, s.time_of_day);
    const scheduledFor = when.toISOString();
    const id = doseId(med.id, scheduledFor);
    const log = logById.get(id);
    let status;
    if (log) status = log.status;
    else if (now < when) status = 'upcoming';
    else if (now.getTime() <= when.getTime() + graceMinutes * 60000) status = 'due';
    // A time that passed before this schedule existed (medicine added mid-day)
    // isn't "not marked": the person may still record it.
    else if (when.getTime() < toMs(s.created_at)) status = 'due';
    else status = 'notMarked';

    out.push({
      id,
      medication: med,
      scheduleId: s.id,
      scheduledFor,
      time: when,
      part: partOfDay(when),
      status,
      log: log || null,
      minutesLate: Math.max(0, Math.round((now - when) / 60000))
    });
  }
  out.sort((a, b) => a.time - b.time || a.medication.name.localeCompare(b.medication.name));
  return out;
}

export function groupByPart(doses) {
  const order = ['morning', 'afternoon', 'evening', 'night'];
  return order
    .map((part) => ({ part, doses: doses.filter((d) => d.part === part) }))
    .filter((g) => g.doses.length);
}

export function formatDose(med) {
  if (!med?.dose_amount) return '';
  const amt = Number(med.dose_amount);
  return `${Number.isInteger(amt) ? amt : amt.toString()} ${med.dose_unit || ''}`.trim();
}

// Weekly vs daily: notifications need per-weekday triggers unless every day.
export function isEveryDay(days) {
  const set = new Set((days || []).map(Number));
  return !days?.length || [1, 2, 3, 4, 5, 6, 7].every((d) => set.has(d));
}

// "Mon, Wed, Fri" for a non-daily schedule, or null when every day.
export function formatDays(days, locale = 'en-US') {
  if (isEveryDay(days)) return null;
  return [...days].map(Number).sort().map((iso) => new Date(2026, 10, 29 + iso).toLocaleDateString(locale, { weekday: 'short' })).join(', ');
}
