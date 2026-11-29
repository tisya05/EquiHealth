import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useHeaderHeight } from '@react-navigation/elements';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { t } from '../i18n/translations';
import { askQuestion } from '../services/askService';
import { colors, fonts, radius, scale, spacing } from '../theme';
import { Button, Card, Input, useFontSize, useType } from '../components/ui';

const errorKey = {
  not_configured: 'askNotConfigured',
  timeout: 'askError',
  network: 'askError',
  server: 'askError'
};

function Bubble({ msg, language }) {
  const type = useType();
  const mine = msg.role === 'user';

  if (msg.emergency) {
    return (
      <Card tone="warning" style={styles.emergency}>
        <View style={styles.emergencyHeader}>
          <Ionicons name="warning" size={scale(26)} color={colors.warning} />
          <Text style={[type.bodyStrong, { flex: 1 }]} accessibilityRole="alert">{msg.text}</Text>
        </View>
        <Button
          label={t(language, 'askEmergencyCall')}
          icon="call"
          variant="primary"
          onPress={() => Linking.openURL('tel:911')}
          style={styles.callBtn}
        />
      </Card>
    );
  }

  return (
    <View style={[styles.bubbleRow, mine && styles.bubbleRowMine]}>
      <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs, msg.error && styles.bubbleError]}>
        <Text style={[type.label, mine && { color: colors.blueText }]}>
          {mine ? t(language, 'askYou') : t(language, 'askAssistant')}
        </Text>
        <Text style={type.body} selectable>{msg.text}</Text>
      </View>
    </View>
  );
}

export default function AskScreen({ navigation }) {
  const type = useType();
  const fs = useFontSize();
  const { language, selectedIllnesses } = useApp();
  const headerHeight = useHeaderHeight();
  const scrollRef = useRef(null);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: t(language, 'askTitle'),
      headerRight: messages.length
        ? () => (
            <Pressable onPress={() => setMessages([])} hitSlop={12} accessibilityRole="button" accessibilityLabel={t(language, 'askClear')}>
              <Ionicons name="refresh" size={scale(24)} color={colors.blueText} />
            </Pressable>
          )
        : undefined
    });
  }, [navigation, language, messages.length]);

  const send = async (text) => {
    const q = (text ?? question).trim();
    if (!q || loading) return;
    setQuestion('');
    setMessages((m) => [...m, { id: `u${Date.now()}`, role: 'user', text: q }]);
    setLoading(true);

    let reply;
    try {
      const res = await askQuestion(q, selectedIllnesses);
      reply = {
        text: res.fallback ? t(language, 'askFallback') : res.answer,
        emergency: res.emergency
      };
    } catch (e) {
      reply = { text: t(language, errorKey[e?.code] || 'askError'), error: true };
    }

    setMessages((m) => [...m, { id: `a${Date.now()}`, role: 'assistant', ...reply }]);
    setLoading(false);
    AccessibilityInfo.announceForAccessibility(reply.text);
  };

  const suggestions = ['askSuggest1', 'askSuggest2', 'askSuggest3'].map((k) => t(language, k));

  return (
    <SafeAreaView edges={['bottom']} style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={headerHeight}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        >
          <Text style={type.muted}>{t(language, 'askSubtitle')}</Text>

          {!messages.length ? (
            <View style={styles.suggestions}>
              <Text style={type.label}>{t(language, 'askSuggestions')}</Text>
              {suggestions.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => send(s)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.suggestion, pressed && { opacity: 0.7 }]}
                >
                  <Ionicons name="help-circle-outline" size={scale(22)} color={colors.blueText} />
                  <Text style={[type.body, { flex: 1, color: colors.blueText }]}>{s}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {messages.map((msg) => (
            <Bubble key={msg.id} msg={msg} language={language} />
          ))}

          {loading ? (
            <View style={styles.loading} accessibilityLiveRegion="polite">
              <ActivityIndicator color={colors.blue} />
              <Text style={type.muted}>{t(language, 'askThinking')}</Text>
            </View>
          ) : null}

          <View style={styles.disclaimer}>
            <Ionicons name="information-circle-outline" size={scale(20)} color={colors.textMuted} />
            <Text style={[type.label, { flex: 1 }]}>{t(language, 'askDisclaimer')}</Text>
          </View>
        </ScrollView>

        <View style={styles.inputBar}>
          <Input
            style={[styles.input, { maxHeight: fs(17) * 6 }]}
            value={question}
            onChangeText={setQuestion}
            placeholder={t(language, 'askPlaceholder')}
            multiline
            maxLength={1000}
            accessibilityLabel={t(language, 'askTitle')}
          />
          <Pressable
            onPress={() => send()}
            disabled={!question.trim() || loading}
            accessibilityRole="button"
            accessibilityLabel={t(language, 'askSend')}
            accessibilityState={{ disabled: !question.trim() || loading }}
            style={({ pressed }) => [
              styles.sendBtn,
              (!question.trim() || loading) && styles.sendDisabled,
              pressed && { opacity: 0.7 }
            ]}
          >
            <Ionicons name="send" size={scale(22)} color={colors.onAccent} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg + spacing.xs, gap: spacing.md, paddingBottom: spacing.xl },
  suggestions: { gap: spacing.sm, marginTop: spacing.sm },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: scale(52),
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.blueSoft,
    backgroundColor: colors.background
  },
  bubbleRow: { flexDirection: 'row', justifyContent: 'flex-start' },
  bubbleRowMine: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '88%', borderRadius: radius.lg, padding: spacing.md + spacing.xs, gap: spacing.xs },
  bubbleMine: { backgroundColor: colors.blueSoft, borderBottomRightRadius: radius.sm },
  bubbleTheirs: { backgroundColor: colors.surface, borderBottomLeftRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
  bubbleError: { backgroundColor: colors.warningSoft, borderColor: colors.warningSoft },
  emergency: { gap: spacing.md },
  emergencyHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  callBtn: { backgroundColor: '#B3261E', borderColor: '#B3261E' },
  loading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  disclaimer: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.md },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background
  },
  input: { flex: 1, paddingTop: spacing.md, paddingBottom: spacing.md, fontFamily: fonts.regular },
  sendBtn: {
    width: scale(56),
    height: scale(56),
    borderRadius: radius.md,
    backgroundColor: colors.blue,
    alignItems: 'center',
    justifyContent: 'center'
  },
  sendDisabled: { backgroundColor: colors.borderStrong }
});
