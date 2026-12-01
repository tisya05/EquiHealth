import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { illnessData } from '../data/illnessData';
import { limitsFor, planFor, tipsFor } from '../features/meals/mealData';
import { t } from '../i18n/translations';
import { colors, fonts, radius, scale, spacing } from '../theme';
import { Card, NavCard, Screen, SectionTitle, useFontSize, useType } from '../components/ui';

const MEAL_ICON = { breakfast: 'sunny-outline', lunch: 'restaurant-outline', snack: 'cafe-outline', dinner: 'moon-outline' };

// Curated meal ideas for all of the person's conditions (Phase 4).
export default function MealsScreen({ navigation }) {
  const type = useType();
  const fs = useFontSize();
  const { language, selectedIllnesses, mealChecklist, toggleMealTaken, mealPicks, pickMeal, vegOnly, setVegOnly } = useApp();

  const plan = planFor({ conditions: selectedIllnesses, vegOnly, picks: mealPicks });
  const limits = limitsFor(selectedIllnesses);
  const tips = tipsFor(selectedIllnesses);
  const condNames = selectedIllnesses.map((c) => illnessData[c]?.labels?.[language] || c);
  const tags = [
    selectedIllnesses.includes('hypertension') && 'tagLowSalt',
    selectedIllnesses.includes('diabetes') && 'tagLowSugar',
    'tagHighFiber',
    vegOnly && 'tagVegetarian'
  ].filter(Boolean);

  return (
    <Screen safeTop title={t(language, 'mealsTitle')} subtitle={t(language, 'mealsSubtitleFor', { conds: condNames.join(` ${t(language, 'andWord')} `) })}>
      <View style={styles.tags}>
        {tags.map((k) => (
          <View key={k} style={styles.tag}>
            <Text style={[styles.tagText, { fontSize: fs(15) }]}>{t(language, k)}</Text>
          </View>
        ))}
      </View>

      <Card tone="plain" style={styles.vegRow}>
        <Ionicons name="leaf-outline" size={scale(22)} color={colors.greenText} />
        <Text style={[type.bodyStrong, { flex: 1 }]}>{t(language, 'vegOnly')}</Text>
        <Switch value={vegOnly} onValueChange={setVegOnly} trackColor={{ true: colors.green, false: colors.borderStrong }} accessibilityLabel={t(language, 'vegOnly')} />
      </Card>

      {plan.map(({ meal, main, others }) => {
        if (!main) return null;
        const done = !!mealChecklist[meal];
        const text = main[language] || main.en;
        return (
          <Card key={meal} tone="plain" style={{ gap: spacing.md }}>
            <View style={styles.mealHead}>
              <View style={styles.mealIcon}>
                <Ionicons name={MEAL_ICON[meal]} size={scale(22)} color={colors.blueText} />
              </View>
              <Text style={[type.heading, { flex: 1 }]} accessibilityRole="header">{t(language, meal)}</Text>
              <Pressable
                onPress={() => toggleMealTaken(meal)}
                hitSlop={10}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: done }}
                accessibilityLabel={`${t(language, 'ateThis')}: ${t(language, meal)}`}
                style={styles.ate}
              >
                <Ionicons name={done ? 'checkmark-circle' : 'ellipse-outline'} size={scale(32)} color={done ? colors.green : colors.borderStrong} />
              </Pressable>
            </View>
            <View style={{ gap: 2 }}>
              <Text style={type.label}>{t(language, 'todaysIdea')}</Text>
              <Text style={type.bodyStrong}>{text.name}</Text>
              <Text style={type.muted}>{text.why}</Text>
            </View>
            {others.length ? (
              <View style={{ gap: spacing.xs }}>
                <Text style={type.label}>{t(language, 'otherIdeas')}</Text>
                {others.map((o) => (
                  <Pressable
                    key={o.id}
                    onPress={() => pickMeal(meal, o.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`${t(language, 'chooseIdea')}: ${(o[language] || o.en).name}`}
                    style={({ pressed }) => [styles.other, pressed && { backgroundColor: colors.surface }]}
                  >
                    <Text style={[type.body, { flex: 1 }]}>{(o[language] || o.en).name}</Text>
                    <Text style={[styles.choose, { fontSize: fs(15) }]}>{t(language, 'chooseIdea')}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </Card>
        );
      })}

      <SectionTitle>{t(language, 'limitTitle')}</SectionTitle>
      {limits.map(({ condition, items }) => (
        <Card key={condition} tone="warning" style={{ gap: spacing.sm }}>
          <Text style={type.bodyStrong}>{t(language, 'limitFor', { cond: illnessData[condition]?.labels?.[language] || condition })}</Text>
          {items.map((it) => (
            <View key={it.en} style={styles.bullet}>
              <Ionicons name="remove-circle-outline" size={scale(20)} color={colors.warning} style={{ marginTop: 2 }} />
              <Text style={[type.body, { flex: 1 }]}>{it[language] || it.en}</Text>
            </View>
          ))}
        </Card>
      ))}

      <SectionTitle>{t(language, 'tipsTitle')}</SectionTitle>
      <Card tone="green" style={{ gap: spacing.sm }}>
        {tips.map((it) => (
          <View key={it.en} style={styles.bullet}>
            <Ionicons name="checkmark-circle-outline" size={scale(20)} color={colors.greenText} style={{ marginTop: 2 }} />
            <Text style={[type.body, { flex: 1 }]}>{it[language] || it.en}</Text>
          </View>
        ))}
      </Card>

      <View style={styles.disclaimer}>
        <Ionicons name="information-circle-outline" size={scale(20)} color={colors.textMuted} />
        <Text style={[type.label, { flex: 1 }]}>{t(language, 'mealsDisclaimer')}</Text>
      </View>

      <NavCard
        icon="chatbubble-ellipses-outline"
        title={t(language, 'askAboutFood')}
        subtitle={t(language, 'askAboutFoodSub')}
        onPress={() => navigation.navigate('Ask')}
      />
      <NavCard
        icon="alarm-outline"
        tint={colors.greenText}
        bg={colors.greenSoft}
        title={t(language, 'mealReminderSettings')}
        onPress={() => navigation.navigate('MealReminders')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tag: { backgroundColor: colors.greenSoft, borderRadius: radius.pill, paddingVertical: spacing.xs + 2, paddingHorizontal: spacing.md },
  tagText: { fontFamily: fonts.medium, color: colors.greenText },
  vegRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  mealHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  mealIcon: { width: scale(40), height: scale(40), borderRadius: radius.sm, backgroundColor: colors.blueSoft, alignItems: 'center', justifyContent: 'center' },
  ate: { minWidth: scale(48), minHeight: scale(48), alignItems: 'center', justifyContent: 'center' },
  other: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: scale(52),
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border
  },
  choose: { fontFamily: fonts.semibold, color: colors.blueText },
  bullet: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  disclaimer: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface }
});
