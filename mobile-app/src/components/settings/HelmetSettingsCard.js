import React, { useState } from 'react';
import { View, Text, Pressable, Alert, ActivityIndicator, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { fonts, spacing, radius, createThemedStyles, useAppTheme } from '../../constants/theme';
import useHelmet from '../../hooks/useHelmet';
import PairHelmetModal from '../helmet/PairHelmetModal';
import { timeAgo } from '../../utils/timeAgo';

// Settings > Helmet: shows the paired helmet and lets the rider unpair it (or pair one).
export default function HelmetSettingsCard() {
  const helmet = useHelmet();
  return <HelmetControls helmet={helmet} />;
}

export function HelmetControls({ helmet, children, onUnpaired }) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  const [pairOpen, setPairOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Unpairing switches accident alerts off, so it asks first. The server also refuses it
  // during a ride or while an alert is waiting; that message is shown as is.
  const confirmUnpair = () =>
    Alert.alert(
      'Unpair this helmet?',
      `Accident alerts from ${helmet.deviceUid} will stop reaching you, and you won't be able to start a ride until you pair a helmet again.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unpair',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await helmet.unpair();
              onUnpaired?.();
            } catch (e) {
              Alert.alert("Couldn't unpair", (e && e.message) || 'Check your connection and try again.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );

  if (helmet.loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const heardFrom = helmet.device ? timeAgo(helmet.device.lastSeenAt) : null;

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <View style={[styles.iconBox, !helmet.paired && styles.iconBoxEmpty]}>
          <MaterialIcons name="sports-motorsports" size={24} color={helmet.paired ? colors.primary : colors.outline} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>
            {children ? helmet.device.name || 'SafeRide Helmet' : helmet.paired ? `Helmet ${helmet.deviceUid}` : 'No helmet paired'}
          </Text>
          <Text style={styles.sub}>
            {helmet.paired
              ? heardFrom
                ? `Last heard from ${heardFrom}`
                : 'Not heard from yet'
              : 'Pair your helmet to receive accident alerts.'}
          </Text>
        </View>
      </View>

      {children}
      {helmet.paired ? (
        <Pressable
          style={({ pressed }) => [styles.btn, styles.unpair, (pressed || busy) && { opacity: 0.7 }]}
          onPress={confirmUnpair}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Unpair helmet"
        >
          {busy ? (
            <ActivityIndicator color={colors.error} />
          ) : (
            <>
              <MaterialIcons name="link-off" size={20} color={colors.error} />
              <Text style={styles.unpairText}>Unpair helmet</Text>
            </>
          )}
        </Pressable>
      ) : (
        <Pressable
          style={({ pressed }) => [styles.btn, styles.pair, pressed && { opacity: 0.85 }]}
          onPress={() => setPairOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Pair helmet"
        >
          <MaterialIcons name="link" size={20} color={colors.onPrimary} />
          <Text style={styles.pairText}>Pair helmet</Text>
        </Pressable>
      )}

      <PairHelmetModal visible={pairOpen} onClose={() => setPairOpen(false)} onSubmit={helmet.pair} />
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  wrap: { gap: spacing.sm },
  loading: { paddingVertical: spacing.md, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconBox: {
    width: 44, height: 44, borderRadius: radius.lg, backgroundColor: colors.surfaceContainer,
    alignItems: 'center', justifyContent: 'center',
  },
  iconBoxEmpty: { backgroundColor: colors.surfaceLow },
  title: { fontFamily: fonts.manropeBold, fontSize: 16, color: colors.primary },
  sub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.onSurfaceVariant, marginTop: 1 },
  btn: {
    minHeight: 46, borderRadius: radius.lg, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: spacing.xs,
  },
  unpair: { borderWidth: 1.5, borderColor: colors.error, backgroundColor: 'transparent' },
  unpairText: { fontFamily: fonts.manropeBold, fontSize: 15, color: colors.error },
  pair: { backgroundColor: colors.action },
  pairText: { fontFamily: fonts.manropeBold, fontSize: 15, color: colors.onPrimary },
}));
