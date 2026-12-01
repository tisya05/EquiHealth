import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { useSession } from '../context/SessionContext';
import { formatDose } from '../features/meds/doses';
import { recordDose, undoDose } from '../features/meds/reminders';
import { useTodayDoses } from '../features/meds/useMeds';
import SkipReasonSheet from '../features/meds/SkipReasonSheet';
import { t } from '../i18n/translations';
import { colors, fonts, radius, scale, spacing } from '../theme';
import { Button, Card, NavCard, Screen, SectionTitle, useFontSize, useType } from '../components/ui';

export const formatTime = (date, language) =>
  new Date(date).toLocaleTimeString(language === 'hi' ? 'hi-IN' : 'en-US', { hour: 'numeric', minute: '2-digit' });

const partLabel = { morning: 'partMorning', afternoon: 'partAfternoon', evening: 'partEvening', night: 'partNight' };

function StatusIcon({ status }) {
  if (status === 'taken') {
    return (
      <View style={[styles.statusIcon, { backgroundColor: colors.green }]}>
        <Ionicons name="checkmark" size={scale(20)} color={colors.onAccent} />
      </View>
    );
  }
  if (status === 'notMarked') {
    return (
      <View style={[styles.statusIcon, { backgroundColor: colors.warningSoft, borderWidth: 2.5, borderColor: colors.warning }]}>
        <Ionicons name="alert" size={scale(18)} color={colors.warning} />
      </View>
    );
  }
  const ring = status === 'upcoming' ? colors.borderStrong : colors.blue;
  return <View style={[styles.statusIcon, { borderWidth: 2.5, borderColor: ring }]} />;
}

