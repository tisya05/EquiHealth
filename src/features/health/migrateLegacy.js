// One-time move of readings from the old phone-only log ("eh_metric_logs")
// into the signed-in account (plan item 0.4, readings part).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseLegacyReading } from './readings';

const OLD_KEY = 'eh_metric_logs';
// Entries the old version shipped as fake samples; never import them.
const SAMPLE_IDS = new Set(['bp_1', 'bp_2', 'bg_1', 'bg_2', 'ch_1', 'ch_2']);

export async function migrateLegacyReadings(engine, userId) {
  const flag = `eh:${userId}:legacyReadingsMigrated`;
  if (await AsyncStorage.getItem(flag)) return 0;
  let logs = {};
  try {
    logs = JSON.parse((await AsyncStorage.getItem(OLD_KEY)) || '{}') || {};
  } catch {
    logs = {};
  }
  let moved = 0;
  for (const metricKey of ['bloodPressure', 'bloodGlucose', 'cholesterol']) {
    for (const entry of logs[metricKey] || []) {
      if (!entry || SAMPLE_IDS.has(entry.id)) continue;
      const row = parseLegacyReading(metricKey, entry);
      if (!row || Number.isNaN(Date.parse(row.measured_at))) continue;
      await engine.save('health_readings', row);
      moved += 1;
    }
  }
  await AsyncStorage.removeItem(OLD_KEY);
  await AsyncStorage.setItem(flag, '1');
  return moved;
}
