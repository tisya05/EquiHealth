import React, { useLayoutEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { illnessData } from '../data/illnessData';
import { t } from '../i18n/translations';
import { colors, fonts, radius, scale, spacing } from '../theme';
import { Card, CheckRow, NavCard, Screen, SectionTitle, useFontSize, useType } from '../components/ui';

function Stat({ label, value, total, color }) {
  const type = useType();
  const fs = useFontSize();
  return (
    <View style={styles.stat}>
      <Text style={type.label}>{label}</Text>
      <Text style={[styles.statValue, { color, fontSize: fs(32), lineHeight: fs(40) }]}>
        {value}
        <Text style={[styles.statTotal, { fontSize: fs(19) }]}> / {total}</Text>
      </Text>
    </View>
  );
}

export default function HomeScreen({ navigation }) {
  const type = useType();
  const fs = useFontSize();
  const {
    language,
    primaryIllness,
    user,
    nextReminder,
    selectedMedications,
    medicationCatalog,
    getCombinedMedications,
    medicationChecklist,
    mealChecklist,
    toggleMedicationTaken,
    toggleMealTaken,
    medicationTaken,
    medicationTotal
  } = useApp();

  useLayoutEffect(() => {
    navigation.setOptions({ title: t(language, 'appName') });
  }, [navigation, language]);

  const meds = selectedMedications.length ? selectedMedications : (medicationCatalog.length ? medicationCatalog : getCombinedMedications(language));
  const illnessLabel = illnessData[primaryIllness]?.labels?.[language] || primaryIllness;
  const nextReminderName = nextReminder
    ? (t(language, nextReminder.label) !== nextReminder.label ? t(language, nextReminder.label) : (nextReminder.label || nextReminder.medName))
    : null;
  const nextReminderTime = nextReminder
    ? `${String(nextReminder.hour).padStart(2, '0')}:${String(nextReminder.minute).padStart(2, '0')}`
    : null;
  const mealsDone = ['breakfast', 'lunch', 'dinner'].filter((k) => !!mealChecklist[k]).length;

  return (
    <Screen
      safeTop
      title={`${t(language, 'welcome')}${user?.name ? `, ${user.name}` : ''}`}
      subtitle={t(language, 'homeSubtitle')}
    >
      <Card tone="blue" onPress={() => navigation.navigate('MedicalAlerts')} accessibilityLabel={t(language, 'nextReminder')}>
        <View style={styles.reminderRow}>
          <View style={styles.reminderIcon}>
            <Ionicons name="alarm-outline" size={scale(26)} color={colors.onAccent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[type.label, { color: colors.blueText }]}>{t(language, 'nextReminder')}</Text>
            <Text style={[styles.reminderValue, { fontSize: fs(21), lineHeight: fs(28) }]}>
              {nextReminderName ? `${nextReminderName} · ${nextReminderTime}` : t(language, 'none')}
            </Text>
            <Text style={type.muted}>{t(language, 'selectedIllness')}: {illnessLabel}</Text>
          </View>
        </View>
      </Card>

      <View style={styles.statsRow}>
        <Stat
          label={t(language, 'medicationCounter')}
          value={medicationTaken}
          total={medicationTotal || meds.length || 0}
          color={colors.blueText}
        />
        <Stat label={t(language, 'mealsTracker')} value={mealsDone} total={3} color={colors.greenText} />
      </View>

      <NavCard
        tone="blue"
        icon="chatbubble-ellipses-outline"
        tint={colors.onAccent}
        bg={colors.blue}
        title={t(language, 'askTitle')}
        subtitle={t(language, 'askHomeSubtitle')}
        onPress={() => navigation.navigate('Ask')}
      />

      <SectionTitle>{t(language, 'scheduleSummary')}</SectionTitle>
      <Card tone="plain" style={styles.listCard}>
        {meds.map((med) => (
          <CheckRow key={med} label={med} checked={!!medicationChecklist[med]} onPress={() => toggleMedicationTaken(med)} />
        ))}
      </Card>

      <SectionTitle>{t(language, 'mealsTracker')}</SectionTitle>
      <Card tone="plain" style={styles.listCard}>
        {['breakfast', 'lunch', 'dinner'].map((meal) => (
          <CheckRow key={meal} label={t(language, meal)} checked={!!mealChecklist[meal]} onPress={() => toggleMealTaken(meal)} />
        ))}
      </Card>

      <SectionTitle>{t(language, 'quickActions')}</SectionTitle>
      <NavCard
        icon="book-outline"
        tint={colors.greenText}
        bg={colors.greenSoft}
        title={t(language, 'diseaseInfo')}
        subtitle={t(language, 'diseaseInfoSubtitle')}
        onPress={() => navigation.navigate('DiseaseInfo')}
      />
      <NavCard
        icon="stats-chart-outline"
        title={t(language, 'logsAndTracking')}
        subtitle={t(language, 'viewAllLogs')}
        onPress={() => navigation.navigate('AllLogs')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  reminderRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  reminderIcon: {
    width: scale(52),
    height: scale(52),
    borderRadius: radius.md,
    backgroundColor: colors.blue,
    alignItems: 'center',
    justifyContent: 'center'
  },
  reminderValue: { fontFamily: fonts.semibold, color: colors.text, marginVertical: 2 },
  statsRow: { flexDirection: 'row', gap: spacing.md },
  stat: { flex: 1, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.xs, backgroundColor: colors.surface },
  statValue: { fontFamily: fonts.bold },
  statTotal: { fontFamily: fonts.medium, color: colors.textMuted },
  listCard: { paddingVertical: spacing.sm }
});
