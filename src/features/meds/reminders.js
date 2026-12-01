// Phone reminders for medicine doses (local notifications, work offline).
//
// - One repeating notification per schedule (daily, or weekly per chosen day).
//   Identifiers start with "dose:" so meal reminders are never touched.
// - Each has two buttons: "Mark as taken" (opens the app and records it) and
//   "Remind in 15 min".
// - Re-synced whenever medicines/schedules change (on any device, via sync).
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { t } from '../../i18n/translations';
import { doseLogId } from '../../sync/ids';
import { formatDose, isEveryDay, normalizeTime, parseTime, scheduledDate } from './doses';

const CATEGORY = 'dose';
const CHANNEL = 'medicine-reminders';
const SIG_KEY = 'eh:doseNotificationSignature';
export const ACTION_TAKEN = 'TAKEN';
export const ACTION_SNOOZE = 'SNOOZE';

export async function setupReminderChannel(language) {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: t(language, 'medicineReminders'),
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 300, 200, 300]
    });
  }
  await Notifications.setNotificationCategoryAsync(CATEGORY, [
    { identifier: ACTION_TAKEN, buttonTitle: t(language, 'markTaken'), options: { opensAppToForeground: true } },
    { identifier: ACTION_SNOOZE, buttonTitle: t(language, 'remind15'), options: { opensAppToForeground: false } }
  ]);
}

const doseContent = (med, schedule, language) => ({
  title: t(language, 'doseReminderTitle', { name: [med.name, formatDose(med)].filter(Boolean).join(' ') }),
  body: med.instructions || t(language, 'doseReminderBody'),
  categoryIdentifier: CATEGORY,
  sound: 'default',
  data: { kind: 'dose', medicationId: med.id, scheduleId: schedule.id, time: normalizeTime(schedule.time_of_day) }
});

// ISO weekday (1 = Mon .. 7 = Sun) -> expo weekly trigger weekday (1 = Sun .. 7 = Sat)
const expoWeekday = (iso) => (iso % 7) + 1;

export async function cancelDoseNotifications() {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all
      .filter((n) => n.identifier.startsWith('dose:') || n.identifier.startsWith('snooze:'))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );
  await AsyncStorage.removeItem(SIG_KEY);
}

// Make the phone's scheduled notifications match the current medicines.
export async function syncDoseNotifications({ medications, schedules, language }) {
  const meds = new Map(medications.filter((m) => !m.deleted_at && m.reminders_enabled !== false).map((m) => [m.id, m]));
  const wanted = schedules
    .filter((s) => !s.deleted_at && meds.has(s.medication_id))
    .map((s) => ({ s, med: meds.get(s.medication_id) }));

  // Skip the work if nothing that affects notifications changed.
  const signature = JSON.stringify([
    language,
    wanted.map(({ s, med }) => [s.id, normalizeTime(s.time_of_day), s.days_of_week, med.name, med.dose_amount, med.dose_unit, med.instructions])
  ]);
  if ((await AsyncStorage.getItem(SIG_KEY)) === signature) return;

  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all.filter((n) => n.identifier.startsWith('dose:')).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );

  for (const { s, med } of wanted) {
    const { h, m } = parseTime(s.time_of_day);
    const content = doseContent(med, s, language);
    const channel = Platform.OS === 'android' ? { channelId: CHANNEL } : {};
    if (isEveryDay(s.days_of_week)) {
      await Notifications.scheduleNotificationAsync({
        identifier: `dose:${s.id}`,
        content,
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: h, minute: m, ...channel }
      });
    } else {
      for (const iso of s.days_of_week) {
        await Notifications.scheduleNotificationAsync({
          identifier: `dose:${s.id}:${iso}`,
          content,
          trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: expoWeekday(Number(iso)), hour: h, minute: m, ...channel }
        });
      }
    }
  }
  await AsyncStorage.setItem(SIG_KEY, signature);
}

// Records a dose as taken / skipped (also used by the Today screen).
export function recordDose(engine, { medicationId, scheduleId, scheduledFor, status }) {
  const iso = new Date(scheduledFor).toISOString();
  return engine.save('dose_logs', {
    id: doseLogId(medicationId, iso),
    medication_id: medicationId,
    schedule_id: scheduleId || null,
    scheduled_for: iso,
    status,
    logged_at: new Date().toISOString(),
    deleted_at: null
  });
}

export function undoDose(engine, logId) {
  return engine.remove('dose_logs', logId);
}

// Handles a tap on a dose notification or one of its buttons.
export async function handleDoseResponse(response, { engine, language }) {
  const { notification, actionIdentifier } = response;
  const data = notification.request.content.data || {};
  if (data.kind !== 'dose' || !engine) return;

  // The dose this notification was for: its time on the day it fired.
  const firedAt = new Date(notification.date || Date.now());
  const scheduledFor = scheduledDate(firedAt, data.time);

  if (actionIdentifier === ACTION_TAKEN) {
    await recordDose(engine, { medicationId: data.medicationId, scheduleId: data.scheduleId, scheduledFor, status: 'taken' });
  } else if (actionIdentifier === ACTION_SNOOZE) {
    const med = engine.get('medications', data.medicationId);
    if (!med) return;
    await Notifications.scheduleNotificationAsync({
      identifier: `snooze:${data.scheduleId}:${Date.now()}`,
      // Keep the original planned time so "taken" still records the right dose.
      content: { ...doseContent(med, { id: data.scheduleId, time_of_day: data.time }, language) },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 15 * 60,
        ...(Platform.OS === 'android' ? { channelId: CHANNEL } : {})
      }
    });
  }
}