function DoseRow({ dose, language, onToggle, onSkip, first }) {
  const type = useType();
  const fs = useFontSize();
  const time = formatTime(dose.time, language);
  const taken = dose.status === 'taken';
  const recorded = taken || dose.status === 'skipped';
  let text;
  let color;
  if (taken) {
    text = t(language, 'statusTaken', { time: formatTime(dose.log.logged_at, language) });
    color = colors.greenText;
  } else if (dose.status === 'skipped') {
    const reason = dose.log?.skip_reason && dose.log.skip_reason !== 'other' ? t(language, `reasonShort_${dose.log.skip_reason}`) : null;
    text = reason ? t(language, 'statusSkippedReason', { reason }) : t(language, 'statusSkipped');
    color = colors.textMuted;
  } else if (dose.status === 'notMarked') {
    text = t(language, 'statusNotMarked', { time });
    color = colors.warning;
  } else if (dose.status === 'due') {
    text = t(language, 'statusDueNow', { time });
    color = colors.blueText;
  } else {
    text = t(language, 'statusDue', { time });
    color = colors.textMuted;
  }
  const label = `${dose.medication.name} ${formatDose(dose.medication)}`.trim();

  return (
    <View style={[styles.doseRow, !first && styles.divider]}>
      <StatusIcon status={dose.status} />
      <View style={{ flex: 1 }}>
        <Text style={type.bodyStrong}>
          {dose.medication.name}
          {formatDose(dose.medication) ? <Text style={[type.body, { color: colors.textMuted }]}> {formatDose(dose.medication)}</Text> : null}
        </Text>
        <Text style={[type.muted, { color }]}>{text}</Text>
      </View>
      <View style={styles.btnCol}>
        <Pressable
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityLabel={`${recorded ? t(language, 'btnUndo') : t(language, 'btnTaken')}: ${label}, ${time}`}
          style={({ pressed }) => [styles.doseBtn, recorded ? styles.doseBtnUndo : styles.doseBtnTake, pressed && { opacity: 0.7 }]}
        >
          <Text style={[styles.doseBtnText, { fontSize: fs(16), color: recorded ? colors.blueText : colors.onAccent }]}>
            {recorded ? t(language, 'btnUndo') : t(language, 'btnTaken')}
          </Text>
        </Pressable>
        {!recorded ? (
          <Pressable
            onPress={onSkip}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`${t(language, 'btnSkip')}: ${label}, ${time}`}
            style={({ pressed }) => [styles.skipBtn, pressed && { opacity: 0.6 }]}
          >
            <Text style={[styles.skipText, { fontSize: fs(15) }]}>{t(language, 'btnSkip')}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export default function TodayScreen({ navigation }) {
  const type = useType();
  const fs = useFontSize();
  const { language, user } = useApp();
  const { engine, online, syncStatus } = useSession();
  const { groups, taken, total } = useTodayDoses();
  const [skipping, setSkipping] = useState(null); // dose being skipped

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'goodMorning' : hour < 17 ? 'goodAfternoon' : 'goodEvening';
  const today = new Date().toLocaleDateString(language === 'hi' ? 'hi-IN' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long' });
  const showOffline = !online || (syncStatus?.pending > 0 && !!syncStatus?.lastError);

  const toggle = (dose) => {
    if (!engine) return;
    if (dose.status === 'taken' || dose.status === 'skipped') undoDose(engine, dose.id);
    else recordDose(engine, { medicationId: dose.medication.id, scheduleId: dose.scheduleId, scheduledFor: dose.scheduledFor, status: 'taken' });
  };

  return (
    <Screen safeTop>
      <SkipReasonSheet
        visible={!!skipping}
        language={language}
        title={skipping ? `${skipping.medication.name} · ${formatTime(skipping.time, language)}` : ''}
        onCancel={() => setSkipping(null)}
        onPick={(reason) => {
          const d = skipping;
          setSkipping(null);
          if (engine && d) {
            recordDose(engine, { medicationId: d.medication.id, scheduleId: d.scheduleId, scheduledFor: d.scheduledFor, status: 'skipped', skipReason: reason });
          }
        }}
      />
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={type.title} accessibilityRole="header">
            {t(language, greet)}{user?.name ? `, ${user.name.split(' ')[0]}` : ''}
          </Text>
          <Text style={type.muted}>{today}</Text>
        </View>
        <Pressable
          onPress={() => navigation.navigate('Settings')}
          accessibilityRole="button"
          accessibilityLabel={t(language, 'settingsTitle')}
          style={({ pressed }) => [styles.gear, pressed && { opacity: 0.7 }]}
        >
          <Ionicons name="settings-outline" size={scale(24)} color={colors.textMuted} />
        </Pressable>
      </View>

      {total ? (
        <Card tone="blue" style={{ gap: spacing.sm }}>
          <View style={styles.progressHead}>
            <Text style={[type.label, { color: colors.blueText }]}>{t(language, 'medsToday')}</Text>
            <Text style={[styles.progressValue, { fontSize: fs(26) }]}>
              {taken} <Text style={[type.body, { color: colors.textMuted }]}>{t(language, 'takenOf', { total })}</Text>
            </Text>
          </View>
          <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: taken }}>
            <View style={[styles.fill, { width: `${Math.round((taken / total) * 100)}%` }]} />
          </View>
        </Card>
      ) : null}

      {showOffline ? (
        <View style={styles.offline}>
          <Ionicons name="cloud-offline-outline" size={scale(20)} color={colors.textMuted} />
          <Text style={[type.label, { flex: 1 }]}>{t(language, 'offlineSavedShort')}</Text>
        </View>
      ) : null}

      {groups.length ? (
        groups.map((g) => (
          <View key={g.part} style={{ gap: spacing.sm }}>
            <SectionTitle>{t(language, partLabel[g.part])}</SectionTitle>
            <Card tone="plain" style={styles.listCard}>
              {g.doses.map((d, i) => (
                <DoseRow key={d.id} dose={d} language={language} first={i === 0} onToggle={() => toggle(d)} onSkip={() => setSkipping(d)} />
              ))}
            </Card>
          </View>
        ))
      ) : (
        <Card tone="plain" style={{ gap: spacing.md }}>
          <Text style={type.bodyStrong}>{t(language, total ? 'noDosesToday' : 'noMedsYet')}</Text>
          {!total ? <Text style={type.muted}>{t(language, 'noMedsBody')}</Text> : null}
          <Button icon="add" label={t(language, 'addMedicine')} onPress={() => navigation.navigate('MedicineForm')} />
        </Card>
      )}

      <NavCard
        icon="book-outline"
        tint={colors.greenText}
        bg={colors.greenSoft}
        title={t(language, 'diseaseInfo')}
        subtitle={t(language, 'diseaseInfoCard')}
        onPress={() => navigation.navigate('DiseaseInfo')}
      />
      <NavCard
        icon="chatbubble-ellipses-outline"
        title={t(language, 'askTitle')}
        subtitle={t(language, 'askHomeSubtitle')}
        onPress={() => navigation.navigate('Ask')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  gear: {
    width: scale(52),
    height: scale(52),
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  progressHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: spacing.sm, flexWrap: 'wrap' },
  progressValue: { fontFamily: fonts.bold, color: colors.text },
  track: { height: scale(10), borderRadius: radius.pill, backgroundColor: colors.background, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.green },
  offline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  listCard: { paddingVertical: spacing.xs },
  doseRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  statusIcon: { width: scale(34), height: scale(34), borderRadius: scale(17), alignItems: 'center', justifyContent: 'center' },
  doseBtn: { minHeight: scale(48), minWidth: scale(76), paddingHorizontal: spacing.md, borderRadius: radius.sm, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  doseBtnTake: { backgroundColor: colors.green, borderColor: colors.green },
  doseBtnUndo: { backgroundColor: colors.background, borderColor: colors.borderStrong },
  doseBtnText: { fontFamily: fonts.semibold },
  btnCol: { alignItems: 'center', gap: 2 },
  skipBtn: { minHeight: scale(36), minWidth: scale(76), alignItems: 'center', justifyContent: 'center' },
  skipText: { fontFamily: fonts.semibold, color: colors.textMuted, textDecorationLine: 'underline' }
});
