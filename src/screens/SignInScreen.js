import React, { useLayoutEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { useSession } from '../context/SessionContext';
import { t } from '../i18n/translations';
import { colors, radius, scale, spacing } from '../theme';
import { Button, Card, FieldLabel, Input, Screen, useType } from '../components/ui';

// Maps Supabase auth errors to plain-language messages.
function authMessage(language, error) {
  if (!error) return '';
  const code = error.code || '';
  const msg = String(error.message || '').toLowerCase();
  if (error.name === 'AuthRetryableFetchError' || msg.includes('network') || msg.includes('fetch')) return t(language, 'authErrorNetwork');
  if (code === 'invalid_credentials' || msg.includes('invalid login')) return t(language, 'authErrorInvalid');
  if (code === 'email_not_confirmed' || msg.includes('not confirmed')) return t(language, 'authErrorUnconfirmed');
  if (code === 'weak_password' || msg.includes('password should')) return t(language, 'authErrorWeakPassword');
  if (code === 'user_already_exists' || msg.includes('already registered')) return t(language, 'authErrorExists');
  if (code === 'email_address_invalid' || msg.includes('invalid email') || msg.includes('validate email')) return t(language, 'authErrorEmail');
  return t(language, 'authErrorGeneric');
}

export default function SignInScreen({ navigation }) {
  const type = useType();
  const { language } = useApp();
  const { signInWithEmail, signUpWithEmail, signInWithGoogle, googleEnabled, resendConfirmation } = useSession();
  const [mode, setMode] = useState('signIn'); // 'signIn' | 'signUp' | 'checkEmail'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useLayoutEffect(() => {
    navigation.setOptions({ title: mode === 'signUp' ? t(language, 'signUpTitle') : t(language, 'signIn') });
  }, [navigation, language, mode]);

  const submit = async () => {
    setError('');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError(t(language, 'authErrorEmail'));
    if (password.length < 8) return setError(t(language, 'authErrorWeakPassword'));
    if (mode === 'signUp' && !name.trim()) return setError(t(language, 'nameRequired'));
    setBusy(true);
    if (mode === 'signUp') {
      const res = await signUpWithEmail(email, password, name);
      setBusy(false);
      if (res.error) return setError(authMessage(language, res.error));
      if (res.needsConfirmation) setMode('checkEmail');
      // Otherwise the session listener moves us on automatically.
    } else {
      const res = await signInWithEmail(email, password);
      setBusy(false);
      if (res.error) setError(authMessage(language, res.error));
    }
    return undefined;
  };

  if (mode === 'checkEmail') {
    return (
      <Screen title={t(language, 'checkEmailTitle')}>
        <Card tone="blue" style={styles.row}>
          <Ionicons name="mail-outline" size={scale(28)} color={colors.blueText} />
          <Text style={[type.body, { flex: 1 }]}>{t(language, 'checkEmailBody', { email: email.trim() })}</Text>
        </Card>
        <Button label={t(language, 'signIn')} icon="log-in-outline" onPress={() => setMode('signIn')} />
        <Button
          variant="secondary"
          label={t(language, 'resendEmail')}
          onPress={async () => {
            const res = await resendConfirmation(email);
            Alert.alert(res.error ? authMessage(language, res.error) : t(language, 'emailResent'));
          }}
        />
      </Screen>
    );
  }

  const signingUp = mode === 'signUp';
  return (
    <Screen
      title={signingUp ? t(language, 'signUpTitle') : t(language, 'signInTitle')}
      subtitle={t(language, 'signInSubtitle')}
    >
      {googleEnabled ? (
        <>
          <Button
            variant="secondary"
            icon="logo-google"
            label={t(language, 'continueWithGoogle')}
            onPress={async () => {
              setError('');
              setBusy(true);
              const res = await signInWithGoogle();
              setBusy(false);
              if (res.error) setError(authMessage(language, res.error));
            }}
          />
          <View style={styles.orRow}>
            <View style={styles.orLine} />
            <Text style={type.label}>{t(language, 'orUseEmail')}</Text>
            <View style={styles.orLine} />
          </View>
        </>
      ) : null}

      {signingUp ? (
        <>
          <FieldLabel>{t(language, 'yourName')}</FieldLabel>
          <Input value={name} onChangeText={setName} placeholder={t(language, 'yourName')} autoComplete="name" textContentType="name" />
        </>
      ) : null}

      <FieldLabel>{t(language, 'email')}</FieldLabel>
      <Input
        value={email}
        onChangeText={setEmail}
        placeholder={t(language, 'emailPlaceholder')}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
      />

      <FieldLabel>{t(language, 'password')}</FieldLabel>
      <Input
        value={password}
        onChangeText={setPassword}
        placeholder={t(language, 'passwordHint')}
        secureTextEntry
        autoComplete={signingUp ? 'new-password' : 'current-password'}
        textContentType={signingUp ? 'newPassword' : 'password'}
        onSubmitEditing={submit}
        returnKeyType="go"
      />

      {error ? (
        <View style={styles.error} accessibilityLiveRegion="assertive">
          <Ionicons name="alert-circle" size={scale(22)} color={colors.warning} />
          <Text style={[type.body, { flex: 1, color: colors.warning }]} accessibilityRole="alert">{error}</Text>
        </View>
      ) : null}

      {busy ? (
        <ActivityIndicator color={colors.blue} style={{ minHeight: scale(56) }} />
      ) : (
        <Button
          label={signingUp ? t(language, 'createAccount') : t(language, 'signIn')}
          icon={signingUp ? 'person-add-outline' : 'log-in-outline'}
          onPress={submit}
        />
      )}

      <Button
        variant="quiet"
        label={signingUp ? t(language, 'haveAccount') : t(language, 'noAccount')}
        onPress={() => {
          setError('');
          setMode(signingUp ? 'signIn' : 'signUp');
        }}
      />

      <View style={styles.disclaimer}>
        <Ionicons name="information-circle-outline" size={scale(20)} color={colors.textMuted} />
        <Text style={[type.label, { flex: 1 }]}>{t(language, 'disclaimer')}</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  orLine: { flex: 1, height: 1, backgroundColor: colors.border },
  error: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.warningSoft
  },
  disclaimer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    marginTop: spacing.md
  }
});
