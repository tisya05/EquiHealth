import React, { useLayoutEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { t } from '../i18n/translations';
import { colors, radius, scale, spacing } from '../theme';
import { Button, Card, FieldLabel, Input, Screen, useType } from '../components/ui';

// One-time setup after creating an account. Saving it marks the profile as set
// up (see profileComplete in AppContext), and the app moves on to the main tabs.
export default function ProfileSetupScreen({ navigation }) {
  const type = useType();
  const { language, completeProfileSetup, profile } = useApp();
  const [name, setName] = useState(profile?.display_name || '');
  const [largeText, setLargeText] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({ title: t(language, 'profileSetupTitle') });
  }, [navigation, language]);

  const onFinish = async () => {
    if (!name.trim()) return setError(t(language, 'nameRequired'));
    setSaving(true);
    await completeProfileSetup({ name, largeText });
    return undefined;
  };

  return (
    <Screen title={t(language, 'profileSetupTitle')} subtitle={t(language, 'profileSetupSubtitle')}>
      <FieldLabel>{t(language, 'yourName')}</FieldLabel>
      <Input value={name} onChangeText={(v) => { setName(v); setError(''); }} placeholder={t(language, 'yourName')} autoComplete="name" textContentType="name" />
      {error ? <Text style={[type.body, { color: colors.warning }]} accessibilityRole="alert">{error}</Text> : null}

      <Card tone="plain" style={styles.row}>
        <Text style={[type.bodyStrong, { flex: 1 }]}>{t(language, 'largeText')}</Text>
        <Switch
          value={largeText}
          onValueChange={setLargeText}
          trackColor={{ true: colors.green, false: colors.borderStrong }}
          accessibilityLabel={t(language, 'largeText')}
        />
      </Card>

      <View style={styles.disclaimer}>
        <Ionicons name="information-circle-outline" size={scale(20)} color={colors.textMuted} />
        <Text style={[type.label, { flex: 1 }]}>{t(language, 'disclaimer')}</Text>
      </View>

      {saving ? (
        <ActivityIndicator color={colors.blue} style={{ minHeight: scale(56) }} />
      ) : (
        <Button label={t(language, 'finishSetup')} icon="checkmark" variant="green" onPress={onFinish} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: scale(64) },
  disclaimer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface
  }
});
