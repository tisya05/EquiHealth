import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { useTable } from '../context/SessionContext';
import HealthTrends from '../features/health/HealthTrends';
import { t } from '../i18n/translations';
import { spacing } from '../theme';
import { Button, Screen, useType } from '../components/ui';

export default function HealthScreen({ navigation }) {
  const type = useType();
  const { language } = useApp();
  const readings = useTable('health_readings');

  return (
    <Screen safeTop>
      <View style={styles.header}>
        <Text style={[type.title, { flex: 1 }]} accessibilityRole="header">{t(language, 'healthTitle')}</Text>
        <Button small icon="add" label={t(language, 'addShort')} onPress={() => navigation.navigate('ReadingForm')} />
      </View>
      <HealthTrends
        readings={readings}
        language={language}
        onEdit={(r) => navigation.navigate('ReadingForm', { readingId: r.id })}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md }
});
