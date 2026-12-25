import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';

import { fonts, spacing, radius, shadow, createThemedStyles, useAppTheme } from '../../constants/theme';
import { APP_NAME } from '../../constants/app';
import AppIcon from '../../components/auth/AppIcon';
import StatusPill from '../../components/common/StatusPill';
import ConfirmModal from '../../components/common/ConfirmModal';
import useRideSession from '../../hooks/useRideSession';

// --- Helpers ---------------------------------------------------------------

function padTwo(n) {
  return String(n).padStart(2, '0');
}

function formatElapsed(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${padTwo(h)}:${padTwo(m)}:${padTwo(s)}`;
  return `${padTwo(m)}:${padTwo(s)}`;
}

// --- MetricCell (inline, reusable telemetry tile) ---------------------------

function MetricCell({ icon, label, value, unit, sublabel }) {
  const { colors } = useAppTheme();
  const cellStyles = useCellStyles();
  return (
    <View style={cellStyles.cell}>
      <View style={cellStyles.labelRow}>
        <MaterialIcons name={icon} size={18} color={colors.onSurfaceVariant} />
        <Text style={cellStyles.label}>{label}</Text>
      </View>
      <View style={cellStyles.valueRow}>
        <Text style={cellStyles.value}>{value}</Text>
        {!!unit && <Text style={cellStyles.unit}>{unit}</Text>}
      </View>
      {!!sublabel && <Text style={cellStyles.sub}>{sublabel}</Text>}
    </View>
  );
}

const useCellStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  cell: {
    flex: 1,
    backgroundColor: colors.surfaceLowest,
    borderRadius: radius.xl,
    padding: spacing.md,
    gap: 4,
    ...shadow,
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: {
    fontFamily: fonts.manropeSemi,
    fontSize: 12,
    letterSpacing: 0.6,
    color: colors.onSurfaceVariant,
    textTransform: 'uppercase',
  },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  value: {
    fontFamily: fonts.manropeExtra,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.5,
    color: colors.primary,
  },
  unit: {
    fontFamily: fonts.manropeBold,
    fontSize: 12,
    color: colors.onSurfaceVariant,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  sub: { fontFamily: fonts.body, fontSize: 13, color: colors.onSurfaceVariant, marginTop: 1 },
}));

// --- SOS Hold Button --------------------------------------------------------

const SOS_HOLD_MS = 3000;

function SosHoldButton({ onHoldComplete, sending }) {
  const { colors } = useAppTheme();
  const sosStyles = useSosStyles();
  const progress = useRef(new Animated.Value(0)).current;
  const holdAnim = useRef(null);
  const [holding, setHolding] = useState(false);

  const startHold = useCallback(() => {
    setHolding(true);
    holdAnim.current = Animated.timing(progress, {
      toValue: 1,
      duration: SOS_HOLD_MS,
      useNativeDriver: false, // width % can't use native driver
    });
    holdAnim.current.start(({ finished }) => {
      if (finished) {
        onHoldComplete?.();
        progress.setValue(0);
        setHolding(false);
      }
    });
  }, [progress, onHoldComplete]);

  const cancelHold = useCallback(() => {
    holdAnim.current?.stop();
    setHolding(false);
    Animated.timing(progress, {
      toValue: 0,
      duration: 200,
      useNativeDriver: false,
    }).start();
  }, [progress]);

  const progressWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={sosStyles.wrap}>
      <Pressable
        style={[sosStyles.btn, holding && sosStyles.btnHolding]}
        onPressIn={startHold}
        onPressOut={cancelHold}
        disabled={sending}
        accessible
        accessibilityLabel="Emergency SOS \u2014 press and hold for 3 seconds"
        accessibilityRole="button"
      >
        {/* hold-progress fill */}
        <Animated.View
          style={[sosStyles.progressFill, { width: progressWidth }]}
          pointerEvents="none"
        />
        <View style={sosStyles.content}>
          {sending ? (
            <ActivityIndicator color={colors.onError} />
          ) : (
            <MaterialIcons name="sos" size={28} color={colors.onError} />
          )}
          <Text style={sosStyles.label}>
            {sending ? 'Sending alert\u2026' : holding ? 'Keep Holding\u2026' : 'SOS \u2014 Press & Hold'}
          </Text>
        </View>
      </Pressable>
      <Text style={sosStyles.hint}>Hold for 3 seconds to alert your emergency contacts.</Text>
    </View>
  );
}

const useSosStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  wrap: { gap: 6 },
  btn: {
    minHeight: 64,
    borderRadius: radius.xl,
    backgroundColor: colors.alertAction,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    ...shadow,
    elevation: 6,
  },
  btnHolding: { opacity: 0.9 },
  progressFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: colors.tertiaryContainer,
    opacity: 0.85,
  },
  content: {
    position: 'relative',
    zIndex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  label: {
    fontFamily: fonts.manropeBold,
    fontSize: 18,
    color: colors.onError,
    letterSpacing: 0.5,
  },
  hint: {
    fontFamily: fonts.manropeSemi,
    fontSize: 12,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
    letterSpacing: 0.3,
  },
}));

// --- Main Screen ------------------------------------------------------------

export default function ActiveRideScreen({ navigation }) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  const session = useRideSession();
  const [endModalVisible, setEndModalVisible] = useState(false);
  const [ending, setEnding] = useState(false);
  const [sendingSos, setSendingSos] = useState(false);
  const sosBusy = useRef(false);

  const active = session.status === 'active';
  const elapsed = active ? formatElapsed(session.seconds) : '--:--';

  // Distance comes from the phone's GPS. Show "--" rather than an invented number.
  // Indoors the GPS is usually too coarse to measure movement, so say so instead of showing 0.
  const hasDistance = session.distanceKm > 0 || (session.gps === 'on' && !session.weakSignal);
  const distanceText = hasDistance ? session.distanceKm.toFixed(1) : '--';
  const distanceSub =
    session.gps === 'denied'
      ? 'Location is off'
      : session.gps === 'unavailable'
        ? 'GPS unavailable'
        : session.weakSignal
          ? 'Weak GPS signal \u2014 go outdoors'
          : 'Distance travelled';

  const leaveToHome = useCallback(() => {
    navigation?.reset({ index: 0, routes: [{ name: 'Main' }] });
  }, [navigation]);

  // The ride could not be started on the server (no connection, login expired, ...)
  useEffect(() => {
    if (session.status !== 'error') return;
    Alert.alert(
      "Can't start your ride",
      session.error?.message || 'Check your internet connection and try again.',
      [
        { text: 'Go back', style: 'cancel', onPress: leaveToHome },
        { text: 'Try again', onPress: session.retry },
      ]
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.status]);

  const handleEndRide = useCallback(() => {
    setEndModalVisible(true);
  }, []);

  const confirmEndRide = async () => {
    setEndModalVisible(false);
    setEnding(true);
    const result = await session.endRide();
    setEnding(false);

    if (!result.saved) {
      Alert.alert(
        "Couldn't save your ride",
        'Check your internet connection. Your ride is still running.',
        [
          { text: 'Leave without saving', style: 'destructive', onPress: leaveToHome },
          { text: 'Try again', onPress: confirmEndRide },
        ]
      );
      return;
    }

    // Reset navigation history for the completed ride flow
    navigation?.reset({
      index: 1,
      routes: [{ name: 'Main', params: { screen: 'Ride' } }, { name: 'RideHistory' }],
    });
  };

  // SOS must never fail silently: if the alert could not be sent, say so loudly.
  const handleSosComplete = async () => {
    if (sosBusy.current) return;
    sosBusy.current = true;
    setSendingSos(true);
    try {
      const incident = await session.sendSos();
      navigation?.navigate('EmergencyNotificationSent', { incidentId: incident.id, requestFix: true });
    } catch (e) {
      Alert.alert(
        'SOS was NOT sent',
        `${e?.message || 'No connection.'}\n\nIf you need help now, call emergency services: 119 (police) or 1990 (ambulance).`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Try again', onPress: handleSosComplete },
        ]
      );
    } finally {
      sosBusy.current = false;
      setSendingSos(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* -- Header -- */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <AppIcon size={28} shadowed={false} />
          <View>
            <Text style={styles.brand}>{APP_NAME}</Text>
            <Text style={styles.headerSub}>Active Ride</Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          <StatusPill
            label={active ? 'Ride Active' : session.status === 'error' ? 'Not started' : 'Starting\u2026'}
            tone="success"
            pulse={active}
          />
          <Pressable
            style={styles.avatar}
            onPress={() => navigation.navigate('Main', { screen: 'Profile' })}
            accessibilityLabel="Open profile"
            accessibilityRole="button"
          >
            <MaterialIcons name="person" size={16} color={colors.onPrimary} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* -- Status Row: Helmet + Accident Monitoring -- */}
        <View style={styles.statusRow}>
          <View style={styles.statusChip}>
            <MaterialIcons name="sports-motorsports" size={18} color={colors.secondary} />
            <Text style={styles.statusChipText}>Helmet Connected</Text>
          </View>
          <View style={styles.statusChip}>
            <MaterialIcons name="security" size={18} color={colors.secondary} />
            <Text style={styles.statusChipText} numberOfLines={1}>Accident Monitoring Active</Text>
          </View>
        </View>

        {/* -- Hero Timer Card -- */}
        <View style={styles.heroCard}>
          <View style={styles.heroLabel}>
            <MaterialIcons name="schedule" size={16} color={colors.primary} />
            <Text style={styles.heroLabelText}>YOUR RIDE</Text>
          </View>
          <Text style={styles.heroTimer}>{elapsed}</Text>
          <Text style={styles.heroSub}>Ride Duration</Text>
          <Text style={styles.heroHint}>
            {active ? 'Your ride is in progress.' : session.status === 'error' ? 'Ride not started.' : 'Starting your ride\u2026'}
          </Text>
        </View>

        {/* -- Metric Cells: Ride Time + Distance -- */}
        <View style={styles.metricsRow}>
          <MetricCell
            icon="timer"
            label="Ride Time"
            value={elapsed}
            sublabel="Current ride duration"
          />
          <MetricCell
            icon="route"
            label="Distance"
            value={distanceText}
            unit={hasDistance ? 'km' : undefined}
            sublabel={distanceSub}
          />
        </View>

        {/* -- Helmet / Safety Monitoring Card -- */}
        <View style={styles.safetyCard}>
          <View style={styles.safetyLeft}>
            <View style={styles.safetyIconBox}>
              <MaterialIcons name="health-and-safety" size={22} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.safetyTitle}>Safety Monitoring</Text>
              <Text style={styles.safetySub}>
                Your connected helmet is monitoring for potential accidents.
              </Text>
            </View>
          </View>
          <View style={styles.safetyActivePill}>
            <MaterialIcons name="check-circle" size={16} color={colors.secondary} />
            <Text style={styles.safetyActiveText}>Active</Text>
          </View>
        </View>

        {/* -- Actions -- */}
        <View style={styles.actions}>
          {/* End Ride */}
          <View style={styles.endRideWrap}>
            <Pressable
              style={({ pressed }) => [
                styles.endBtn,
                pressed && styles.endBtnPressed,
                (!active || ending) && styles.endBtnDisabled,
              ]}
              onPress={handleEndRide}
              disabled={!active || ending}
              accessibilityLabel="End ride"
              accessibilityRole="button"
            >
              {ending ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <MaterialIcons name="stop-circle" size={22} color={colors.onPrimary} />
              )}
              <Text style={styles.endBtnText}>{ending ? 'Saving ride\u2026' : 'End Ride'}</Text>
            </Pressable>
            <Text style={styles.endBtnHint}>Tap to confirm ending ride</Text>
          </View>

          {/* SOS Hold */}
          <SosHoldButton onHoldComplete={handleSosComplete} sending={sendingSos} />
        </View>
      </ScrollView>

      {/* -- End Ride Confirmation Modal -- */}
      <ConfirmModal
        visible={endModalVisible}
        icon="flag"
        iconBg={colors.surfaceContainerHigh}
        iconColor={colors.primary}
        title="End this ride?"
        message="Your ride summary will be saved."
        cancelLabel="Continue Ride"
        confirmLabel="End Ride"
        confirmStyle="neutral"
        onCancel={() => setEndModalVisible(false)}
        onConfirm={confirmEndRide}
      />
    </SafeAreaView>
  );
}

// --- Styles -----------------------------------------------------------------

const useStyles = createThemedStyles(theme => StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.background },

  // Header
  header: {
    height: 64,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.colors.background,
    ...shadow,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  brand: {
    fontFamily: fonts.manropeSemi,
    fontSize: 18,
    letterSpacing: -0.2,
    color: theme.colors.primary,
    lineHeight: 22,
  },
  headerSub: {
    fontFamily: fonts.manropeSemi,
    fontSize: 11,
    letterSpacing: 0.5,
    color: theme.colors.onSurfaceVariant,
    lineHeight: 14,
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.colors.action,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Scroll content
  content: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },

  // Status row
  statusRow: { flexDirection: 'row', gap: spacing.xs },
  statusChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: radius.xl,
    backgroundColor: theme.colors.successTint,
  },
  statusChipText: {
    fontFamily: fonts.manropeBold,
    fontSize: 11,
    color: theme.colors.secondary,
    letterSpacing: 0.3,
    flexShrink: 1,
  },

  // Hero timer card
  heroCard: {
    backgroundColor: theme.colors.surfaceLowest,
    borderRadius: radius.xl,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    gap: 4,
    ...shadow,
  },
  heroLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: theme.colors.surfaceLow,
    marginBottom: spacing.xs,
  },
  heroLabelText: {
    fontFamily: fonts.manropeSemi,
    fontSize: 12,
    letterSpacing: 1,
    color: theme.colors.onSurfaceVariant,
    textTransform: 'uppercase',
  },
  heroTimer: {
    fontFamily: fonts.manropeExtra,
    fontSize: 56,
    lineHeight: 60,
    letterSpacing: -2,
    color: theme.colors.primary,
  },
  heroSub: {
    fontFamily: fonts.manropeBold,
    fontSize: 14,
    color: theme.colors.onSurfaceVariant,
    letterSpacing: 0.5,
    marginTop: 2,
  },
  heroHint: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: theme.colors.outline,
    marginTop: 2,
  },

  // Metrics row
  metricsRow: { flexDirection: 'row', gap: spacing.xs },

  // Safety monitoring card
  safetyCard: {
    backgroundColor: theme.colors.surfaceLowest,
    borderRadius: radius.xl,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    ...shadow,
  },
  safetyLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  safetyIconBox: {
    width: 40,
    height: 40,
    borderRadius: radius.lg,
    backgroundColor: theme.colors.surfaceLow,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  safetyTitle: {
    fontFamily: fonts.manropeBold,
    fontSize: 14,
    color: theme.colors.primary,
    letterSpacing: 0.5,
  },
  safetySub: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: theme.colors.onSurfaceVariant,
    lineHeight: 17,
    marginTop: 2,
  },
  safetyActivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: theme.dark ? theme.colors.successTint : 'rgba(134,249,188,0.5)',
    flexShrink: 0,
  },
  safetyActiveText: {
    fontFamily: fonts.manropeBold,
    fontSize: 12,
    color: theme.colors.secondary,
    letterSpacing: 0.3,
  },

  // Actions section
  actions: { gap: spacing.md, paddingTop: spacing.xs },

  // End Ride button
  endRideWrap: { gap: 6 },
  endBtn: {
    minHeight: 58,
    borderRadius: radius.xl,
    backgroundColor: theme.colors.action,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    ...shadow,
    elevation: 4,
  },
  endBtnPressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },
  endBtnDisabled: { opacity: 0.5 },
  endBtnText: {
    fontFamily: fonts.manropeBold,
    fontSize: 18,
    color: theme.colors.onPrimary,
    letterSpacing: 0.2,
  },
  endBtnHint: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: theme.colors.onSurfaceVariant,
    textAlign: 'center',
  },
}));
