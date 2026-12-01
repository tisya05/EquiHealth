import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { t } from '../../i18n/translations';
import { colors, fonts, radius, scale, spacing } from '../../theme';
import { Card, Chip, useFontSize, useType } from '../../components/ui';
import TrendChart, { SERIES_COLORS } from './TrendChart';
import { UNIT, formatValue, isAboveTarget, isBelowTarget, readingsInRange, readingsOfKind, summarize } from './readings';

const KIND_LABEL = { bp: 'kindBp', glucose: 'kindGlucose', cholesterol: 'kindChol' };
const TARGET_TEXT = { bp: 'targetBp', glucose: 'targetGlucose', cholesterol: 'targetChol' };

function Legend({ kind, language }) {
  const type = useType();
  const item = (color, label, dashed) => (
    <View style={styles.legendItem} key={label}>
      <View style={[styles.legendLine, { backgroundColor: dashed ? 'transparent' : color, borderColor: color, borderStyle: dashed ? 'dashed' : 'solid', borderWidth: dashed ? 1.5 : 0 }]} />
      <Text style={type.label}>{label}</Text>
    </View>
  );
  return (
    <View style={styles.legend}>
      {kind === 'bp'
        ? [item(SERIES_COLORS.primary, t(language, 'legendTop')), item(SERIES_COLORS.secondary, t(language, 'legendBottom'), true)]
        : [item(SERIES_COLORS.primary, t(language, 'legendReading'))]}
      <View style={styles.legendItem}>
        <View style={[styles.legendBox]} />
        <Text style={type.label}>{t(language, 'legendTarget')}</Text>
      </View>
    </View>
  );
}

// Trends for one person's readings. Used by the patient's Health tab and
// (read-only, no onEdit) by the caregiver view.
export default function HealthTrends({ readings, language, onEdit }) {
  const type = useType();
  const fs = useFontSize();
  const [kind, setKind] = useState('bp');
  const [range, setRange] = useState('week');
  const now = new Date();

  const list = useMemo(() => readingsInRange(readings, kind, range, now), [readings, kind, range]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = useMemo(() => readingsOfKind(readings, kind), [readings, kind]);
  const sum = summarize(kind, list);
  const period = t(language, range === 'week' ? 'weekAverage' : 'monthAverage');
  const avgText = kind === 'bp' ? (sum.count ? `${sum.avg.systolic}/${sum.avg.diastolic}` : '—') : sum.count ? String(kind === 'glucose' ? sum.avg.glucose : sum.avg.ldl) : '—';
  const summary = sum.count
    ? kind === 'bp'
      ? t(language, 'chartSummaryBp', { period, sys: sum.avg.systolic, dia: sum.avg.diastolic, above: sum.above, total: sum.count })
      : t(language, 'chartSummaryOne', { period, value: avgText, unit: UNIT[kind], above: sum.above, total: sum.count })
    : t(language, 'noReadingsRange');
  const recent = all.slice(-6).reverse();
  const locale = language === 'hi' ? 'hi-IN' : 'en-US';

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={styles.chips}>
        {['bp', 'glucose', 'cholesterol'].map((k) => (
          <Chip key={k} label={t(language, KIND_LABEL[k])} selected={kind === k} onPress={() => setKind(k)} />
        ))}
      </View>

      <View style={styles.segment} accessibilityRole="tablist">
        {['week', 'month'].map((r) => (
          <Pressable
            key={r}
            onPress={() => setRange(r)}
            accessibilityRole="tab"
            accessibilityState={{ selected: range === r }}
            style={[styles.segBtn, range === r && styles.segOn]}
          >
            <Text style={[styles.segText, { fontSize: fs(16) }, range === r && { color: colors.blueText }]}>
              {t(language, r === 'week' ? 'rangeWeek' : 'rangeMonth')}
            </Text>
          </Pressable>
        ))}
      </View>

      <Card tone="plain" style={{ gap: spacing.sm, paddingHorizontal: spacing.md }}>
        <Legend kind={kind} language={language} />
        {list.length ? (
          <TrendChart kind={kind} list={list} range={range} now={now} language={language} summary={summary} />
        ) : (
          <View style={styles.empty}>
            <Ionicons name="analytics-outline" size={scale(32)} color={colors.borderStrong} />
            <Text style={[type.muted, { textAlign: 'center' }]}>
              {all.length ? t(language, 'noReadingsRange') : t(language, 'noReadingsAtAll')}
            </Text>
          </View>
        )}
      </Card>

      <Card tone="default" style={{ gap: spacing.xs }}>
        <Text style={type.label}>{period}</Text>
        <Text style={[styles.avg, { fontSize: fs(28), lineHeight: fs(36) }]}>
          {avgText} <Text style={[type.muted]}>{UNIT[kind]}</Text>
        </Text>
        {sum.count ? (
          <Text style={[type.body, { color: sum.above ? colors.warning : colors.greenText }]}>
            {sum.above ? t(language, 'aboveCount', { n: sum.above, total: sum.count }) : t(language, 'allInTarget')}
            {sum.below ? ` · ${t(language, 'belowCount', { n: sum.below })}` : ''}
          </Text>
        ) : null}
        <Text style={type.label}>{t(language, TARGET_TEXT[kind])}</Text>
      </Card>

      {recent.length ? (
        <View>
          <Text style={[type.heading, { marginBottom: spacing.xs }]} accessibilityRole="header">{t(language, 'recentReadings')}</Text>
          <Card tone="plain" style={{ paddingVertical: spacing.xs }}>
            {recent.map((r, i) => {
              const high = isAboveTarget(r);
              const low = isBelowTarget(r);
              const when = new Date(r.measured_at).toLocaleString(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
              const row = (
                <View style={[styles.recentRow, i > 0 && styles.divider]}>
                  <Text style={[type.bodyStrong, { color: high || low ? colors.warning : colors.text }]}>
                    {formatValue(r)}
                    {high ? ` · ${t(language, 'tagHigh')}` : low ? ` · ${t(language, 'tagLow')}` : ''}
                  </Text>
                  <Text style={[type.muted, { flexShrink: 1, textAlign: 'right' }]}>{when}</Text>
                </View>
              );
              return onEdit ? (
                <Pressable key={r.id} onPress={() => onEdit(r)} accessibilityRole="button" accessibilityLabel={`${t(language, 'editReading')}: ${formatValue(r)}, ${when}`}>
                  {row}
                </Pressable>
              ) : (
                <View key={r.id}>{row}</View>
              );
            })}
          </Card>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  segment: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.md, padding: scale(4), gap: scale(4) },
  segBtn: { flex: 1, minHeight: scale(48), borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: colors.background, shadowColor: '#14212B', shadowOpacity: 0.15, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  segText: { fontFamily: fonts.semibold, color: colors.textMuted },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, paddingHorizontal: spacing.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  legendLine: { width: scale(18), height: scale(4), borderRadius: 2 },
  legendBox: { width: scale(16), height: scale(12), borderRadius: 3, backgroundColor: colors.greenSoft, borderWidth: 1, borderColor: colors.green },
  empty: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, minHeight: scale(160) },
  avg: { fontFamily: fonts.bold, color: colors.text },
  recentRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border }
});
