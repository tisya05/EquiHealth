import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { useSession } from '../context/SessionContext';
import { fetchLinks, fetchPatientData, removeLink, subscribeToPatient, updateLink } from '../features/family/api';
import { pushSupported } from '../features/family/push';
import HealthTrends from '../features/health/HealthTrends';
import { dosesForDay, formatDays, formatDose, scheduledDate } from '../features/meds/doses';
import { useMinuteTick } from '../features/meds/useMeds';
import { doseLogId } from '../sync/ids';
import { t } from '../i18n/translations';
import { colors, fonts, radius, scale, spacing } from '../theme';
import { Button, Card, Screen, SectionTitle, useFontSize, useType } from '../components/ui';
import { formatTime } from './TodayScreen';

const GRACES = [15, 30, 60, 120];
const DOT = { taken: colors.green, notMarked: '#D97706', due: colors.blue, upcoming: colors.borderStrong, skipped: colors.textMuted };

export default function CaregiverPatientScreen({ navigation, route }) {
  const type = useType();
  const fs = useFontSize();
  const { language } = useApp();
  const { authUser } = useSession();
  const { linkId, patientId } = route.params;
  const [link, setLink] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [checkedAt, setCheckedAt] = useState(null);
  const now = useMinuteTick();
  const name = link?.person?.display_name || route.params?.name || t(language, 'familyMember');

  useLayoutEffect(() => {
    navigation.setOptions({ title: name });
  }, [navigation, name]);

  const load = useCallback(async () => {
    try {
      const [{ caringFor }, d] = await Promise.all([fetchLinks(authUser.id), fetchPatientData(patientId)]);
      const l = caringFor.find((x) => x.id === linkId);
      if (!l) {
        navigation.goBack(); // link was removed
        return;
      }
      setLink(l);
      setData(d);
      setError(null);
      setCheckedAt(new Date());
    } catch (e) {
      setError(e);
    }
  }, [authUser, patientId, linkId, navigation]);

  // Initial load, live updates, and a 60 s safety refresh.
  useEffect(() => {
    load();
    const unsubscribe = subscribeToPatient(patientId, () => load());
    const id = setInterval(load, 60000);
    return () => {
      unsubscribe();
      clearInterval(id);
    };
  }, [load, patientId]);

  const doses = useMemo(
    () => (data && link ? dosesForDay({ ...data, now, graceMinutes: link.grace_minutes, doseId: doseLogId }) : []),
    [data, link, now]
  );

  const medsWithSchedules = useMemo(() => {
    if (!data) return [];
    return data.medications
      .map((m) => ({
        ...m,
        schedules: data.schedules.filter((sc) => sc.medication_id === m.id).sort((a, b) => String(a.time_of_day).localeCompare(String(b.time_of_day)))
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [data]);

  const setGrace = async (g) => {
    setLink((l) => ({ ...l, grace_minutes: g }));
    try {
      await updateLink(linkId, { grace_minutes: g });
    } catch {
      Alert.alert(t(language, 'loadError'));
      load();
    }
  };
  const setAlerts = async (v) => {
    setLink((l) => ({ ...l, alerts_enabled: v }));
    try {
      await updateLink(linkId, { alerts_enabled: v });
    } catch {
      Alert.alert(t(language, 'loadError'));
      load();
    }
  };
  const stop = () =>
    Alert.alert(t(language, 'stopCaring', { name }), t(language, 'stopCaringBody', { name }), [
      { text: t(language, 'cancel'), style: 'cancel' },
      {
        text: t(language, 'removePerson'),
        style: 'destructive',
        onPress: async () => {
          try {
            await removeLink(linkId);
            navigation.goBack();
          } catch {
            Alert.alert(t(language, 'loadError'));
          }
        }
      }
    ]);

  if (!data && !error) {
    return (
      <Screen>
        <ActivityIndicator color={colors.blue} size="large" style={{ marginTop: spacing.xl }} />
      </Screen>
    );
  }

  const statusText = (d) => {
    if (d.status === 'taken') return t(language, 'cgStatusTaken', { time: formatTime(d.log.logged_at, language) });
    if (d.status === 'skipped') {
      const r = d.log?.skip_reason;
      return r && r !== 'other' ? t(language, 'statusSkippedReason', { reason: t(language, `reasonShort_${r}`) }) : t(language, 'cgStatusSkipped');
    }
    if (d.status === 'notMarked') return t(language, 'cgStatusNotMarked', { n: d.minutesLate });
    if (d.status === 'due') return t(language, 'cgStatusDueNow');
    return t(language, 'cgStatusUpcoming', { time: formatTime(d.time, language) });
  };
  const statusColor = { taken: colors.greenText, notMarked: colors.warning, due: colors.blueText, upcoming: colors.textMuted, skipped: colors.textMuted };

  return (
    <Screen>
      {checkedAt ? (
        <Text style={type.label}>{t(language, 'lastUpdated', { time: formatTime(checkedAt, language) })}</Text>
      ) : null}
      {error ? (
        <Card tone="warning" style={{ gap: spacing.md }}>
          <Text style={type.body}>{t(language, 'loadError')}</Text>
          <Button small variant="secondary" icon="refresh" label={t(language, 'retry')} onPress={load} />
        </Card>
      ) : null}

      <SectionTitle>{t(language, 'caregiverTodayTitle')}</SectionTitle>
      <Card tone="plain" style={{ paddingVertical: spacing.xs }}>
        {doses.length ? (
          doses.map((d, i) => (
            <View key={d.id} style={[styles.doseRow, i > 0 && styles.divider]}>
              <View style={[styles.dot, { backgroundColor: DOT[d.status] }]} />
              <View style={{ flex: 1 }}>
                <Text style={type.bodyStrong}>
                  {d.medication.name}
                  <Text style={[type.body, { color: colors.textMuted }]}> {[formatDose(d.medication), formatTime(d.time, language)].filter(Boolean).join(' · ')}</Text>
                </Text>
                <Text style={[type.muted, { color: statusColor[d.status] }]}>{statusText(d)}</Text>
              </View>
            </View>
          ))
        ) : (
          <Text style={[type.muted, { paddingVertical: spacing.md }]}>{t(language, 'noMedsForPerson')}</Text>
        )}
      </Card>

      {link ? (
        <Card tone="default" style={{ gap: spacing.md }}>
          <Text style={type.bodyStrong}>{t(language, 'graceTitle')}</Text>
          <View style={styles.graceRow} accessibilityRole="radiogroup">
            {GRACES.map((g) => {
              const on = link.grace_minutes === g;
              return (
                <Pressable
                  key={g}
                  onPress={() => setGrace(g)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  style={({ pressed }) => [styles.grace, on && styles.graceOn, pressed && { opacity: 0.7 }]}
                >
                  <Text style={{ fontFamily: fonts.semibold, fontSize: fs(16), color: on ? colors.onAccent : colors.text }}>
                    {t(language, `grace${g}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={type.body}>{t(language, 'alertMe')}</Text>
              <Text style={type.label}>
                {Platform.OS !== 'android' ? t(language, 'alertAndroidOnly') : !pushSupported() ? t(language, 'alertNotReady') : ''}
              </Text>
            </View>
            <Switch
              value={!!link.alerts_enabled}
              onValueChange={setAlerts}
              trackColor={{ true: colors.green, false: colors.borderStrong }}
              accessibilityLabel={t(language, 'alertMe')}
            />
          </View>
        </Card>
      ) : null}

      {link?.can_manage_meds ? (
        <>
          <SectionTitle>{t(language, 'caregiverMedsTitle')}</SectionTitle>
          <Text style={type.muted}>{t(language, 'caregiverCanEdit', { name })}</Text>
          {medsWithSchedules.map((m) => (
            <Card
              key={m.id}
              tone="plain"
              style={styles.medRow}
              onPress={() => navigation.navigate('MedicineForm', { patientId, patientName: name, medicationId: m.id, medication: m })}
              accessibilityLabel={`${t(language, 'editMedicine')}: ${m.name}`}
            >
              <View style={{ flex: 1 }}>
                <Text style={type.bodyStrong}>
                  {m.name}
                  {formatDose(m) ? <Text style={[type.body, { color: colors.textMuted }]}> {formatDose(m)}</Text> : null}
                </Text>
                <Text style={type.muted}>
                  {[formatDays(m.schedules[0]?.days_of_week, language === 'hi' ? 'hi-IN' : 'en-US'), ...m.schedules.map((sc) => formatTime(scheduledDate(new Date(), sc.time_of_day), language))].filter(Boolean).join(' · ')}
                </Text>
              </View>
            </Card>
          ))}
          <Button small variant="secondary" icon="add" label={t(language, 'addMedicine')} onPress={() => navigation.navigate('MedicineForm', { patientId, patientName: name })} />
        </>
      ) : null}

      <SectionTitle>{t(language, 'readingsTitle')}</SectionTitle>
      {link?.share_readings ? (
        <HealthTrends readings={data?.readings || []} language={language} />
      ) : (
        <Text style={type.muted}>{t(language, 'readingsNotShared', { name })}</Text>
      )}

      <Button variant="quiet" label={t(language, 'stopCaring', { name })} onPress={stop} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  doseRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  dot: { width: scale(14), height: scale(14), borderRadius: scale(7) },
  graceRow: { flexDirection: 'row', gap: spacing.sm },
  grace: { flex: 1, minHeight: scale(48), borderRadius: radius.sm, borderWidth: 1.5, borderColor: colors.borderStrong, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  graceOn: { backgroundColor: colors.blue, borderColor: colors.blue },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  medRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md }
});
