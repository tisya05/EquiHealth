import React, { useEffect, useLayoutEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { acceptInvite, previewInvite } from '../features/family/api';
import { t } from '../i18n/translations';
import { colors, fonts, scale, spacing } from '../theme';
import { Button, Card, FieldLabel, Input, Screen, useFontSize, useType } from '../components/ui';

export default function JoinFamilyScreen({ navigation, route }) {
  const type = useType();
  const fs = useFontSize();
  const { language } = useApp();
  const [code, setCode] = useState(route.params?.code || '');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useLayoutEffect(() => {
    navigation.setOptions({ title: t(language, 'joinTitle') });
  }, [navigation, language]);

  const check = async (value = code) => {
    setError('');
    setPreview(null);
    if (value.replace(/[^a-z0-9]/gi, '').length !== 6) return setError(t(language, 'codeInvalid'));
    setBusy(true);
    try {
      const p = await previewInvite(value);
      if (p) setPreview(p);
      else setError(t(language, 'codeInvalid'));
    } catch {
      setError(t(language, 'loadError'));
    }
    setBusy(false);
    return undefined;
  };

  // Opened from an invite link: check straight away.
  useEffect(() => {
    if (route.params?.code) check(route.params.code);
  }, [route.params?.code]); // eslint-disable-line react-hooks/exhaustive-deps

  const connect = async () => {
    setBusy(true);
    try {
      await acceptInvite(code);
      navigation.goBack();
    } catch {
      setError(t(language, 'codeInvalid'));
    }
    setBusy(false);
  };

  return (
    <Screen>
      <Text style={type.body}>{t(language, 'joinBody')}</Text>
      <FieldLabel>{t(language, 'inviteCode')}</FieldLabel>
      <Input
        value={code}
        onChangeText={(v) => {
          setCode(v.toUpperCase());
          setPreview(null);
          setError('');
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder="ABC-DEF"
        maxLength={9}
        style={{ fontSize: fs(30), fontFamily: fonts.bold, textAlign: 'center', letterSpacing: 4, minHeight: scale(72) }}
        onSubmitEditing={() => check()}
        returnKeyType="go"
      />

      {error ? (
        <Card tone="warning" style={styles.row}>
          <Ionicons name="alert-circle" size={scale(22)} color={colors.warning} />
          <Text style={[type.body, { flex: 1 }]} accessibilityRole="alert">{error}</Text>
        </Card>
      ) : null}

      {preview ? (
        <Card tone="plain" style={{ gap: spacing.md }}>
          <View style={styles.row}>
            <View style={styles.avatar}>
              <Text style={{ fontFamily: fonts.bold, fontSize: fs(20), color: colors.blueText }}>
                {(preview.patient_name || '?').charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={type.bodyStrong}>{preview.patient_name || t(language, 'familyMember')}</Text>
              <Text style={type.muted}>{t(language, 'wantsToShare')}</Text>
            </View>
          </View>
          {['joinSees1', 'joinSees2', 'joinSees3'].map((k) => (
            <View key={k} style={styles.row}>
              <Ionicons name="checkmark" size={scale(22)} color={colors.green} />
              <Text style={[type.body, { flex: 1 }]}>{t(language, k)}</Text>
            </View>
          ))}
          <Text style={type.label}>{t(language, 'joinViewOnly')}</Text>
        </Card>
      ) : null}

      {busy ? (
        <ActivityIndicator color={colors.blue} style={{ minHeight: scale(56) }} />
      ) : preview ? (
        <Button icon="link-outline" label={t(language, 'connect')} onPress={connect} />
      ) : (
        <Button icon="search" label={t(language, 'checkCode')} onPress={() => check()} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { width: scale(48), height: scale(48), borderRadius: scale(24), backgroundColor: colors.blueSoft, alignItems: 'center', justifyContent: 'center' }
});
