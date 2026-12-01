import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '../../i18n/translations';
import { colors, radius, spacing } from '../../theme';
import { Button, useType } from '../../components/ui';

export const SKIP_REASONS = ['felt_unwell', 'ran_out', 'doctor_advice', 'other'];

// Bottom sheet asking why a dose is skipped (custom, because Android alerts
// allow only three buttons).
export default function SkipReasonSheet({ visible, language, title, onPick, onCancel }) {
  const type = useType();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel} accessibilityLabel={t(language, 'cancel')} />
      <SafeAreaView edges={['bottom']} style={styles.sheet}>
        <View style={styles.handle} />
        <Text style={type.heading} accessibilityRole="header">{t(language, 'skipTitle')}</Text>
        {title ? <Text style={type.bodyStrong}>{title}</Text> : null}
        <Text style={type.muted}>{t(language, 'skipSub')}</Text>
        {SKIP_REASONS.map((r) => (
          <Button key={r} variant="secondary" label={t(language, `reason_${r}`)} onPress={() => onPick(r)} />
        ))}
        <Button variant="quiet" label={t(language, 'cancel')} onPress={onCancel} />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(20,33,43,0.4)' },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm
  },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, marginBottom: spacing.sm }
});
