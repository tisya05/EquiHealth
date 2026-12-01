// Phone reminders for medicine doses (local notifications, work offline).
//
// One one-time notification per upcoming dose (not a repeating alarm), for a
// rolling window of days. That way:
// - marking a dose taken/skipped early cancels just that dose's reminder,
// - weekday schedules (Mon/Wed/Fri...) only get reminders on those days,
// - each notification carries its exact planned time, so "Mark as taken" and
//   "Remind in 15 min" always record the right dose.
// The window is refilled whenever the app opens or data syncs; a last
// "open the app" notice covers someone who hasn't opened it for a long time.
// iOS allows 64 pending notifications, so the window shrinks for people with
// many doses a day.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { t } from '../../i18n/translations';
import { doseLogId } from '../../sync/ids';
import { doseContent, plannedNotifications as plan } from './reminderPlan';

const CATEGORY = 'dose';
const CHANNEL = 'medicine-reminders';
export const ACTION_TAKEN = 'TAKEN';
export const ACTION_SNOOZE = 'SNOOZE';
const MAX_PENDING = Platform.OS === 'ios' ? 60 : 200;
const channel = () => (Platform.OS === 'android' ? { channelId: CHANNEL } : {});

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

export async function cancelDoseNotifications() {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all
      .filter((n) => n.identifier.startsWith('dose:') || n.identifier.startsWith('snooze:'))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );
}

let syncing = Promise.resolve();
// Make the phone's scheduled notifications match the plan (only changes what differs).
export function syncDoseNotifications(args) {
  syncing = syncing.then(() => doSync(args)).catch(() => {});
  return syncing;
}

async function doSync({ medications, schedules, logs, language }) {
  const want = plan({ medications, schedules, logs, language, maxPending: MAX_PENDING });
  const wantIds = new Set(want.map((w) => w.identifier));
  const logged = new Set(logs.filter((l) => !l.deleted_at).map((l) => l.id));
  const existing = await Notifications.getAllScheduledNotificationsAsync();
  const have = new Set();
  for (const n of existing) {
    const id = n.identifier;
    if (id.startsWith('dose:')) {
      if (wantIds.has(id)) have.add(id);
      else await Notifications.cancelScheduledNotificationAsync(id);
    } else if (id.startsWith('snooze:')) {
      // snooze:<doseLogId>:<ts> - drop it once that dose is recorded
      const doseId = id.split(':')[1];
      if (logged.has(doseId)) await Notifications.cancelScheduledNotificationAsync(id);
    }
  }
  for (const w of want) {
    if (have.has(w.identifier)) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: w.identifier,
      content: w.content,
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: w.date, ...channel() }
    });
  }
}

// Records a dose as taken / skipped (also used by the Today screen).
export function recordDose(engine, { medicationId, scheduleId, scheduledFor, status, skipReason = null }) {
  const iso = new Date(scheduledFor).toISOString();
  return engine.save('dose_logs', {
    id: doseLogId(medicationId, iso),
    medication_id: medicationId,
    schedule_id: scheduleId || null,
    scheduled_for: iso,
    status,
    skip_reason: status === 'skipped' ? skipReason : null,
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
  if (data.kind !== 'dose' || !engine || !data.scheduledFor) return;

  if (actionIdentifier === ACTION_TAKEN) {
    await recordDose(engine, { medicationId: data.medicationId, scheduleId: data.scheduleId, scheduledFor: data.scheduledFor, status: 'taken' });
  } else if (actionIdentifier === ACTION_SNOOZE) {
    const med = engine.get('medications', data.medicationId);
    if (!med) return;
    await Notifications.scheduleNotificationAsync({
      identifier: `snooze:${doseLogId(data.medicationId, data.scheduledFor)}:${Date.now()}`,
      content: doseContent(med, data.scheduleId, data.scheduledFor, language),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 15 * 60, ...channel() }
    });
  }
}
