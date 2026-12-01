import React, { useLayoutEffect, useMemo } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { useTable } from '../context/SessionContext';
import { illnessData } from '../data/illnessData';
import { BP_CATEGORIES, DISEASE_CONTENT, bpCategory } from '../features/info/diseaseContent';
import { readingsOfKind } from '../features/health/readings';
import { t } from '../i18n/translations';
import { colors, fonts, radius, scale, spacing } from '../theme';
import { Button, Card, Chip, NavCard, Screen, SectionTitle, useType } from '../components/ui';

const TONE_COLOR = { blue: colors.blueText, green: colors.greenText, default: colors.blueText };
const CATEGORY_COLOR = { normal: colors.green, elevated: '#D97706', stage1: '#D97706', stage2: colors.warning };

function Section({ section, language }) {
  const type = useType();
  const text = section[language] || section.en;
  const tone = section.tone || 'blue';
  return (
    <Card tone={tone} style={{ gap: spacing.sm }}>
      <View style={styles.cardHeader}>
        <Ionicons name={section.icon} size={scale(24)} color={TONE_COLOR[tone]} />
        <Text style={[type.heading, { flex: 1 }]} accessibilityRole="header">{text.title}</Text>
      </View>
      {text.body.map((line) => (
        <View key={line} style={styles.lineRow}>
          <View style={[styles.bullet, { backgroundColor: TONE_COLOR[tone] }]} />
          <Text style={[type.body, { flex: 1 }]}>{line}</Text>
        </View>
      ))}
    </Card>
  );
}

function BpCategories({ language, latest }) {
  const type = useType();
  const current = latest ? bpCategory(latest.systolic, latest.diastolic) : null;
  return (
    <Card tone="plain" style={{ gap: spacing.sm }}>
      <Text style={type.heading} accessibilityRole="header">{t(language, 'bpCategoriesTitle')}</Text>
      {latest ? (
        <Text style={[type.bodyStrong, { color: colors.blueText }]}>
          {t(language, 'yourLatestReading', { value: `${latest.systolic}/${latest.diastolic}` })}
        </Text>
      ) : null}
      {BP_CATEGORIES.map((c) => {
        const text = c[language] || c.en;
        const here = c.key === current;
        return (
          <View
            key={c.key}
            style={[styles.category, here && styles.categoryHere]}
            accessible
            accessibilityLabel={`${text.name}: ${text.range}${here ? `. ${t(language, 'yourLatestReading', { value: `${latest.systolic}/${latest.diastolic}` })}` : ''}`}
          >
            <View style={[styles.catDot, { backgroundColor: CATEGORY_COLOR[c.key] }]} />
            <View style={{ flex: 1 }}>
              <Text style={type.bodyStrong}>{text.name}</Text>
              <Text style={type.muted}>{text.range}</Text>
            </View>
            {here ? <Ionicons name="location" size={scale(24)} color={colors.blueText} /> : null}
          </View>
        );
      })}
    </Card>
  );
}

export default function DiseaseInfoScreen({ navigation }) {
  const type = useType();
  const { language, primaryIllness, selectedIllnesses, setPrimaryIllness, saveLanguage } = useApp();
  const readings = useTable('health_readings');
  const latestBp = useMemo(() => {
    const list = readingsOfKind(readings, 'bp');
    return list[list.length - 1] || null;
  }, [readings]);

  useLayoutEffect(() => {
    navigation.setOptions({ title: t(language, 'diseaseInfo') });
  }, [navigation, language]);

  const content = DISEASE_CONTENT[primaryIllness] || DISEASE_CONTENT.hypertension;
  const sections = content.sections;

  return (
    <Screen title={illnessData[primaryIllness]?.labels?.[language] || t(language, 'diseaseInfo')} subtitle={t(language, 'diseaseInfoSubtitle')}>
      {selectedIllnesses.length > 1 ? (
        <View style={styles.chipsRow}>
          {selectedIllnesses.map((key) => (
            <Chip key={key} label={illnessData[key]?.labels?.[language] || key} selected={primaryIllness === key} onPress={() => setPrimaryIllness(key)} />
          ))}
        </View>
      ) : null}

      {sections.map((s) => (
        <React.Fragment key={s.key}>
          <Section section={s} language={language} />
          {/* Categories right after "The two numbers" */}
          {primaryIllness === 'hypertension' && s.key === 'numbers' ? <BpCategories language={language} latest={latestBp} /> : null}
        </React.Fragment>
      ))}

      {content.sources.length ? (
        <>
          <SectionTitle>{t(language, 'sourcesTitle')}</SectionTitle>
          <Card tone="plain" style={{ paddingVertical: spacing.xs }}>
            {content.sources.map((src, i) => (
              <Pressable
                key={src.url}
                onPress={() => Linking.openURL(src.url)}
                accessibilityRole="link"
                accessibilityLabel={src.label}
                style={({ pressed }) => [styles.source, i > 0 && styles.divider, pressed && { opacity: 0.7 }]}
              >
                <Text style={[type.body, { flex: 1, color: colors.blueText, fontFamily: fonts.semibold }]}>{src.label}</Text>
                <Ionicons name="open-outline" size={scale(20)} color={colors.blueText} />
              </Pressable>
            ))}
          </Card>
        </>
      ) : null}

      <NavCard
        icon="chatbubble-ellipses-outline"
        title={t(language, 'haveQuestion')}
        subtitle={t(language, 'askOrDoctor')}
        onPress={() => navigation.navigate('Ask')}
      />

      {language !== 'hi' ? (
        <Button variant="secondary" icon="language-outline" label={t(language, 'readInHindi')} onPress={() => saveLanguage('hi')} />
      ) : null}

      <View style={styles.disclaimer}>
        <Ionicons name="information-circle-outline" size={scale(20)} color={colors.textMuted} />
        <Text style={[type.label, { flex: 1 }]}>{t(language, 'disclaimer')}</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  lineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  bullet: { width: 7, height: 7, borderRadius: 4, marginTop: scale(10) },
  category: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm, borderRadius: radius.sm, borderWidth: 1.5, borderColor: 'transparent' },
  categoryHere: { borderColor: colors.blue, backgroundColor: colors.blueSoft },
  catDot: { width: scale(14), height: scale(14), borderRadius: scale(7) },
  source: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: scale(52) },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  disclaimer: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface }
});
