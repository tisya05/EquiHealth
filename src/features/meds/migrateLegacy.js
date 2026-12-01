// One-time move of medicines set up in the old, phone-only version of the app
// into the signed-in account (plan item 0.4).
//
// Old data: `eh_custom_medications` (names the person typed) and
// `eh_reminders` ({ id, label, hour, minute } daily notifications). Medicines
// that the old app auto-added from conditions are NOT migrated unless they had
// a reminder, since the person may not actually take them.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

const OLD_KEYS = [
  'eh_reminders',
  'eh_custom_medications',
  'eh_selected_medications',
  'eh_medication_checklist',
  'eh_medication_history'
];

const parse = (raw, fallback) => {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

export async function migrateLegacyMeds(engine, userId) {
  const flag = `eh:${userId}:legacyMedsMigrated`;
  if (await AsyncStorage.getItem(flag)) return 0;

  const [rawReminders, rawCustom] = await Promise.all([
    AsyncStorage.getItem('eh_reminders'),
    AsyncStorage.getItem('eh_custom_medications')
  ]);
  const reminders = parse(rawReminders, []).filter((r) => r && (r.label || r.medName));
  const custom = parse(rawCustom, []).filter((n) => typeof n === 'string' && n.trim());

  const names = new Map(); // lowercased name -> display name
  for (const n of custom) names.set(n.trim().toLowerCase(), n.trim());
  for (const r of reminders) {
    const n = String(r.label || r.medName).trim();
    names.set(n.toLowerCase(), names.get(n.toLowerCase()) || n);
  }

  let moved = 0;
  for (const [key, name] of names) {
    const existing = engine.getAll('medications').find((m) => m.name.trim().toLowerCase() === key);
    const med = existing || (await engine.save('medications', { name, reminders_enabled: true }));
    if (!existing) moved += 1;
    const times = new Set(
      reminders
        .filter((r) => String(r.label || r.medName).trim().toLowerCase() === key)
        .map((r) => `${String(r.hour).padStart(2, '0')}:${String(r.minute).padStart(2, '0')}`)
    );
    const have = new Set(
      engine.getAll('med_schedules').filter((s) => s.medication_id === med.id).map((s) => String(s.time_of_day).slice(0, 5))
    );
    for (const time of times) {
      if (!have.has(time)) await engine.save('med_schedules', { medication_id: med.id, time_of_day: time });
    }
  }

  // Old notifications are replaced by the new per-medicine reminders.
  for (const r of reminders) {
    if (r.id) {
      try {
        await Notifications.cancelScheduledNotificationAsync(r.id);
      } catch {
        // already gone
      }
    }
  }
  await AsyncStorage.multiRemove(OLD_KEYS);
  await AsyncStorage.setItem(flag, '1');
  return moved;
}
