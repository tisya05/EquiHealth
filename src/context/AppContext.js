import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { illnessData, sanitizeIllnesses } from '../data/illnessData';
import { useProfile, useSession } from './SessionContext';
import { toMs } from '../sync/engine';

// App-wide settings (language, conditions, text size) and meal tracking.
// Medicines, schedules and dose logs live in the synced tables (SessionContext
// + src/features/meds and src/features/health).

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false
  })
});

const STORAGE_KEYS = {
  language: 'eh_language',
  illnesses: 'eh_illnesses',
  mealReminders: 'eh_meal_reminders',
  textScale: 'eh_text_scale',
  mealHistory: 'eh_meal_history',
  mealChecklist: 'eh_meal_checklist',
  mealPicks: 'eh_meal_picks',
  vegOnly: 'eh_veg_only'
};

const AppContext = createContext(null);

// Meal checkmarks and picks belong to one day; they reset the next day.
const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const defaultMealChecklist = { date: null };
const defaultMealReminders = {
  breakfast: { id: null, hour: 8, minute: 0 },
  lunch: { id: null, hour: 13, minute: 0 },
  dinner: { id: null, hour: 20, minute: 0 }
};

// The phone's IANA time zone, e.g. "America/New_York". The server uses the
// patient's zone to know when a dose was due (caregiver alerts).
const deviceTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
};

