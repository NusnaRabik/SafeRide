import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { fonts, createThemedStyles } from '../../constants/theme';
import PulseDot from './PulseDot';

const useTones = createThemedStyles(theme => ({
  danger: { bg: theme.dark ? theme.colors.dangerSurface : '#FEE2E2', dot: '#DC2626', text: theme.dark ? theme.colors.onErrorContainer : '#991B1B' },
  warning: { bg: theme.colors.warningSurface, dot: '#EAB308', text: theme.colors.warningText },
  success: { bg: theme.dark ? theme.colors.successTint : 'rgba(134,249,188,0.5)', dot: theme.colors.secondary, text: theme.colors.onSecondaryFixedVariant },
  neutral: { bg: theme.colors.surfaceContainerHigh, dot: theme.colors.outline, text: theme.colors.onSurfaceVariant },
}));

export default function StatusPill({ label, tone = 'neutral', pulse = false }) {
  const TONES = useTones();
  const t = TONES[tone];
  return (
    <View style={[styles.pill, { backgroundColor: t.bg }]}>
      {pulse ? (
        <PulseDot size={8} color={t.dot} />
      ) : (
        <View style={[styles.dot, { backgroundColor: t.dot }]} />
      )}
      <Text style={[styles.text, { color: t.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  text: { fontFamily: fonts.manropeSemi, fontSize: 12, letterSpacing: 0.5 },
});
