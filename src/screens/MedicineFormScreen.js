import React, { useLayoutEffect, useMemo, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { useSession } from '../context/SessionContext';
import { DOSE_UNITS, TIME_SLOTS, normalizeTime, scheduledDate } from '../features/meds/doses';
import { suggestMedicineNames } from '../features/meds/catalog';
import { useMedicines } from '../features/meds/useMeds';
import { caregiverMedStore, ownMedStore } from '../features/meds/medStore';
import { t } from '../i18n/translations';
import { colors, fonts, radius, scale, spacing } from '../theme';
import { Button, Card, Chip, FieldLabel, Input, Screen, useFontSize, useType } from '../components/ui';
import { formatTime } from './TodayScreen';

const slotLabel = { morning: 'slotMorning', afternoon: 'slotAfternoon', evening: 'slotEvening', bedtime: 'slotBedtime' };

export default function MedicineFormScreen({ navigation, route }) {
  const type = useType();
  const fs = useFontSize();
  const { language } = useApp();
  const { engine } = useSession();
  const medicines = useMedicines();
  // Caregiver mode: editing a family member's medicines (passed in by the
  // caregiver screen); otherwise your own, from the sync engine.
  const patientId = route.params?.patientId || null;
  const patientName = route.params?.patientName || '';
  const editingId = route.params?.medicationId || null;
  const existing = useMemo(
    () => (patientId ? route.params?.medication || null : medicines.find((m) => m.id === editingId) || null),
    [patientId, route.params?.medication, medicines, editingId]
  );
  const store = useMemo(() => (patientId ? caregiverMedStore(patientId) : engine ? ownMedStore(engine) : null), [patientId, engine]);

  const [name, setName] = useState(existing?.name || '');
  const [nameFocused, setNameFocused] = useState(false);
  const [amount, setAmount] = useState(existing?.dose_amount ? String(Number(existing.dose_amount)) : '');
  const [unit, setUnit] = useState(existing?.dose_unit || 'mg');
  const [instructions, setInstructions] = useState(existing?.instructions || '');
  const [reminders, setReminders] = useState(existing ? existing.reminders_enabled !== false : true);
  const [times, setTimes] = useState(() =>
    existing ? Array.from(new Set(existing.schedules.map((s) => normalizeTime(s.time_of_day)))) : ['08:00']
  );
  const [days, setDays] = useState(() => {
    const d = existing?.schedules?.[0]?.days_of_week;
    return d?.length ? d.map(Number) : [1, 2, 3, 4, 5, 6, 7];
  });
  const everyDay = days.length === 7;
  const [picking, setPicking] = useState(false);
  const [pickerValue, setPickerValue] = useState(() => scheduledDate(new Date(), '09:00'));
  const [error, setError] = useState('');

  useLayoutEffect(() => {
    navigation.setOptions({ title: t(language, editingId ? 'editMedicine' : 'addMedicine') });
  }, [navigation, language, editingId]);

  // Mon..Sun short names in the app language (30 Nov 2026 is a Monday).
  const locale = language === 'hi' ? 'hi-IN' : 'en-US';
  const dayNames = [1, 2, 3, 4, 5, 6, 7].map((iso) => ({
    iso,
    label: new Date(2026, 10, 29 + iso).toLocaleDateString(locale, { weekday: 'short' }),
    long: new Date(2026, 10, 29 + iso).toLocaleDateString(locale, { weekday: 'long' })
  }));
  const toggleDay = (iso) => setDays((cur) => (cur.includes(iso) ? cur.filter((d) => d !== iso) : [...cur, iso].sort()));

  const suggestions = nameFocused ? suggestMedicineNames(name).filter((n) => n.toLowerCase() !== name.trim().toLowerCase()) : [];
  const presetTimes = TIME_SLOTS.map((s) => s.time);
  const customTimes = times.filter((x) => !presetTimes.includes(x)).sort();

  const toggleTime = (time) => setTimes((cur) => (cur.includes(time) ? cur.filter((x) => x !== time) : [...cur, time]));

  const addCustomTime = (date) => {
    const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    setTimes((cur) => (cur.includes(time) ? cur : [...cur, time]));
  };

  const save = async () => {
    setError('');
    if (!name.trim()) return setError(t(language, 'medNameRequired'));
    const amt = amount.trim() ? Number(amount.replace(',', '.')) : null;
    if (amount.trim() && !(amt > 0)) return setError(t(language, 'doseInvalid'));
    if (!times.length) return setError(t(language, 'pickAtLeastOneTime'));
    if (!days.length) return setError(t(language, 'pickDays'));
    if (!store) return undefined;

    try {
      const med = await store.saveMedication({
        ...(existing ? { id: existing.id } : {}),
        name: name.trim(),
        dose_amount: amt,
        dose_unit: amt ? unit : null,
        instructions: instructions.trim() || null,
        reminders_enabled: reminders
      });
      const current = existing?.schedules || [];
      const sameDays = (a) => JSON.stringify((a || []).map(Number).sort()) === JSON.stringify([...days].sort());
      for (const s of current) {
        const time = normalizeTime(s.time_of_day);
        if (!times.includes(time)) await store.removeSchedule(s.id);
        else if (!sameDays(s.days_of_week)) {
          await store.saveSchedule({ id: s.id, medication_id: med.id, time_of_day: time, days_of_week: days });
        }
      }
      const have = new Set(current.map((s) => normalizeTime(s.time_of_day)));
      for (const time of times) {
        if (!have.has(time)) await store.saveSchedule({ medication_id: med.id, time_of_day: time, days_of_week: days });
      }
      navigation.goBack();
    } catch {
      setError(t(language, 'loadError'));
    }
    return undefined;
  };

  const confirmDelete = () => {
    Alert.alert(t(language, 'deleteMedicine'), t(language, 'deleteMedicineBody', { name: existing.name }), [
      { text: t(language, 'cancel'), style: 'cancel' },
      {
        text: t(language, 'deleteConfirm'),
        style: 'destructive',
        onPress: async () => {
          try {
            for (const s of existing.schedules) await store.removeSchedule(s.id);
            await store.removeMedication(existing.id);
            navigation.goBack();
          } catch {
            setError(t(language, 'loadError'));
          }
        }
      }
    ]);
  };

  return (
    <Screen>
      {patientId ? (
        <Card tone="blue">
          <Text style={type.bodyStrong}>{t(language, 'editingFor', { name: patientName })}</Text>
        </Card>
      ) : null}
      <FieldLabel>{t(language, 'medicineName')}</FieldLabel>
      <Input
        value={name}
        onChangeText={setName}
        placeholder={t(language, 'medicineNamePlaceholder')}
        autoCapitalize="words"
        autoCorrect={false}
        onFocus={() => setNameFocused(true)}
        onBlur={() => setTimeout(() => setNameFocused(false), 150)}
      />
      {suggestions.length ? (
        <View style={styles.suggestions}>
          {suggestions.map((s, i) => (
            <Pressable
              key={s}
              onPress={() => {
                setName(s);
                setNameFocused(false);
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.suggestion, i > 0 && styles.divider, pressed && { backgroundColor: colors.surface }]}
            >
              <Text style={type.body}>{s}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <FieldLabel>{t(language, 'doseFromPrescription')}</FieldLabel>
      <Input
        value={amount}
        onChangeText={setAmount}
        placeholder="500"
        keyboardType="decimal-pad"
        accessibilityLabel={t(language, 'doseAmountLabel')}
        style={{ fontSize: fs(20), fontFamily: fonts.semibold }}
      />
      <View style={styles.chips}>
        {DOSE_UNITS.slice(0, 6).map((u) => (
          <Chip key={u} label={u} selected={unit === u} onPress={() => setUnit(u)} />
        ))}
      </View>

      <Text style={[type.label, { marginTop: spacing.sm }]}>{t(language, 'howOften')}</Text>
      <View style={styles.chips}>
        <Chip label={t(language, 'everyDay')} selected={everyDay} onPress={() => setDays([1, 2, 3, 4, 5, 6, 7])} />
        <Chip label={t(language, 'specificDays')} selected={!everyDay} onPress={() => everyDay && setDays([1, 3, 5])} />
      </View>
      {!everyDay ? (
        <View style={styles.dayRow}>
          {dayNames.map((d) => {
            const on = days.includes(d.iso);
            return (
              <Pressable
                key={d.iso}
                onPress={() => toggleDay(d.iso)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={d.long}
                style={({ pressed }) => [styles.day, on && styles.dayOn, pressed && { opacity: 0.7 }]}
              >
                <Text style={{ fontFamily: fonts.semibold, fontSize: fs(15), color: on ? colors.onAccent : colors.text }} numberOfLines={1}>
                  {d.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={styles.timesHead}>
        <Text style={[type.label, { flex: 1 }]}>{t(language, 'whatTime')}</Text>
        <Text style={[type.label, { color: colors.blueText, fontFamily: fonts.semibold }]}>{t(language, 'timesPerDay', { n: times.length })}</Text>
      </View>
      <View style={styles.slotGrid}>
        {TIME_SLOTS.map((slot) => {
          const on = times.includes(slot.time);
          return (
            <Pressable
              key={slot.key}
              onPress={() => toggleTime(slot.time)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${t(language, slotLabel[slot.key])} ${formatTime(scheduledDate(new Date(), slot.time), language)}`}
              style={({ pressed }) => [styles.slot, on && styles.slotOn, pressed && { opacity: 0.7 }]}
            >
              <Text style={[type.bodyStrong, on && { color: colors.blueText }]}>{t(language, slotLabel[slot.key])}</Text>
              <Text style={[type.muted, on && { color: colors.blueText }]}>{formatTime(scheduledDate(new Date(), slot.time), language)}</Text>
            </Pressable>
          );
        })}
      </View>
      {customTimes.length ? (
        <View style={styles.chips}>
          {customTimes.map((time) => (
            <Pressable
              key={time}
              onPress={() => toggleTime(time)}
              accessibilityRole="button"
              accessibilityLabel={t(language, 'removeTime', { time: formatTime(scheduledDate(new Date(), time), language) })}
              style={({ pressed }) => [styles.customTime, pressed && { opacity: 0.7 }]}
            >
              <Text style={[type.bodyStrong, { color: colors.onAccent }]}>{formatTime(scheduledDate(new Date(), time), language)}</Text>
              <Ionicons name="close" size={scale(18)} color={colors.onAccent} />
            </Pressable>
          ))}
        </View>
      ) : null}
      <Pressable
        onPress={() => setPicking(true)}
        accessibilityRole="button"
        style={({ pressed }) => [styles.addTime, pressed && { opacity: 0.7 }]}
      >
        <Text style={[type.bodyStrong, { color: colors.blueText }]}>{t(language, 'addDifferentTime')}</Text>
      </Pressable>
      {picking ? (
        <View>
          <DateTimePicker
            mode="time"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            themeVariant="light"
            textColor={colors.text}
            value={pickerValue}
            onChange={(event, date) => {
              if (Platform.OS === 'android') {
                setPicking(false);
                if (event.type === 'set' && date) addCustomTime(date);
              } else if (date) {
                setPickerValue(date);
              }
            }}
          />
          {Platform.OS === 'ios' ? (
            <Button
              small
              variant="secondary"
              icon="checkmark"
              label={t(language, 'saveTime')}
              onPress={() => {
                addCustomTime(pickerValue);
                setPicking(false);
              }}
            />
          ) : null}
        </View>
      ) : null}

      <View style={styles.remindRow}>
        <Ionicons name="notifications-outline" size={scale(24)} color={colors.blueText} />
        <View style={{ flex: 1 }}>
          <Text style={type.bodyStrong}>{t(language, 'remindMe')}</Text>
          <Text style={type.muted}>{t(language, 'remindMeSub')}</Text>
        </View>
        <Switch value={reminders} onValueChange={setReminders} trackColor={{ true: colors.green, false: colors.borderStrong }} accessibilityLabel={t(language, 'remindMe')} />
      </View>

      <FieldLabel>{t(language, 'instructionsOptional')}</FieldLabel>
      <Input value={instructions} onChangeText={setInstructions} placeholder={t(language, 'instructionsPlaceholder')} maxLength={200} />

      {error ? (
        <Text style={[type.body, { color: colors.warning }]} accessibilityRole="alert">{error}</Text>
      ) : null}

      <Button variant="green" icon="checkmark" label={t(language, 'saveMedicine')} onPress={save} />
      {existing ? <Button variant="quiet" label={t(language, 'deleteMedicine')} onPress={confirmDelete} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  suggestions: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden', marginTop: -spacing.sm },
  suggestion: { minHeight: scale(48), justifyContent: 'center', paddingHorizontal: spacing.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  timesHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, marginTop: spacing.sm },
  dayRow: { flexDirection: 'row', gap: scale(4) },
  day: { flex: 1, minHeight: scale(52), borderRadius: radius.sm, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  dayOn: { backgroundColor: colors.blue, borderColor: colors.blue },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  slot: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: scale(68),
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    justifyContent: 'center'
  },
  slotOn: { borderColor: colors.blue, backgroundColor: colors.blueSoft },
  customTime: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: scale(44),
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.blue
  },
  addTime: {
    minHeight: scale(52),
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center'
  },
  remindRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface
  }
});
