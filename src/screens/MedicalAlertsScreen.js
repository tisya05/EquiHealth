import React, { useLayoutEffect, useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useApp } from '../context/AppContext';
import { t } from '../i18n/translations';
import { colors, radius, scale, spacing } from '../theme';
import { Button, Card, FieldLabel, Screen, useType } from '../components/ui';
import { formatTime } from './TodayScreen';

// Meal reminder times. Medicine reminders are set per medicine (MedicineForm).
const mealKeys = ['breakfast', 'lunch', 'dinner'];

export default function MealRemindersScreen({ navigation }) {
  const type = useType();
  const { language, mealReminders, updateMealReminder } = useApp();
  const [editingMeal, setEditingMeal] = useState(null);
  const [mealTime, setMealTime] = useState(() => {
    const d = new Date();
    d.setHours(8, 0, 0, 0);
    return d;
  });

  useLayoutEffect(() => {
    navigation.setOptions({ title: t(language, 'mealReminderSettings') });
  }, [navigation, language]);

  const startEdit = (mealKey) => {
    const existing = mealReminders?.[mealKey];
    const d = new Date();
    d.setHours(existing?.hour ?? 8, existing?.minute ?? 0, 0, 0);
    setMealTime(d);
    setEditingMeal(mealKey);
  };

  const save = async (date = mealTime) => {
    if (!editingMeal) return;
    try {
      await updateMealReminder({
        mealKey: editingMeal,
        hour: date.getHours(),
        minute: date.getMinutes(),
        langText: { mealTitle: t(language, 'mealReminderTitle'), mealLabel: t(language, editingMeal), body: t(language, 'reminderBody') }
      });
      setEditingMeal(null);
      Alert.alert(t(language, 'reminderSaved'));
    } catch {
      Alert.alert(t(language, 'reminderError'));
    }
  };

  return (
    <Screen>
      <Card tone="plain" style={styles.listCard}>
        {mealKeys.map((mealKey, idx) => {
          const meal = mealReminders?.[mealKey] || { hour: 8, minute: 0 };
          const d = new Date();
          d.setHours(meal.hour, meal.minute, 0, 0);
          return (
            <View key={mealKey} style={[styles.row, idx > 0 && styles.divider]}>
              <View style={styles.icon}>
                <Ionicons name="restaurant-outline" size={scale(20)} color={colors.greenText} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={type.bodyStrong}>{t(language, mealKey)}</Text>
                <Text style={type.muted}>{formatTime(d, language)}</Text>
              </View>
              <Button small variant="secondary" label={t(language, 'edit')} onPress={() => startEdit(mealKey)} />
            </View>
          );
        })}
      </Card>

      {editingMeal ? (
        <Card tone="green">
          <FieldLabel>{t(language, 'edit')} {t(language, editingMeal)}</FieldLabel>
          <DateTimePicker
            mode="time"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            themeVariant="light"
            textColor={colors.text}
            value={mealTime}
            onChange={(event, date) => {
              if (Platform.OS === 'android') {
                if (event.type === 'set' && date) save(date);
                else setEditingMeal(null);
              } else if (date) {
                setMealTime(date);
              }
            }}
          />
          {Platform.OS === 'ios' ? (
            <Button label={t(language, 'saveTime')} variant="green" icon="checkmark" onPress={() => save()} style={{ marginTop: spacing.md }} />
          ) : null}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  listCard: { paddingVertical: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  icon: { width: scale(40), height: scale(40), borderRadius: radius.sm, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' }
});
