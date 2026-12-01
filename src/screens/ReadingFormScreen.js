import React, { useLayoutEffect, useState } from 'react';
import { Alert, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { useSession } from '../context/SessionContext';
import { buildReading, readingAlert } from '../features/health/readings';
import { t } from '../i18n/translations';
import { colors, fonts, radius, scale, spacing } from '../theme';
import { Button, Chip, FieldLabel, Input, Screen, useFontSize, useType } from '../components/ui';

const KINDS = [
  { key: 'bp', label: 'kindBp' },
  { key: 'glucose', label: 'kindGlucose' },
  { key: 'cholesterol', label: 'kindChol' }
];
const CONTEXTS = [
  { key: 'fasting', label: 'ctxFasting' },
  { key: 'after_meal', label: 'ctxAfterMeal' },
  { key: 'other', label: 'ctxOther' }
];
const str = (v) => (v === null || v === undefined ? '' : String(v));

export default function ReadingFormScreen({ navigation, route }) {
  const type = useType();
  const fs = useFontSize();
  const { language } = useApp();
  const { engine } = useSession();
  const existing = route.params?.readingId && engine ? engine.get('health_readings', route.params.readingId) : null;

  const [kind, setKind] = useState(existing?.kind || route.params?.kind || 'bp');
  const [fields, setFields] = useState({
    systolic: str(existing?.systolic),
    diastolic: str(existing?.diastolic),
    pulse: str(existing?.pulse),
    glucose: str(existing?.glucose_mgdl),
    glucoseContext: existing?.glucose_context || 'fasting',
    ldl: str(existing?.ldl),
    hdl: str(existing?.hdl),
    total: str(existing?.total_cholesterol)
  });
  const [measuredAt, setMeasuredAt] = useState(existing ? new Date(existing.measured_at) : new Date());
  const [timeChanged, setTimeChanged] = useState(!!existing);
  const [picker, setPicker] = useState(null); // null | 'date' | 'time' | 'datetime'
  const [note, setNote] = useState(existing?.note || '');
  const [error, setError] = useState('');

  useLayoutEffect(() => {
    navigation.setOptions({ title: t(language, existing ? 'editReading' : 'addReading') });
  }, [navigation, language, existing]);

  const set = (k) => (v) => {
    setFields((f) => ({ ...f, [k]: v.replace(/[^0-9.,]/g, '') }));
    setError('');
  };

  const bigInput = { fontSize: fs(30), fontFamily: fonts.bold, textAlign: 'center', minHeight: scale(72) };
  const locale = language === 'hi' ? 'hi-IN' : 'en-US';
  const whenLabel = timeChanged
    ? measuredAt.toLocaleString(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
    : `${measuredAt.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}`;

  const save = async () => {
    const built = buildReading(kind, fields);
    if (built.error) return setError(t(language, built.error));
    if (!engine) return undefined;
    const row = {
      ...(existing ? { id: existing.id } : {}),
      // Clear fields from other kinds when editing.
      systolic: null, diastolic: null, pulse: null, glucose_mgdl: null, glucose_context: null, ldl: null, hdl: null, total_cholesterol: null,
      ...built.row,
      measured_at: (timeChanged ? measuredAt : new Date()).toISOString(),
      note: note.trim() || null
    };
    await engine.save('health_readings', row);

    const alert = readingAlert(row);
    if (alert) {
      const buttons = [{ text: t(language, 'dismiss'), onPress: () => navigation.goBack() }];
      if (alert.level === 'urgent') buttons.unshift({ text: t(language, 'call911'), onPress: () => Linking.openURL('tel:911') });
      Alert.alert(t(language, 'readingSavedTitle'), t(language, alert.key), buttons);
    } else {
      navigation.goBack();
    }
    return undefined;
  };

  const confirmDelete = () =>
    Alert.alert(t(language, 'deleteReading'), t(language, 'deleteReadingBody'), [
      { text: t(language, 'cancel'), style: 'cancel' },
      {
        text: t(language, 'deleteConfirm'),
        style: 'destructive',
        onPress: async () => {
          await engine.remove('health_readings', existing.id);
          navigation.goBack();
        }
      }
    ]);

  const onPick = (event, date) => {
    if (Platform.OS === 'android') {
      if (event.type !== 'set' || !date) return setPicker(null);
      if (picker === 'date') {
        const next = new Date(measuredAt);
        next.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
        setMeasuredAt(next);
        setPicker('time');
      } else {
        const next = new Date(measuredAt);
        next.setHours(date.getHours(), date.getMinutes(), 0, 0);
        setMeasuredAt(next);
        setPicker(null);
      }
      setTimeChanged(true);
    } else if (date) {
      setMeasuredAt(date);
      setTimeChanged(true);
    }
    return undefined;
  };

  return (
    <Screen>
      {!existing ? (
        <View style={styles.segment} accessibilityRole="tablist">
          {KINDS.map((k) => (
            <Pressable
              key={k.key}
              onPress={() => { setKind(k.key); setError(''); }}
              accessibilityRole="tab"
              accessibilityState={{ selected: kind === k.key }}
              style={[styles.segBtn, kind === k.key && styles.segOn]}
            >
              <Text style={[styles.segText, { fontSize: fs(15) }, kind === k.key && { color: colors.blueText }]} numberOfLines={2}>
                {t(language, k.label)}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {kind === 'bp' ? (
        <>
          <View style={styles.pair}>
            <View style={{ flex: 1, gap: spacing.sm }}>
              <FieldLabel>{t(language, 'topNumber')}</FieldLabel>
              <Input value={fields.systolic} onChangeText={set('systolic')} keyboardType="number-pad" placeholder="120" style={bigInput} accessibilityLabel={t(language, 'topNumber')} />
            </View>
            <View style={{ flex: 1, gap: spacing.sm }}>
              <FieldLabel>{t(language, 'bottomNumber')}</FieldLabel>
              <Input value={fields.diastolic} onChangeText={set('diastolic')} keyboardType="number-pad" placeholder="80" style={bigInput} accessibilityLabel={t(language, 'bottomNumber')} />
            </View>
          </View>
          <FieldLabel>{t(language, 'pulseOptional')}</FieldLabel>
          <Input value={fields.pulse} onChangeText={set('pulse')} keyboardType="number-pad" placeholder="72" />
          <Text style={type.label}>{t(language, 'monitorHint')}</Text>
        </>
      ) : null}

      {kind === 'glucose' ? (
        <>
          <FieldLabel>{t(language, 'glucoseLabel')}</FieldLabel>
          <Input value={fields.glucose} onChangeText={set('glucose')} keyboardType="number-pad" placeholder="110" style={bigInput} accessibilityLabel={t(language, 'glucoseLabel')} />
          <FieldLabel>{t(language, 'whenChecked')}</FieldLabel>
          <View style={styles.chips}>
            {CONTEXTS.map((c) => (
              <Chip key={c.key} label={t(language, c.label)} selected={fields.glucoseContext === c.key} onPress={() => setFields((f) => ({ ...f, glucoseContext: c.key }))} />
            ))}
          </View>
        </>
      ) : null}

      {kind === 'cholesterol' ? (
        <>
          <FieldLabel>{t(language, 'ldlLabel')}</FieldLabel>
          <Input value={fields.ldl} onChangeText={set('ldl')} keyboardType="number-pad" placeholder="100" style={bigInput} accessibilityLabel={t(language, 'ldlLabel')} />
          <View style={styles.pair}>
            <View style={{ flex: 1, gap: spacing.sm }}>
              <FieldLabel>{t(language, 'hdlOptional')}</FieldLabel>
              <Input value={fields.hdl} onChangeText={set('hdl')} keyboardType="number-pad" placeholder="50" />
            </View>
            <View style={{ flex: 1, gap: spacing.sm }}>
              <FieldLabel>{t(language, 'totalOptional')}</FieldLabel>
              <Input value={fields.total} onChangeText={set('total')} keyboardType="number-pad" placeholder="180" />
            </View>
          </View>
          <Text style={type.label}>{t(language, 'labReportHint')}</Text>
        </>
      ) : null}

      <View style={styles.whenRow}>
        <Ionicons name="time-outline" size={scale(24)} color={colors.textMuted} />
        <View style={{ flex: 1 }}>
          <Text style={type.label}>{t(language, 'measuredAt')}</Text>
          <Text style={type.bodyStrong}>{whenLabel}</Text>
        </View>
        <Button small variant="secondary" label={t(language, 'changeTime')} onPress={() => setPicker(Platform.OS === 'ios' ? 'datetime' : 'date')} />
      </View>
      {picker ? (
        <View>
          <DateTimePicker
            mode={picker}
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            themeVariant="light"
            textColor={colors.text}
            value={measuredAt}
            maximumDate={new Date()}
            onChange={onPick}
          />
          {Platform.OS === 'ios' ? <Button small variant="secondary" icon="checkmark" label={t(language, 'dismiss')} onPress={() => setPicker(null)} /> : null}
        </View>
      ) : null}

      <FieldLabel>{t(language, 'noteOptional')}</FieldLabel>
      <Input value={note} onChangeText={setNote} placeholder={t(language, 'notePlaceholder')} maxLength={300} />

      {error ? (
        <View style={styles.error}>
          <Ionicons name="alert-circle" size={scale(22)} color={colors.warning} />
          <Text style={[type.body, { flex: 1, color: colors.warning }]} accessibilityRole="alert">{error}</Text>
        </View>
      ) : null}

      <Button variant="green" icon="checkmark" label={t(language, 'saveReading')} onPress={save} />
      {existing ? <Button variant="quiet" label={t(language, 'deleteReading')} onPress={confirmDelete} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.md, padding: scale(4), gap: scale(4) },
  segBtn: { flex: 1, minHeight: scale(52), borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: scale(4) },
  segOn: { backgroundColor: colors.background, shadowColor: '#14212B', shadowOpacity: 0.15, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  segText: { fontFamily: fonts.semibold, color: colors.textMuted, textAlign: 'center' },
  pair: { flexDirection: 'row', gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  whenRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  error: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.warningSoft }
});
