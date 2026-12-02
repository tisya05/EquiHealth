// Registers this phone for caregiver "dose not marked" push alerts.
// Android only (no paid Apple Developer account, so no iOS push). Needs the
// app linked to an Expo (EAS) project; until then this quietly does nothing.
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { supabase } from '../../services/supabaseClient';
import { t } from '../../i18n/translations';

const TOKEN_KEY = 'eh:pushToken';

// Expo Go can't receive push on Android (SDK 53+); local reminders still work.
const inExpoGo = Constants.executionEnvironment === 'storeClient';

export const pushSupported = () =>
  Platform.OS === 'android' && !inExpoGo && !!(Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId);

export async function setupCaregiverChannel(language) {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('caregiver-alerts', {
    name: t(language, 'caregiverAlertsChannel'),
    importance: Notifications.AndroidImportance.HIGH,
    sound: 'default'
  });
}

export async function registerPushToken(userId) {
  if (!pushSupported() || !userId) return null;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) {
    const req = await Notifications.requestPermissionsAsync();
    if (!req.granted) return null;
  }
  const projectId = Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  const { error } = await supabase
    .from('push_tokens')
    .upsert({ token, user_id: userId, platform: 'android', updated_at: new Date().toISOString() }, { onConflict: 'token' });
  if (error) throw error;
  await AsyncStorage.setItem(TOKEN_KEY, token);
  return token;
}

// On sign-out: stop alerts for that account arriving on this phone.
export async function unregisterPushToken() {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (!token) return;
  await supabase.from('push_tokens').delete().eq('token', token);
  await AsyncStorage.removeItem(TOKEN_KEY);
}
