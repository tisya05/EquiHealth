import React, { useLayoutEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';
import { useApp } from '../context/AppContext';
import { useSession } from '../context/SessionContext';
import { illnessData, illnessOptions } from '../data/illnessData';
import { t } from '../i18n/translations';
import { colors, fonts, radius, scale, scaledFont, spacing } from '../theme';
import { Button, Card, Chip, Screen, SectionTitle, useType } from '../components/ui';

export default function SettingsScreen({ navigation }) {
  const type = useType();
  const { language, selectedIllnesses, user, textScale, updateSettings } = useApp();
  const { syncStatus, online, signOut, deleteAccount, engine } = useSession();
  const [langChoice, setLangChoice] = useState(language);
  const [illnessChoices, setIllnessChoices] = useState(selectedIllnesses);
  const [scaleChoice, setScaleChoice] = useState(textScale || 1);

  useLayoutEffect(() => {
    navigation.setOptions({ title: t(language, 'settingsTitle') });
  }, [navigation, language]);

  const toggleChoice = (illnessKey) => {
    if (illnessChoices.includes(illnessKey)) {
      if (illnessChoices.length === 1) return;
      setIllnessChoices(illnessChoices.filter((i) => i !== illnessKey));
      return;
    }
    setIllnessChoices([...illnessChoices, illnessKey]);
  };

  const onSave = async () => {
    await updateSettings({
      lang: langChoice,
      illnessKeys: illnessChoices,
      textScaleValue: scaleChoice
    });
    Alert.alert(t(langChoice, 'settingsSaved'));
  };

  // ---- Account & sync -------------------------------------------------
  const pending = syncStatus?.pending || 0;
  const rejected = syncStatus?.rejected || [];
  let syncText = t(language, 'syncSaved');
  let syncIcon = 'cloud-done-outline';
  let syncColor = colors.greenText;
  let syncTone = 'green';
  if (rejected.length) {
    syncText = t(language, 'syncRejected', { msg: rejected[rejected.length - 1].message });
    syncIcon = 'alert-circle-outline'; syncColor = colors.warning; syncTone = 'warning';
  } else if (!online) {
    syncText = t(language, 'syncOffline');
    syncIcon = 'cloud-offline-outline'; syncColor = colors.textMuted; syncTone = 'default';
  } else if (pending) {
    syncText = t(language, 'syncPending', { n: pending });
    syncIcon = 'sync-outline'; syncColor = colors.blueText; syncTone = 'blue';
  }

  const onSignOut = async () => {
    const res = await signOut();
    if (res.pending) {
      Alert.alert(t(language, 'unsyncedTitle'), t(language, 'unsyncedBody', { n: res.pending }), [
        { text: t(language, 'cancel'), style: 'cancel' },
        { text: t(language, 'signOutAnyway'), style: 'destructive', onPress: () => signOut({ force: true }) }
      ]);
    }
  };

  const onDelete = () => {
    Alert.alert(t(language, 'deleteAccountTitle'), t(language, 'deleteAccountBody'), [
      { text: t(language, 'cancel'), style: 'cancel' },
      {
        text: t(language, 'deleteConfirm'),
        style: 'destructive',
        onPress: async () => {
          const res = await deleteAccount();
          if (res.error) Alert.alert(t(language, 'authErrorGeneric'));
        }
      }
    ]);
  };

  return (
    <Screen safeTop title={t(langChoice, 'settingsTitle')} textScale={textScale}>
      <Card tone="plain" style={styles.profileCard}>
        <View style={styles.avatar}>
          <Ionicons name="person" size={scale(24)} color={colors.blueText} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={type.bodyStrong}>{user?.name || '-'}</Text>
          <Text style={type.muted}>{user?.email || '-'}</Text>
        </View>
      </Card>

      <SectionTitle>{t(langChoice, 'languageSetting')}</SectionTitle>
      <View style={styles.rowWrap}>
        <Chip label={t('en', 'english')} selected={langChoice === 'en'} onPress={() => setLangChoice('en')} />
        <Chip label={t('hi', 'hindi')} selected={langChoice === 'hi'} onPress={() => setLangChoice('hi')} />
      </View>

      <SectionTitle>{t(langChoice, 'illnessSetting')}</SectionTitle>
      <View style={styles.rowWrap}>
        {illnessOptions.map((key) => (
          <Chip
            key={key}
            tone="green"
            label={illnessData[key].labels[langChoice]}
            selected={illnessChoices.includes(key)}
            onPress={() => toggleChoice(key)}
          />
        ))}
      </View>

      <SectionTitle>{t(langChoice, 'accessibility')}</SectionTitle>
      <Card tone="plain">
        <Text style={type.label}>
          {t(langChoice, 'textSize')}: <Text style={styles.value}>{scaleChoice.toFixed(2)}x</Text>
        </Text>
        <Slider
          minimumValue={0.9}
          maximumValue={1.4}
          step={0.05}
          value={scaleChoice}
          minimumTrackTintColor={colors.blue}
          maximumTrackTintColor={colors.borderStrong}
          thumbTintColor={colors.blue}
          onValueChange={setScaleChoice}
          accessibilityLabel={t(langChoice, 'textSize')}
        />
        <View style={styles.preview}>
          <Text style={[type.body, { fontSize: scaledFont(16, scaleChoice), lineHeight: scaledFont(23, scaleChoice) }]}>
            {t(langChoice, 'textPreview')}
          </Text>
        </View>
      </Card>

      <Button label={t(langChoice, 'saveSettings')} icon="checkmark" onPress={onSave} style={{ marginTop: spacing.sm }} />

      <SectionTitle>{t(language, 'account')}</SectionTitle>
      <Card tone={syncTone} style={styles.syncCard}>
        <Ionicons name={syncIcon} size={scale(22)} color={syncColor} />
        <Text style={[type.body, { flex: 1 }]}>{syncText}</Text>
      </Card>
      {rejected.length ? (
        <Button variant="secondary" label={t(language, 'dismiss')} onPress={() => engine?.clearRejected()} />
      ) : null}
      <Button variant="secondary" icon="log-out-outline" label={t(language, 'signOut')} onPress={onSignOut} />
      <Button variant="quiet" label={t(language, 'deleteAccount')} onPress={onDelete} style={styles.danger} />

      <View style={styles.disclaimer}>
        <Ionicons name="information-circle-outline" size={scale(20)} color={colors.textMuted} />
        <Text style={[type.label, { flex: 1 }]}>{t(language, 'disclaimer')}</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: scale(48),
    height: scale(48),
    borderRadius: scale(24),
    backgroundColor: colors.blueSoft,
    alignItems: 'center',
    justifyContent: 'center'
  },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  value: { fontFamily: fonts.semibold, color: colors.text },
  preview: { backgroundColor: colors.surface, borderRadius: radius.sm, padding: spacing.md, marginTop: spacing.xs },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.md },
  syncCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  danger: { alignSelf: 'center' },
  disclaimer: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface }
});