const parseJSON = (value, fallback) => {
  if (!value) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

export function AppProvider({ children }) {
  const { engine, authUser, ready: sessionReady } = useSession();
  const profile = useProfile();
  const [language, setLanguage] = useState('en');
  const [selectedIllnesses, setSelectedIllnesses] = useState(['hypertension']);
  const [mealReminders, setMealReminders] = useState(defaultMealReminders);
  const [textScale, setTextScale] = useState(1);
  const [accessibility, setAccessibility] = useState({ largeText: false, voiceAssist: false });
  const [mealHistory, setMealHistory] = useState([]);
  const [mealChecklist, setMealChecklist] = useState(defaultMealChecklist);
  const [mealPicksState, setMealPicksState] = useState({ date: null, picks: {} });
  const [vegOnly, setVegOnlyState] = useState(false);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const init = async () => {
      const [storedLanguage, storedIllnesses, legacyIllness, storedMealReminders, storedTextScale, storedMealHistory, storedMealChecklist, storedMealPicks, storedVegOnly] =
        await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.language),
          AsyncStorage.getItem(STORAGE_KEYS.illnesses),
          AsyncStorage.getItem('eh_illness'),
          AsyncStorage.getItem(STORAGE_KEYS.mealReminders),
          AsyncStorage.getItem(STORAGE_KEYS.textScale),
          AsyncStorage.getItem(STORAGE_KEYS.mealHistory),
          AsyncStorage.getItem(STORAGE_KEYS.mealChecklist),
          AsyncStorage.getItem(STORAGE_KEYS.mealPicks),
          AsyncStorage.getItem(STORAGE_KEYS.vegOnly)
        ]);

      if (storedLanguage) setLanguage(storedLanguage);
      const illnessList = sanitizeIllnesses(parseJSON(storedIllnesses, null));
      const legacyList = sanitizeIllnesses(legacyIllness ? [legacyIllness] : []);
      if (illnessList.length) setSelectedIllnesses(illnessList);
      else if (legacyList.length) setSelectedIllnesses(legacyList);

      setMealReminders(parseJSON(storedMealReminders, defaultMealReminders));
      setTextScale(Math.max(0.9, Math.min(1.4, Number(storedTextScale) || 1)));
      setMealHistory(parseJSON(storedMealHistory, []));
      setMealChecklist(parseJSON(storedMealChecklist, defaultMealChecklist));
      setMealPicksState(parseJSON(storedMealPicks, { date: null, picks: {} }));
      setVegOnlyState(storedVegOnly === 'true');

      await Notifications.requestPermissionsAsync();
      setIsReady(true);
    };
    init();
  }, []);

  const primaryIllness = selectedIllnesses[0] || 'hypertension';

  // ---- Synced profile <-> local settings ---------------------------------
  // A profile counts as set up once it has been edited after the server created
  // it (ProfileSetup saves it). A returning user on a new phone skips setup.
  const profileComplete = !!profile && toMs(profile.updated_at) > toMs(profile.created_at);
  const user = authUser ? { name: profile?.display_name || '', email: authUser.email } : null;

  // Server/other-device changes to the profile flow into local settings.
  useEffect(() => {
    if (!profileComplete) return;
    if (profile.language && profile.language !== language) {
      setLanguage(profile.language);
      AsyncStorage.setItem(STORAGE_KEYS.language, profile.language);
    }
    const scaleFromProfile = Number(profile.text_scale) || 1;
    if (scaleFromProfile !== textScale) {
      setTextScale(scaleFromProfile);
      AsyncStorage.setItem(STORAGE_KEYS.textScale, String(scaleFromProfile));
    }
    const conds = sanitizeIllnesses(profile.conditions);
    if (conds.length && JSON.stringify(conds) !== JSON.stringify(selectedIllnesses)) {
      setSelectedIllnesses(conds);
      AsyncStorage.setItem(STORAGE_KEYS.illnesses, JSON.stringify(conds));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.updated_at, profileComplete]);

  const saveProfile = (fields) => {
    if (engine && profileComplete) return engine.save('profiles', fields);
    return null;
  };

  // Keep the profile's time zone matching this phone (travel, new phone).
  useEffect(() => {
    const tz = deviceTimeZone();
    if (engine && profileComplete && tz && profile?.timezone !== tz) engine.save('profiles', { timezone: tz });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, profileComplete, profile?.timezone]);

  const saveLanguage = async (lang) => {
    setLanguage(lang);
    await AsyncStorage.setItem(STORAGE_KEYS.language, lang);
    await saveProfile({ language: lang });
  };

  const saveIllnesses = async (illnesses) => {
    const cleaned = sanitizeIllnesses(Array.from(new Set(illnesses)));
    const next = cleaned.length ? cleaned : ['hypertension'];
    setSelectedIllnesses(next);
    await AsyncStorage.setItem(STORAGE_KEYS.illnesses, JSON.stringify(next));
    await saveProfile({ conditions: next });
  };

  const toggleIllness = async (illnessKey) => {
    const exists = selectedIllnesses.includes(illnessKey);
    if (exists && selectedIllnesses.length === 1) return;
    const next = exists ? selectedIllnesses.filter((i) => i !== illnessKey) : [...selectedIllnesses, illnessKey];
    await saveIllnesses(next);
  };

  const setPrimaryIllness = async (illnessKey) => {
    const rest = selectedIllnesses.filter((i) => i !== illnessKey);
    await saveIllnesses([illnessKey, ...rest]);
  };

  const getInfoCard = (lang) => illnessData[primaryIllness]?.infoCard?.[lang] || null;

  // ---- Meals (Phase 4 will rework these) ---------------------------------
  const updateMealReminder = async ({ mealKey, hour, minute, langText }) => {
    const oldId = mealReminders?.[mealKey]?.id;
    if (oldId) {
      try {
        await Notifications.cancelScheduledNotificationAsync(oldId);
      } catch {
        // stale id
      }
    }
    const notificationId = await Notifications.scheduleNotificationAsync({
      content: { title: langText.mealTitle, body: `${langText.body}: ${langText.mealLabel}` },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute }
    });
    const next = { ...mealReminders, [mealKey]: { id: notificationId, hour, minute } };
    setMealReminders(next);
    await AsyncStorage.setItem(STORAGE_KEYS.mealReminders, JSON.stringify(next));
  };

  // Today's checkmarks only (yesterday's are ignored, so the list resets daily).
  const today = todayKey();
  const todaysMealChecklist = mealChecklist.date === today ? mealChecklist : { date: today };
  const todaysMealPicks = mealPicksState.date === today ? mealPicksState.picks : {};

  const toggleMealTaken = async (mealKey) => {
    const nextChecklist = { ...todaysMealChecklist, date: today, [mealKey]: !todaysMealChecklist[mealKey] };
    setMealChecklist(nextChecklist);
    await AsyncStorage.setItem(STORAGE_KEYS.mealChecklist, JSON.stringify(nextChecklist));
    const entry = { id: `meal_${Date.now()}`, mealKey, done: !!nextChecklist[mealKey], createdAt: new Date().toISOString() };
    const nextHistory = [entry, ...mealHistory].slice(0, 500);
    setMealHistory(nextHistory);
    await AsyncStorage.setItem(STORAGE_KEYS.mealHistory, JSON.stringify(nextHistory));
  };

  const pickMeal = async (mealKey, optionId) => {
    const next = { date: today, picks: { ...todaysMealPicks, [mealKey]: optionId } };
    setMealPicksState(next);
    await AsyncStorage.setItem(STORAGE_KEYS.mealPicks, JSON.stringify(next));
  };

  const setVegOnly = async (value) => {
    setVegOnlyState(!!value);
    await AsyncStorage.setItem(STORAGE_KEYS.vegOnly, value ? 'true' : 'false');
  };


  // ---- Profile setup & settings -------------------------------------------
  // First-time setup after sign-up: pushes the language and conditions chosen
  // before signing in, plus name and text size, to the synced profile.
  const completeProfileSetup = async ({ name, largeText }) => {
    const nextScale = largeText ? 1.14 : textScale;
    setTextScale(nextScale);
    setAccessibility({ largeText: !!largeText, voiceAssist: false });
    await AsyncStorage.setItem(STORAGE_KEYS.textScale, String(nextScale));
    if (engine) {
      await engine.save('profiles', {
        display_name: (name || '').trim(),
        language,
        conditions: selectedIllnesses,
        text_scale: nextScale,
        ...(deviceTimeZone() ? { timezone: deviceTimeZone() } : {})
      });
    }
  };

  const updateSettings = async ({ lang, illnessKeys, textScaleValue }) => {
    const nextLang = lang || language;
    const nextIllnesses = Array.isArray(illnessKeys) && illnessKeys.length ? sanitizeIllnesses(illnessKeys) : selectedIllnesses;
    const nextScale = Math.max(0.9, Math.min(1.4, Number(textScaleValue) || 1));
    if (nextLang !== language) {
      setLanguage(nextLang);
      await AsyncStorage.setItem(STORAGE_KEYS.language, nextLang);
    }
    if (JSON.stringify(nextIllnesses) !== JSON.stringify(selectedIllnesses)) {
      setSelectedIllnesses(nextIllnesses);
      await AsyncStorage.setItem(STORAGE_KEYS.illnesses, JSON.stringify(nextIllnesses));
    }
    setTextScale(nextScale);
    await AsyncStorage.setItem(STORAGE_KEYS.textScale, String(nextScale));
    setAccessibility({ largeText: nextScale > 1.05, voiceAssist: false });
    await saveProfile({ language: nextLang, conditions: nextIllnesses, text_scale: nextScale });
  };

  const updateDisplayName = async (name) => saveProfile({ display_name: (name || '').trim() });

  const value = useMemo(
    () => ({
      language,
      saveLanguage,
      selectedIllnesses,
      primaryIllness,
      saveIllnesses,
      toggleIllness,
      setPrimaryIllness,
      getInfoCard,
      mealReminders,
      updateMealReminder,
      mealChecklist: todaysMealChecklist,
      mealHistory,
      toggleMealTaken,
      mealPicks: todaysMealPicks,
      pickMeal,
      vegOnly,
      setVegOnly,
      user,
      profile,
      updateDisplayName,
      profileComplete,
      completeProfileSetup,
      accessibility,
      textScale,
      updateSettings,
      isReady: isReady && sessionReady
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language, selectedIllnesses, primaryIllness, mealReminders, mealChecklist, mealPicksState, vegOnly, today, mealHistory, profile, authUser, engine, profileComplete, accessibility, textScale, isReady, sessionReady]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);
