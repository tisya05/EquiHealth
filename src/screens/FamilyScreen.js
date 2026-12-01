import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Share, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useFocusEffect } from '@react-navigation/native';
import { useApp } from '../context/AppContext';
import { useSession } from '../context/SessionContext';
import { createInvite, fetchActiveInvite, fetchLinks, fetchPatientData, removeLink, updateLink } from '../features/family/api';
import { dosesForDay } from '../features/meds/doses';
import { doseLogId } from '../sync/ids';
import { t } from '../i18n/translations';
import { colors, fonts, radius, scale, spacing } from '../theme';
import { Button, Card, NavCard, Screen, SectionTitle, useFontSize, useType } from '../components/ui';

const initial = (name) => (name || '?').trim().charAt(0).toUpperCase() || '?';

function Avatar({ name, tone = 'blue' }) {
  const fs = useFontSize();
  const bg = tone === 'green' ? colors.greenSoft : colors.blueSoft;
  const fg = tone === 'green' ? colors.greenText : colors.blueText;
  return (
    <View style={[styles.avatar, { backgroundColor: bg }]}>
      <Text style={{ fontFamily: fonts.bold, fontSize: fs(20), color: fg }}>{initial(name)}</Text>
    </View>
  );
}

export default function FamilyScreen({ navigation }) {
  const type = useType();
  const fs = useFontSize();
  const { language } = useApp();
  const { authUser } = useSession();
  const [state, setState] = useState({ loading: true, error: null, caringFor: [], myCaregivers: [], invite: null, counts: {} });
  const [busy, setBusy] = useState(false);
  const locale = language === 'hi' ? 'hi-IN' : 'en-US';

  const load = useCallback(async () => {
    if (!authUser) return;
    try {
      const [{ caringFor, myCaregivers }, invite] = await Promise.all([fetchLinks(authUser.id), fetchActiveInvite(authUser.id)]);
      // "N not marked" badge for each person I care for
      const counts = {};
      await Promise.all(
        caringFor.map(async (l) => {
          try {
            const d = await fetchPatientData(l.patient_id);
            const doses = dosesForDay({ ...d, graceMinutes: l.grace_minutes, doseId: doseLogId });
            counts[l.id] = doses.filter((x) => x.status === 'notMarked').length;
          } catch {
            counts[l.id] = null;
          }
        })
      );
      setState({ loading: false, error: null, caringFor, myCaregivers, invite, counts });
    } catch (error) {
      setState((s) => ({ ...s, loading: false, error }));
    }
  }, [authUser]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const nameOf = (l) => l.person?.display_name || t(language, 'familyMember');

  const makeInvite = async () => {
    setBusy(true);
    try {
      const inv = await createInvite();
      setState((s) => ({ ...s, invite: inv }));
    } catch {
      Alert.alert(t(language, 'loadError'));
    }
    setBusy(false);
  };

  const shareInvite = () => {
    const code = state.invite.code;
    const link = Linking.createURL(`invite/${code}`);
    Share.share({ message: t(language, 'inviteShareMessage', { code, link }) });
  };

  const toggleLink = async (l, field, value) => {
    setState((s) => ({ ...s, myCaregivers: s.myCaregivers.map((x) => (x.id === l.id ? { ...x, [field]: value } : x)) }));
    try {
      await updateLink(l.id, { [field]: value });
    } catch {
      Alert.alert(t(language, 'loadError'));
      load();
    }
  };

  const confirmRemove = (l) =>
    Alert.alert(t(language, 'removePersonTitle', { name: nameOf(l) }), t(language, 'removePersonBody', { name: nameOf(l) }), [
      { text: t(language, 'cancel'), style: 'cancel' },
      {
        text: t(language, 'removePerson'),
        style: 'destructive',
        onPress: async () => {
          try {
            await removeLink(l.id);
          } catch {
            Alert.alert(t(language, 'loadError'));
          }
          load();
        }
      }
    ]);

  if (state.loading) {
    return (
      <Screen safeTop title={t(language, 'familyTitle')}>
        <ActivityIndicator color={colors.blue} size="large" style={{ marginTop: spacing.xl }} />
      </Screen>
    );
  }

  return (
    <Screen safeTop title={t(language, 'familyTitle')} subtitle={t(language, 'familySubtitle')}>
      {state.error ? (
        <Card tone="warning" style={{ gap: spacing.md }}>
          <Text style={type.body}>{t(language, 'loadError')}</Text>
          <Button small variant="secondary" icon="refresh" label={t(language, 'retry')} onPress={load} />
        </Card>
      ) : null}

      {state.caringFor.length ? (
        <>
          <SectionTitle>{t(language, 'peopleICareFor')}</SectionTitle>
          {state.caringFor.map((l) => {
            const n = state.counts[l.id];
            return (
              <Card
                key={l.id}
                tone="plain"
                style={styles.row}
                onPress={() => navigation.navigate('CaregiverPatient', { linkId: l.id, patientId: l.patient_id, name: nameOf(l) })}
                accessibilityLabel={nameOf(l)}
              >
                <Avatar name={nameOf(l)} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={type.bodyStrong}>{nameOf(l)}</Text>
                  {n !== null && n !== undefined ? (
                    <Text style={[type.muted, { color: n ? colors.warning : colors.greenText }]}>
                      {n ? t(language, 'notMarkedBadge', { n }) : t(language, 'allGood')}
                    </Text>
                  ) : null}
                </View>
                <Ionicons name="chevron-forward" size={scale(22)} color={colors.textMuted} />
              </Card>
            );
          })}
        </>
      ) : null}

      <NavCard
        icon="people-outline"
        title={t(language, 'careForSomeone')}
        subtitle={t(language, 'careForSomeoneSub')}
        onPress={() => navigation.navigate('JoinFamily')}
      />

      <SectionTitle>{t(language, 'myFamily')}</SectionTitle>
      {state.myCaregivers.length ? (
        <Card tone="plain" style={{ paddingVertical: spacing.xs }}>
          {state.myCaregivers.map((l, i) => (
            <View key={l.id} style={[styles.caregiver, i > 0 && styles.divider]}>
              <View style={styles.row}>
                <Avatar name={nameOf(l)} tone="green" />
                <View style={{ flex: 1 }}>
                  <Text style={type.bodyStrong}>{nameOf(l)}</Text>
                  <Text style={type.muted}>
                    {t(language, 'linkedSince', { date: new Date(l.created_at).toLocaleDateString(locale, { day: 'numeric', month: 'short' }) })}
                  </Text>
                </View>
                <Button small variant="quiet" label={t(language, 'removePerson')} onPress={() => confirmRemove(l)} />
              </View>
              <View style={styles.settingRow}>
                <Text style={[type.body, { flex: 1 }]}>{t(language, 'medsAlwaysShared')}</Text>
                <Text style={[type.label, { color: colors.greenText }]}>{t(language, 'always')}</Text>
              </View>
              <View style={styles.settingRow}>
                <Text style={[type.body, { flex: 1 }]}>{t(language, 'shareReadings')}</Text>
                <Switch
                  value={!!l.share_readings}
                  onValueChange={(v) => toggleLink(l, 'share_readings', v)}
                  trackColor={{ true: colors.green, false: colors.borderStrong }}
                  accessibilityLabel={`${t(language, 'shareReadings')}: ${nameOf(l)}`}
                />
              </View>
              <View style={styles.settingRow}>
                <View style={{ flex: 1 }}>
                  <Text style={type.body}>{t(language, 'canManageMeds')}</Text>
                  <Text style={type.label}>{t(language, 'canManageMedsSub')}</Text>
                </View>
                <Switch
                  value={!!l.can_manage_meds}
                  onValueChange={(v) => toggleLink(l, 'can_manage_meds', v)}
                  trackColor={{ true: colors.green, false: colors.borderStrong }}
                  accessibilityLabel={`${t(language, 'canManageMeds')}: ${nameOf(l)}`}
                />
              </View>
            </View>
          ))}
        </Card>
      ) : (
        <Text style={type.muted}>{t(language, 'myFamilyEmpty')}</Text>
      )}

      <Card tone="blue" style={{ gap: spacing.md }}>
        <Text style={type.heading} accessibilityRole="header">{t(language, 'inviteTitle')}</Text>
        <Text style={type.body}>{t(language, 'inviteBody')}</Text>
        {state.invite ? (
          <>
            <View style={styles.codeBox}>
              <Text style={type.label}>{t(language, 'inviteCode')}</Text>
              <Text
                style={[styles.code, { fontSize: fs(36), lineHeight: fs(44) }]}
                accessibilityLabel={state.invite.code.split('').filter((c) => c !== '-').join(' ')}
                selectable
              >
                {state.invite.code}
              </Text>
              <Text style={type.label}>
                {t(language, 'expiresAt', {
                  time: new Date(state.invite.expires_at).toLocaleString(locale, { weekday: 'short', hour: 'numeric', minute: '2-digit' })
                })}
              </Text>
            </View>
            <Button icon="share-outline" label={t(language, 'shareInvite')} onPress={shareInvite} />
            <Button small variant="quiet" label={t(language, 'newCode')} onPress={makeInvite} disabled={busy} />
          </>
        ) : (
          <Button icon="add" label={t(language, 'createInvite')} onPress={makeInvite} disabled={busy} />
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { width: scale(48), height: scale(48), borderRadius: scale(24), alignItems: 'center', justifyContent: 'center' },
  caregiver: { paddingVertical: spacing.md, gap: spacing.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingLeft: scale(48) + spacing.md, minHeight: scale(44) },
  codeBox: { backgroundColor: colors.background, borderRadius: radius.md, padding: spacing.md, alignItems: 'center', gap: spacing.xs },
  code: { fontFamily: fonts.bold, color: colors.text, letterSpacing: 4 }
});
