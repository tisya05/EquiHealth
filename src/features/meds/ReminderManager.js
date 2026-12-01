import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useApp } from '../../context/AppContext';
import { useSession, useTable } from '../../context/SessionContext';
import { migrateLegacyMeds } from './migrateLegacy';
import { migrateLegacyReadings } from '../health/migrateLegacy';
import { registerPushToken, setupCaregiverChannel } from '../family/push';
import { handleDoseResponse, setupReminderChannel, syncDoseNotifications } from './reminders';

// Invisible component (mounted once, while signed in) that:
// - moves medicines and readings from the old phone-only version into the account (once),
// - keeps scheduled phone reminders matching the medicine list,
// - registers the phone for caregiver push alerts (Android),
// - records "Mark as taken" / handles "Remind in 15 min" from notifications,
//   including the one that launched the app.
export default function ReminderManager() {
  const { engine, authUser } = useSession();
  const { language } = useApp();
  const medications = useTable('medications');
  const schedules = useTable('med_schedules');
  const logs = useTable('dose_logs');
  const [foregroundTick, setForegroundTick] = useState(0);
  const handled = useRef(new Set());
  const migrated = useRef(false);

  useEffect(() => {
    setupReminderChannel(language).catch(() => {});
    setupCaregiverChannel(language).catch(() => {});
  }, [language]);

  // Android: register for caregiver alerts (no-op until the app has an EAS project id).
  useEffect(() => {
    if (authUser) registerPushToken(authUser.id).catch(() => {});
  }, [authUser]);

  useEffect(() => {
    if (!engine || !authUser || migrated.current) return;
    migrated.current = true;
    Promise.all([migrateLegacyMeds(engine, authUser.id), migrateLegacyReadings(engine, authUser.id)]).catch(() => {
      migrated.current = false;
    });
  }, [engine, authUser]);

  // Refill the rolling window of one-time reminders whenever the app comes
  // back to the foreground (e.g. the next day).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setForegroundTick((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  // Marking a dose (logs change) cancels that dose's reminder; medicine or
  // schedule changes (from this phone, another phone, or a caregiver) re-plan.
  useEffect(() => {
    if (!engine) return;
    syncDoseNotifications({ medications, schedules, logs, language });
  }, [engine, medications, schedules, logs, language, foregroundTick]);

  useEffect(() => {
    if (!engine) return undefined;
    // Each tap/button press is handled exactly once, even across app restarts:
    // the OS keeps returning the last response at every launch, and re-applying
    // an old "Mark as taken" would undo a later Undo.
    const LAST_KEY = 'eh:lastHandledNotificationResponse';
    const handle = async (response) => {
      if (!response) return;
      const key = `${response.notification.request.identifier}|${response.notification.date}|${response.actionIdentifier}`;
      if (handled.current.has(key) || (await AsyncStorage.getItem(LAST_KEY)) === key) return;
      handled.current.add(key);
      await AsyncStorage.setItem(LAST_KEY, key);
      Notifications.clearLastNotificationResponse?.();
      await handleDoseResponse(response, { engine, language });
    };
    Notifications.getLastNotificationResponseAsync().then((r) => handle(r).catch(() => {})).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener((r) => handle(r).catch(() => {}));
    return () => sub.remove();
  }, [engine, language]);

  return null;
}
