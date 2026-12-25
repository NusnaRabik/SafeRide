import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ScrollView, View, Text, Pressable, Animated, Vibration, BackHandler, ActivityIndicator, StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { fonts, spacing, radius, shadow, createThemedStyles, useAppTheme } from '../../constants/theme';
import PulseDot from '../../components/incidents/PulseDot';
import { cancelIncident, escalateIncident, fetchIncident } from '../../services/api/incidentsApi';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const MAX_SECONDS = 20;
const RADIUS = 44;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const RING = 256;

// Opened with { incidentId, secondsRemaining } by the accident watcher.
// Without an incidentId it runs as a visual demo and calls nothing.
export default function AccidentWarningScreen({ navigation, route }) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  const { incidentId, secondsRemaining } = route?.params || {};
  const live = !!incidentId;

  // A delayed warning must not restart the server's response window.
  const deadline = useRef(route?.params?.deadline ?? Date.now() + (secondsRemaining ?? MAX_SECONDS) * 1000);
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)));
  const [busy, setBusy] = useState(null); // 'ok' | 'sos' | null
  const [notice, setNotice] = useState('');
  const progress = useRef(new Animated.Value(seconds / MAX_SECONDS)).current;
  const resolved = useRef(false);
  const alertStarted = useRef(false);
  const retryTimer = useRef(null);

  // Leaves this screen exactly once, whichever path gets there first
  const finish = useCallback(
    (screen, params) => {
      if (resolved.current) return;
      resolved.current = true;
      Vibration.cancel();
      clearTimeout(retryTimer.current);
      navigation.replace(screen, params);
    },
    [navigation]
  );

  // Ring animation, vibration, and blocking the Android back button
  useEffect(() => {
    resolved.current = false;
    // Drive both the SVG and digits by elapsed time, independent of animation speed.
    let frame;
    let lastSecond;
    const tick = () => {
      const remaining = Math.max(0, deadline.current - Date.now());
      const value = Math.ceil(remaining / 1000);
      progress.setValue(Math.min(1, remaining / (MAX_SECONDS * 1000)));
      if (value !== lastSecond) setSeconds(value);
      lastSecond = value;
      if (remaining > 0) frame = requestAnimationFrame(tick);
    };
    tick();
    Vibration.vibrate([0, 500, 500], true);
    const back = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => {
      resolved.current = true; // nothing may navigate after this screen is gone
      clearTimeout(retryTimer.current);
      Vibration.cancel();
      back.remove();
      cancelAnimationFrame(frame);
    };
  }, [progress]);

  // The server is the authority. If the helmet's own cancel button was pressed, or the server's
  // timer already alerted the contacts, follow it instead of showing a stale countdown.
  useEffect(() => {
    if (!live) return undefined;
    const sync = async () => {
      if (resolved.current) return;
      try {
        const { incident } = await fetchIncident(incidentId);
        if (incident.status === 'AWAITING_RIDER' && Number.isFinite(incident.remainingMs)) {
          deadline.current = Math.min(deadline.current, Date.now() + incident.remainingMs);
        } else if (incident.status === 'CANCELLED_SAFE') finish('RiderConfirmedSafe', { incidentId });
        else if (incident.status === 'NOTIFIED' || incident.status === 'RESOLVED') finish('EmergencyNotificationSent', { incidentId });
      } catch {
        /* offline: keep counting down */
      }
    };
    sync();
    const id = setInterval(sync, 2000);
    return () => clearInterval(id);
  }, [live, incidentId, finish]);

  // Alert the contacts. Keeps trying on a bad connection; the server also alerts them on its own
  // timer, so this is never the only thing standing between a rider and help.
  const sendAlert = useCallback(
    async (reason) => {
      if (alertStarted.current || resolved.current) return;
      alertStarted.current = true;
      if (!live) {
        finish('EmergencyNotificationSent', {});
        return;
      }
      setBusy('sos');
      for (let attempt = 0; attempt < 15 && !resolved.current; attempt += 1) {
        try {
          await escalateIncident(incidentId, reason);
          finish('EmergencyNotificationSent', { incidentId, requestFix: true });
          return;
        } catch (e) {
          if (e.status === 409) {
            // already cancelled, e.g. with the helmet's button: the rider is safe
            finish('RiderConfirmedSafe', { incidentId });
            return;
          }
          if (e.status !== 425) setNotice('No connection. Your contacts will still be alerted automatically.');
          await new Promise((resolve) => {
            retryTimer.current = setTimeout(resolve, e.status === 425 ? 200 : 3000);
          });
        }
      }
    },
    [live, incidentId, finish]
  );

  // Countdown finished with no answer
  useEffect(() => {
    if (seconds === 0 && !busy) sendAlert('APP_TIMEOUT');
  }, [seconds, busy, sendAlert]);

  const handleOk = async () => {
    if (resolved.current || busy === 'ok') return;
    if (!live) {
      finish('RiderConfirmedSafe', {});
      return;
    }
    setBusy('ok');
    setNotice('');
    try {
      await cancelIncident(incidentId);
      finish('RiderConfirmedSafe', { incidentId });
    } catch (e) {
      if (e.status === 409) {
        finish('EmergencyNotificationSent', { incidentId }); // the alert had already gone out
        return;
      }
      setBusy(null);
      setNotice("Couldn't reach the server. Tap again. If there's no answer, your contacts will be alerted.");
    }
  };

  const dashOffset = progress.interpolate({ inputRange: [0, 1], outputRange: [CIRCUMFERENCE, 0] });

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Alert banner */}
        <View style={styles.banner}>
          <View style={styles.bannerLeft}>
            <View style={styles.bannerIcon}>
              <MaterialIcons name="warning" size={18} color={colors.onError} />
            </View>
            <Text style={styles.bannerText}>POSSIBLE ACCIDENT DETECTED</Text>
          </View>
          <PulseDot color={colors.error} size={12} />
        </View>

        {/* Heading */}
        <View style={styles.heading}>
          <Text style={styles.small}>Unusual movement detected by your SafeRide helmet.</Text>
          <Text style={styles.title}>Are you OK?</Text>
          <Text style={styles.smaller}>Confirm that you’re safe before the countdown ends.</Text>
        </View>

        {/* Countdown ring */}
        <View style={styles.ringWrap}>
          <PulseDot
            color={colors.error} size={224} maxScale={1.15} startOpacity={0.12} solid={false}
            style={styles.aura}
          />
          <View style={styles.ring}>
            <Svg width={RING} height={RING} viewBox="0 0 100 100" style={styles.svg}>
              <Circle cx="50" cy="50" r={RADIUS} stroke={colors.errorContainer} strokeWidth={8} fill="none" />
              <AnimatedCircle
                cx="50" cy="50" r={RADIUS} stroke={colors.error} strokeWidth={8} fill="none"
                strokeLinecap="round" strokeDasharray={CIRCUMFERENCE} strokeDashoffset={dashOffset}
              />
            </Svg>
            <Text style={styles.count}>{String(seconds).padStart(2, '0')}</Text>
            <Text style={styles.countLabel}>SECONDS REMAINING</Text>
          </View>
        </View>

        {!!notice && <Text style={styles.noticeError}>{notice}</Text>}

        {/* Actions */}
        <View style={styles.actions}>
          <Pressable
            style={({ pressed }) => [styles.okBtn, pressed && styles.pressed]}
            onPress={handleOk}
            disabled={!!busy}
            accessibilityRole="button"
            accessibilityLabel="I'm OK, I'm safe"
          >
            {busy === 'ok' ? (
              <ActivityIndicator color={colors.secondaryContainer} />
            ) : (
              <MaterialIcons name="check-circle" size={24} color={colors.secondaryContainer} />
            )}
            <Text style={styles.okText}>I’M OK — I’M SAFE</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.sosBtn, pressed && styles.pressed]}
            onPress={() => sendAlert('RIDER_REQUESTED_HELP')}
            disabled={!!busy}
            accessibilityRole="button"
            accessibilityLabel="Send SOS now"
          >
            {busy === 'sos' ? (
              <ActivityIndicator color={colors.error} />
            ) : (
              <MaterialIcons name="sos" size={22} color={colors.error} />
            )}
            <Text style={styles.sosText}>{busy === 'sos' ? 'SENDING ALERT…' : 'SEND SOS NOW'}</Text>
          </Pressable>
        </View>

        {/* Notice */}
        <View style={styles.notice}>
          <MaterialIcons name="contact-emergency" size={18} color={colors.error} style={{ marginTop: 2 }} />
          <Text style={styles.noticeText}>
            If you don’t respond before the countdown ends, SafeRide will automatically send an emergency alert to
            your saved emergency contacts when the service is available.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(theme => StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.lg, gap: spacing.md },

  banner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: theme.dark ? theme.colors.errorContainer : 'rgba(255,218,214,0.4)', borderRadius: radius.xl, padding: spacing.md, ...shadow,
  },
  bannerLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  bannerIcon: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: theme.colors.alertAction, alignItems: 'center', justifyContent: 'center',
  },
  bannerText: { fontFamily: fonts.manropeBold, fontSize: 13, letterSpacing: 0.7, color: theme.colors.error, flexShrink: 1 },

  heading: { alignItems: 'center', gap: 4 },
  small: { fontFamily: fonts.body, fontSize: 14, color: theme.colors.onSurfaceVariant, textAlign: 'center' },
  title: { fontFamily: fonts.manropeExtra, fontSize: 56, lineHeight: 62, letterSpacing: -1.6, color: theme.colors.onSurface },
  smaller: { fontFamily: fonts.body, fontSize: 12, color: theme.colors.onSurfaceVariant, marginTop: 4, textAlign: 'center' },

  ringWrap: { alignItems: 'center', justifyContent: 'center', marginVertical: spacing.md },
  aura: { position: 'absolute' },
  ring: {
    width: RING, height: RING, borderRadius: RING / 2, backgroundColor: theme.colors.surfaceLowest,
    alignItems: 'center', justifyContent: 'center', ...shadow,
  },
  svg: { position: 'absolute', transform: [{ rotate: '-90deg' }] },
  count: { fontFamily: fonts.manropeExtra, fontSize: 64, lineHeight: 70, letterSpacing: -2, color: theme.colors.error },
  countLabel: { fontFamily: fonts.manropeSemi, fontSize: 12, letterSpacing: 1.6, color: theme.colors.onSurfaceVariant, marginTop: 8 },

  noticeError: { fontFamily: fonts.manropeSemi, fontSize: 13, lineHeight: 19, color: theme.colors.error, textAlign: 'center' },

  actions: { gap: spacing.md, marginTop: spacing.xs },
  okBtn: {
    backgroundColor: theme.colors.action, borderRadius: radius.xl, paddingVertical: spacing.md,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, ...shadow, elevation: 6,
  },
  okText: { fontFamily: fonts.manropeBold, fontSize: 22, letterSpacing: -0.4, color: theme.colors.onPrimary },
  sosBtn: {
    backgroundColor: theme.colors.surfaceContainer, borderRadius: radius.xl, paddingVertical: spacing.sm,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs,
  },
  sosText: { fontFamily: fonts.manropeBold, fontSize: 14, letterSpacing: 0.8, color: theme.colors.onSurfaceVariant },
  pressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },

  notice: {
    flexDirection: 'row', gap: 10, backgroundColor: theme.colors.surfaceLow, borderRadius: radius.xl, padding: 12,
  },
  noticeText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 19, color: theme.colors.onSurfaceVariant },
}));
