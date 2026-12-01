// Pure planning of dose reminder notifications (no React Native imports, so it
// is testable in Node). See reminders.js for how they are scheduled.
import { t } from '../../i18n/translations.js';
import { doseLogId } from '../../sync/ids.js';
import { formatDose, normalizeTime, scheduledDate, isoWeekday } from './doses.js';

const CATEGORY = 'dose';
const MAX_DAYS = 14;
const DAY = 86400000;

// Tiny string hash so a changed name/dose/language gets a new identifier.
const shortHash = (s) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
};
const ymd = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

export const doseContent = (med, scheduleId, scheduledFor, language) => ({
  title: t(language, 'doseReminderTitle', { name: [med.name, formatDose(med)].filter(Boolean).join(' ') }),
  body: med.instructions || t(language, 'doseReminderBody'),
  categoryIdentifier: CATEGORY,
  sound: 'default',
  data: { kind: 'dose', medicationId: med.id, scheduleId, scheduledFor }
});


// Which dose notifications should exist right now (pure; exported for tests).
export function plannedNotifications({ medications, schedules, logs, language, now = new Date(), maxPending = 60 }) {
  const meds = new Map(medications.filter((m) => !m.deleted_at && m.reminders_enabled !== false).map((m) => [m.id, m]));
  const active = schedules.filter((s) => !s.deleted_at && meds.has(s.medication_id));
  const logged = new Set(logs.filter((l) => !l.deleted_at).map((l) => l.id));
  const perDay = Math.max(1, active.length);
  const days = Math.max(2, Math.min(MAX_DAYS, Math.floor((maxPending - 1) / perDay)));

  const out = [];
  for (let i = 0; i < days; i++) {
    const day = new Date(now.getTime() + i * DAY);
    const weekday = isoWeekday(day);
    for (const s of active) {
      const dow = s.days_of_week?.length ? s.days_of_week.map(Number) : [1, 2, 3, 4, 5, 6, 7];
      if (!dow.includes(weekday)) continue;
      const when = scheduledDate(day, s.time_of_day);
      if (when <= now) continue;
      const scheduledFor = when.toISOString();
      const med = meds.get(s.medication_id);
      if (logged.has(doseLogId(med.id, scheduledFor))) continue; // already taken/skipped
      const content = doseContent(med, s.id, scheduledFor, language);
      out.push({
        identifier: `dose:${s.id}:${ymd(when)}${normalizeTime(s.time_of_day).replace(':', '')}:${shortHash(JSON.stringify([content.title, content.body]))}`,
        content,
        date: when
      });
    }
  }
  if (out.length) {
    // Last-day notice so reminders don't silently stop if the app isn't opened.
    const last = new Date(now.getTime() + (days - 1) * DAY);
    last.setHours(10, 0, 0, 0);
    if (last > now) {
      out.push({
        identifier: `dose:keepalive:${ymd(last)}:${shortHash(language)}`,
        content: { title: t(language, 'keepRemindersTitle'), body: t(language, 'keepRemindersBody'), data: { kind: 'keepalive' } },
        date: last
      });
    }
  }
  return out;
}

