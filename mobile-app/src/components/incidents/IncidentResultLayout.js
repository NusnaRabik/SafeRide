import React from 'react';
import { ScrollView, View, Text, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { fonts, createThemedStyles } from '../../constants/theme';
import PulseDot from './PulseDot';


const useTones = createThemedStyles(theme => ({
  safe: {
    bannerBg: theme.dark ? theme.colors.successSurface : '#ecfdf5', bannerBorder: theme.dark ? theme.colors.secondaryContainer : '#86efac', accent: '#10b981', bannerText: theme.dark ? theme.colors.success : '#047857',
    labelText: theme.dark ? theme.colors.success : '#047857', ringBorder: theme.dark ? theme.colors.secondaryContainer : 'rgba(134,239,172,0.8)', ringFill: theme.dark ? theme.colors.successSurface : 'rgba(236,253,245,0.4)',
    bannerIcon: 'check', eyebrowColor: theme.dark ? theme.colors.outline : '#64748b', eyebrowCaps: false, titleSize: 32, ringOuter: 256, ringInner: 200,
  },
  danger: {
    bannerBg: theme.colors.dangerSurface, bannerBorder: theme.dark ? theme.colors.errorContainer : '#fecaca', accent: '#dc2626', bannerText: theme.dark ? theme.colors.danger : '#b91c1c',
    labelText: '#dc2626', ringBorder: 'rgba(252,165,165,0.7)', ringFill: theme.dark ? theme.colors.dangerSurface : 'rgba(254,242,242,0.6)',
    bannerIcon: 'warning', eyebrowColor: '#dc2626', eyebrowCaps: true, titleSize: 28, ringOuter: 240, ringInner: 192,
  },
}));

export default function IncidentResultLayout({
  tone = 'safe', bannerText, eyebrow, title, description, ringIcon, ringLabel, onReturn, children,
  returnLabel = 'RETURN TO ACTIVE RIDE', returnIcon = 'two-wheeler',
}) {
  const TONES = useTones();
  const styles = useStyles();
  const t = TONES[tone];

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {/* System strip */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.headerDot} />
          <Text style={styles.headerTitle}>SAFERIDE OS</Text>
        </View>
        <Text style={styles.headerRight}>SYSTEM OK</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Status banner */}
        <View style={[styles.banner, { backgroundColor: t.bannerBg, borderColor: t.bannerBorder }]}>
          <View style={styles.bannerLeft}>
            <View style={[styles.bannerIcon, { backgroundColor: t.accent }]}>
              <MaterialIcons name={t.bannerIcon} size={16} color="#fff" />
            </View>
            <Text style={[styles.bannerText, { color: t.bannerText }]}>{bannerText}</Text>
          </View>
          <PulseDot color={t.accent} size={10} />
        </View>

        {/* Heading */}
        <View style={styles.heading}>
          <Text
            style={[
              styles.eyebrow,
              { color: t.eyebrowColor },
              t.eyebrowCaps && { textTransform: 'uppercase', letterSpacing: 1, fontFamily: fonts.manropeBold },
            ]}
          >
            {eyebrow}
          </Text>
          <Text style={[styles.title, { fontSize: t.titleSize, lineHeight: t.titleSize + 6 }]}>{title}</Text>
          <Text style={styles.description}>{description}</Text>
        </View>

        {/* Status ring */}
        <View style={styles.ringSection}>
          <View style={[styles.ringOuter, { width: t.ringOuter, height: t.ringOuter, borderRadius: t.ringOuter / 2 }]}>
            <View
              style={[
                styles.ringInner,
                {
                  width: t.ringInner, height: t.ringInner, borderRadius: t.ringInner / 2,
                  borderColor: t.ringBorder, backgroundColor: t.ringFill,
                },
              ]}
            >
              <View style={[styles.iconBadge, { borderColor: t.accent }]}>
                <MaterialIcons name={ringIcon} size={34} color={t.accent} />
              </View>
              <Text style={[styles.ringLabel, { color: t.labelText }]}>{ringLabel}</Text>
            </View>
          </View>
        </View>

        {/* Return button */}
        <Pressable
          style={({ pressed }) => [styles.button, pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] }]}
          onPress={onReturn}
          accessibilityRole="button"
          accessibilityLabel={returnLabel}
        >
          <Text style={styles.buttonText}>{returnLabel}</Text>
          <MaterialIcons name={returnIcon} size={22} color="#fff" />
        </Pressable>

        {children}

        <Text style={styles.footer}>SafeRide Helmet Crash Protection</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(theme => StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.background },
  header: {
    paddingHorizontal: 24, paddingVertical: 12, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: theme.dark ? theme.colors.border : 'rgba(226,232,240,0.7)',
    backgroundColor: theme.dark ? theme.colors.surfaceLowest : 'rgba(255,255,255,0.7)',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.actionContainer },
  headerTitle: { fontFamily: fonts.manropeExtra, fontSize: 12, letterSpacing: 1, color: theme.colors.primaryContainer },
  headerRight: { fontFamily: fonts.manropeSemi, fontSize: 10, letterSpacing: 1.5, color: theme.colors.chevron },

  content: { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 24, gap: 24 },

  banner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12,
  },
  bannerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bannerIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  bannerText: { fontFamily: fonts.manropeExtra, fontSize: 14, letterSpacing: 0.6 },

  heading: { alignItems: 'center', gap: 8 },
  eyebrow: { fontFamily: fonts.manropeSemi, fontSize: 13 },
  title: { fontFamily: fonts.manropeExtra, color: theme.colors.primaryContainer, letterSpacing: -0.5, textAlign: 'center' },
  description: {
    fontFamily: fonts.body, fontSize: 14, lineHeight: 22, color: theme.dark ? theme.colors.onSurfaceVariant : '#475569', textAlign: 'center', maxWidth: 320,
  },

  ringSection: { alignItems: 'center', paddingVertical: 4 },
  ringOuter: {
    backgroundColor: theme.colors.surfaceLowest, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center',
    shadowColor: theme.colors.primaryContainer, shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 4,
  },
  ringInner: { borderWidth: 10, alignItems: 'center', justifyContent: 'center', padding: 16 },
  iconBadge: {
    width: 68, height: 68, borderRadius: 34, borderWidth: 4, backgroundColor: theme.colors.surfaceLowest,
    alignItems: 'center', justifyContent: 'center', marginBottom: 10,
  },
  ringLabel: { fontFamily: fonts.manropeExtra, fontSize: 13, letterSpacing: 1, textAlign: 'center' },

  button: {
    backgroundColor: theme.colors.actionContainer, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 24,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12,
    shadowColor: theme.colors.actionContainer, shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 6,
  },
  buttonText: { fontFamily: fonts.manropeExtra, fontSize: 14, letterSpacing: 0.8, color: '#fff' },

  footer: { fontFamily: fonts.manropeSemi, fontSize: 11, color: theme.colors.chevron, textAlign: 'center' },
}));
