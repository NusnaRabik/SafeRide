import React from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fonts, spacing, shadow, createThemedStyles, useAppTheme } from '../../constants/theme';
import { APP_NAME, APP_SLOGAN } from '../../constants/app';

import PingCircle from '../../components/common/PingCircle';
import WelcomeBadge from '../../components/auth/WelcomeBadge';
import SafetyNote from '../../components/auth/SafetyNote';

export default function WelcomeScreen({ navigation }) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  const { width, height } = useWindowDimensions();
  const size = Math.min(304, width * 0.8, Math.max(164, height * 0.37));
  // Tap anywhere to continue
  const handleContinue = () => {
    navigation?.replace('Login');
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Pressable style={styles.container} onPress={handleContinue} accessibilityRole="button" accessibilityLabel="Continue to login">
          <WelcomeBadge />
          <View style={styles.hero} pointerEvents="none">
            <PingCircle size={size * 0.64} color={colors.surfaceContainerHigh} duration={3200} style={styles.ring} />
            <Svg width={size} height={size} viewBox="0 0 300 300">
              <Circle cx="150" cy="150" r="148" stroke={colors.surfaceContainerHigh} fill="none" />
              <Circle cx="150" cy="150" r="119" fill={colors.surfaceContainer} />
              <Circle cx="150" cy="150" r="94" fill={colors.surfaceLowest} />
              <Circle cx="98" cy="165" r="23" stroke={colors.primary} strokeWidth="10" fill="none" />
              <Circle cx="202" cy="165" r="23" stroke={colors.primary} strokeWidth="10" fill="none" />
              <Path d="M98 165H143L174 120M202 165L169 104H153" stroke={colors.primaryContainer} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <Path d="M74 118H109L122 128H137Q148 110 172 120L182 134L157 170H131L101 132H82Z" fill={colors.primaryContainer} />
              <Path d="M178 115L194 111V126H184Z" fill={colors.secondary} />
              <Path d="M121 136H148L139 147H130Z" fill={colors.secondaryContainer} />
            </Svg>
          </View>

          <View style={styles.center}>
            <Text style={styles.title}>{APP_NAME}</Text>
            <Text style={styles.tagline}>{APP_SLOGAN}</Text>
          </View>

          <View style={styles.bottom}>
            <View style={styles.continueButton}>
              <Text style={styles.continueText}>Continue  →</Text>
            </View>
            <SafetyNote />
          </View>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1 },
  container: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xl,
    overflow: 'hidden',
  },
  hero: { flexGrow: 1, marginTop: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute' },
  center: { marginVertical: spacing.lg, alignItems: 'center', maxWidth: 320 },
  title: { fontFamily: fonts.manropeExtra, fontSize: 38, lineHeight: 48, letterSpacing: -1, color: colors.primary },
  tagline: {
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    lineHeight: 26,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
    maxWidth: 260,
    marginTop: 4,
  },
  continueButton: {
    width: '100%', paddingVertical: spacing.md, borderRadius: 14,
    backgroundColor: colors.action, alignItems: 'center', ...shadow,
  },
  continueText: { color: colors.onPrimary, fontFamily: fonts.manropeBold, fontSize: 17 },
  bottom: { width: '100%', maxWidth: 380, alignItems: 'center', gap: spacing.md },
}));
