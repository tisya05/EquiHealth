import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { colors, fonts, makeType, radius, scale, scaledFont, spacing } from '../theme';

// Type styles scaled by the user's text-size setting. Use this instead of
// importing `type` from theme so Settings -> Text size applies everywhere.
export function useType() {
  const { textScale } = useApp();
  return useMemo(() => makeType(textScale || 1), [textScale]);
}

// For one-off font sizes in screen styles: fs(19) -> scaled font size.
export function useFontSize() {
  const { textScale } = useApp();
  return (size) => scaledFont(size, textScale || 1);
}

// Page wrapper: white background, consistent padding, optional large title.
// Use `safeTop` on screens without a navigation header (tabs, Language).
export function Screen({ title, subtitle, safeTop = false, children, contentStyle, scrollRef }) {
  const type = useType();
  return (
    <SafeAreaView edges={safeTop ? ['top'] : []} style={styles.screen}>
      <ScrollView ref={scrollRef} contentContainerStyle={[styles.content, contentStyle]} keyboardShouldPersistTaps="handled">
        {title ? (
          <Text style={type.title} accessibilityRole="header">
            {title}
          </Text>
        ) : null}
        {subtitle ? <Text style={[type.muted, styles.subtitle]}>{subtitle}</Text> : null}
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const cardTones = {
  default: { backgroundColor: colors.surface, borderColor: colors.border },
  blue: { backgroundColor: colors.blueSoft, borderColor: colors.blueSoft },
  green: { backgroundColor: colors.greenSoft, borderColor: colors.greenSoft },
  warning: { backgroundColor: colors.warningSoft, borderColor: colors.warningSoft },
  plain: { backgroundColor: colors.background, borderColor: colors.border }
};

export function Card({ tone = 'default', style, children, onPress, accessibilityLabel }) {
  const base = [styles.card, cardTones[tone], style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [...base, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

export function SectionTitle({ children, style }) {
  const type = useType();
  return (
    <Text style={[type.heading, styles.sectionTitle, style]} accessibilityRole="header">
      {children}
    </Text>
  );
}

// A tappable row card with an icon tile, title, optional subtitle and chevron.
// Used for navigation entries (e.g. "Ask a health question", "Logs").
export function NavCard({ icon, title, subtitle, tint = colors.blueText, bg = colors.blueSoft, tone = 'plain', onPress }) {
  const type = useType();
  return (
    <Card tone={tone} onPress={onPress} accessibilityLabel={title} style={styles.navCard}>
      <View style={[styles.iconTile, { backgroundColor: bg }]}>
        <Ionicons name={icon} size={scale(24)} color={tint} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={type.bodyStrong}>{title}</Text>
        {subtitle ? <Text style={type.muted}>{subtitle}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={scale(22)} color={colors.textMuted} />
    </Card>
  );
}

const buttonVariants = {
  primary: { bg: colors.blue, fg: colors.onAccent, border: colors.blue },
  green: { bg: colors.green, fg: colors.onAccent, border: colors.green },
  secondary: { bg: colors.background, fg: colors.blueText, border: colors.borderStrong },
  quiet: { bg: 'transparent', fg: colors.blueText, border: 'transparent' }
};

export function Button({ label, onPress, variant = 'primary', icon, small = false, style, disabled }) {
  const fs = useFontSize();
  const v = buttonVariants[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: v.bg, borderColor: v.border },
        (pressed || disabled) && styles.pressed,
        style
      ]}
    >
      {icon ? <Ionicons name={icon} size={scale(small ? 18 : 22)} color={v.fg} /> : null}
      <Text style={[styles.buttonText, { color: v.fg, fontSize: fs(small ? 16 : 18) }]}>{label}</Text>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, tone = 'blue' }) {
  const fs = useFontSize();
  const accent = tone === 'green' ? colors.green : colors.blue;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => [
        styles.chip,
        selected && { backgroundColor: accent, borderColor: accent },
        pressed && styles.pressed
      ]}
    >
      {selected ? <Ionicons name="checkmark" size={scale(18)} color={colors.onAccent} /> : null}
      <Text style={[styles.chipText, { fontSize: fs(16) }, selected && { color: colors.onAccent }]}>{label}</Text>
    </Pressable>
  );
}

export function Input({ style, ...props }) {
  const fs = useFontSize();
  return <TextInput placeholderTextColor={colors.placeholder} style={[styles.input, { fontSize: fs(17) }, style]} {...props} />;
}

export function FieldLabel({ children }) {
  const type = useType();
  return <Text style={[type.label, styles.fieldLabel]}>{children}</Text>;
}

// A tappable row with a check circle: used for medication and meal checklists.
export function CheckRow({ label, checked, onPress }) {
  const type = useType();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: !!checked }}
      style={({ pressed }) => [styles.checkRow, pressed && styles.pressed]}
    >
      <Ionicons
        name={checked ? 'checkmark-circle' : 'ellipse-outline'}
        size={scale(28)}
        color={checked ? colors.green : colors.borderStrong}
      />
      <Text style={[type.body, styles.checkLabel, checked && styles.checkLabelDone]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg + spacing.xs, paddingBottom: spacing.xl * 2, gap: spacing.lg },
  subtitle: { marginTop: -spacing.sm },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg + spacing.xs
  },
  sectionTitle: { marginTop: spacing.md, marginBottom: -spacing.xs },
  pressed: { opacity: 0.7 },
  navCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  iconTile: {
    width: scale(48),
    height: scale(48),
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center'
  },
  button: {
    minHeight: scale(56),
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm
  },
  buttonSmall: { minHeight: scale(44), paddingHorizontal: spacing.md, borderRadius: radius.sm },
  buttonText: { fontFamily: fonts.semibold, flexShrink: 1, textAlign: 'center' },
  chip: {
    minHeight: scale(48),
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background
  },
  chipText: { fontFamily: fonts.medium, color: colors.text },
  input: {
    minHeight: scale(56),
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontFamily: fonts.regular,
    color: colors.text
  },
  fieldLabel: { marginBottom: -spacing.xs },
  checkRow: {
    minHeight: scale(52),
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs
  },
  checkLabel: { flex: 1 },
  // No strike-through: it hurts legibility for low-vision users; the green check carries the state.
  checkLabelDone: { color: colors.textMuted }
});
