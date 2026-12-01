import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { formatDays, formatDose, scheduledDate } from '../features/meds/doses';
import { useMedicines } from '../features/meds/useMeds';
import { t } from '../i18n/translations';
import { colors, scale, spacing } from '../theme';
import { Button, Card, Screen, useType } from '../components/ui';
import { formatTime } from './TodayScreen';

export default function MedicinesScreen({ navigation }) {
  const type = useType();
  const { language } = useApp();
  const medicines = useMedicines();

  return (
    <Screen safeTop title={t(language, 'tabMedicines')}>
      <Button icon="add" label={t(language, 'addMedicine')} onPress={() => navigation.navigate('MedicineForm')} />

      {medicines.length ? (
        medicines.map((m) => {
          const days = formatDays(m.schedules[0]?.days_of_week, language === 'hi' ? 'hi-IN' : 'en-US');
          const times = [days, ...m.schedules.map((s) => formatTime(scheduledDate(new Date(), s.time_of_day), language))].filter(Boolean).join(' · ');
          return (
            <Card
              key={m.id}
              tone="plain"
              onPress={() => navigation.navigate('MedicineForm', { medicationId: m.id })}
              accessibilityLabel={`${t(language, 'editMedicine')}: ${m.name}`}
              style={styles.row}
            >
              <View style={styles.icon}>
                <Ionicons name="medkit-outline" size={scale(24)} color={colors.blueText} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={type.bodyStrong}>
                  {m.name}
                  {formatDose(m) ? <Text style={[type.body, { color: colors.textMuted }]}> {formatDose(m)}</Text> : null}
                </Text>
                <Text style={type.muted}>{times || '—'}</Text>
                {m.reminders_enabled === false ? (
                  <Text style={[type.label, { color: colors.warning }]}>{t(language, 'reminderOff')}</Text>
                ) : null}
              </View>
              <Ionicons name="chevron-forward" size={scale(22)} color={colors.textMuted} />
            </Card>
          );
        })
      ) : (
        <Card tone="default" style={{ gap: spacing.sm }}>
          <Text style={type.bodyStrong}>{t(language, 'noMedsYet')}</Text>
          <Text style={type.muted}>{t(language, 'noMedsBody')}</Text>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: {
    width: scale(48),
    height: scale(48),
    borderRadius: scale(14),
    backgroundColor: colors.blueSoft,
    alignItems: 'center',
    justifyContent: 'center'
  }
});
