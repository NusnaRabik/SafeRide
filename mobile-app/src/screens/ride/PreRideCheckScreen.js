import React, { useCallback, useState } from 'react';
import { ScrollView, View, Text, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import { fonts, spacing, radius, shadow, createThemedStyles, useAppTheme } from '../../constants/theme';
import useHelmet from '../../hooks/useHelmet';
import useContacts from '../../hooks/useContacts';
import { checkServerReachable } from '../../services/api/devicesApi';
import PairHelmetModal from '../../components/helmet/PairHelmetModal';


function CheckRow({
  icon, errorIcon, title, subtitle, errorTitle, errorSubtitle, ok, checking,
  onPress, actionLabel, onAction, busy, actionSecondary,
}) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  const tappable = ok && !!onPress;
  const Wrapper = tappable ? Pressable : View;
  const showOk = ok && !checking;
  return (
    <Wrapper style={styles.row} {...(tappable ? { onPress } : {})}>
      <View style={styles.rowLeft}>
        <View style={[styles.rowIcon, !ok && !checking && styles.rowIconError]}>
          <MaterialIcons
            name={ok || checking ? icon : errorIcon || icon}
            size={24}
            color={ok || checking ? colors.primary : colors.error}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle} numberOfLines={1}>{checking ? title : ok ? title : errorTitle}</Text>
          <Text style={styles.rowSub} numberOfLines={2}>{checking ? 'Checking\u2026' : ok ? subtitle : errorSubtitle}</Text>
        </View>
      </View>

      {checking ? (
        <ActivityIndicator color={colors.primary} />
      ) : showOk ? (
        <View style={styles.okBadge}>
          <MaterialIcons name="check" size={20} color={colors.secondary} />
        </View>
      ) : (
        <Pressable
          onPress={onAction}
          disabled={busy}
          style={({ pressed }) => [
            styles.actionBtn,
            actionSecondary && styles.actionBtnSecondary,
            (pressed || busy) && { opacity: 0.8 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
        >
          {busy ? (
            <ActivityIndicator size="small" color={actionSecondary ? colors.primary : colors.onPrimary} />
          ) : (
            <Text style={[styles.actionText, actionSecondary && { color: colors.primary }]}>{actionLabel}</Text>
          )}
        </Pressable>
      )}
    </Wrapper>
  );
}

export default function PreRideCheckScreen({ navigation }) {
  const theme = useAppTheme();
  const { colors } = theme;
  const styles = useStyles();
  const helmet = useHelmet(); // refreshes itself whenever this screen is shown
  const { contacts, loading: contactsLoading, reload: reloadContacts } = useContacts();

  const [internetOk, setInternetOk] = useState(null); // null = not checked yet
  const [checkingNet, setCheckingNet] = useState(false);
  const [pairOpen, setPairOpen] = useState(false);
  const [starting, setStarting] = useState(false);

  // "Internet" here means: can this phone reach the SafeRide server? Alerts depend on that.
  const runInternetCheck = useCallback(async () => {
    setCheckingNet(true);
    setInternetOk(await checkServerReachable());
    setCheckingNet(false);
  }, []);

  // Re-check everything each time the screen comes back into view (e.g. after adding a contact)
  useFocusEffect(
    useCallback(() => {
      setStarting(false);
      reloadContacts();
      runInternetCheck();
    }, [reloadContacts, runInternetCheck])
  );

  const helmetOk = helmet.paired;
  const contactOk = contacts.length > 0;
  const checking = helmet.loading || contactsLoading || internetOk === null;
  const allOk = !checking && helmetOk && internetOk === true && contactOk;

  const handleStart = () => {
    if (!allOk || starting) return;
    setStarting(true);
    navigation.getParent().navigate('ActiveRide');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Text style={styles.title}>Ride</Text>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={{ gap: 2 }}>
          <Text style={styles.heading}>Pre-Ride Check</Text>
          <Text style={styles.subtitle}>Make sure everything is ready before your ride.</Text>
        </View>

        {/* Status banner */}
        {checking ? (
          <View style={[styles.banner, { backgroundColor: colors.surfaceContainer }]}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[styles.bannerTitle, { color: colors.primary, fontSize: 18 }]}>Checking your setup{'\u2026'}</Text>
          </View>
        ) : allOk ? (
          <View style={[styles.banner, { backgroundColor: theme.dark ? colors.successTint : 'rgba(134,249,188,0.3)' }]}>
            <View style={[styles.bannerIcon, { backgroundColor: colors.secondaryContainer }]}>
              <MaterialIcons name="verified" size={26} color={theme.dark ? colors.onSecondaryFixed : '#002112'} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.bannerTitleRow}>
                <Text style={[styles.bannerTitle, { color: colors.secondary }]}>Ready to Ride</Text>
                <MaterialIcons name="done" size={20} color={colors.secondary} />
              </View>
              <Text style={[styles.bannerSub, { color: theme.dark ? colors.onSecondaryContainer : '#005233' }]}>Your safety checks are complete.</Text>
            </View>
          </View>
        ) : (
          <View style={[styles.banner, { backgroundColor: colors.errorContainer, alignItems: 'flex-start' }]}>
            <View style={[styles.bannerIcon, { backgroundColor: colors.tertiaryContainer, borderRadius: radius.lg, width: 44, height: 44 }]}>
              <MaterialIcons name="warning" size={24} color={colors.onError} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.bannerTitle, { color: colors.onErrorContainer }]}>Not Ready Yet</Text>
              <Text style={[styles.bannerSub, { color: colors.onSurfaceVariant }]}>
                Complete the required checks before starting your ride.
              </Text>
            </View>
          </View>
        )}

        {/* Checklist */}
        <View style={styles.card}>
          <CheckRow
            icon="sports-motorsports"
            title="Helmet Connected"
            subtitle={`Helmet ${helmet.deviceUid || ''} linked to your account`}
            errorTitle="Helmet Not Paired"
            errorSubtitle="Pair your SafeRide helmet before starting your ride."
            ok={helmetOk}
            checking={helmet.loading}
            actionLabel="Pair Helmet"
            onAction={() => setPairOpen(true)}
          />
          <View style={styles.divider} />
          <CheckRow
            icon="wifi"
            errorIcon="wifi-off"
            title="Internet Connection"
            subtitle="Needed to send emergency alerts"
            errorTitle="No Internet Connection"
            errorSubtitle="Can't reach SafeRide. Alerts need a connection."
            ok={internetOk === true}
            checking={internetOk === null}
            actionLabel="Check Internet"
            actionSecondary
            onAction={runInternetCheck}
            busy={checkingNet}
          />
          <View style={styles.divider} />
          <CheckRow
            icon="contact-emergency"
            errorIcon="person-off"
            title="Emergency Contact Added"
            subtitle="Your selected emergency contact"
            errorTitle="Emergency Contact Missing"
            errorSubtitle="Add an emergency contact before starting your ride."
            ok={contactOk}
            checking={contactsLoading}
            onPress={() => navigation.navigate('EmergencyContacts')}
            actionLabel="Add Contact"
            onAction={() => navigation.navigate('EmergencyContacts')}
          />
        </View>

        {/* Info card */}
        {allOk && (
          <View style={styles.infoCard}>
            <View style={styles.infoIcon}>
              <MaterialIcons name="sports-motorsports" size={30} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.infoLabel}>RIDE SAFETY ACTIVE</Text>
              <Text style={styles.infoText} numberOfLines={2}>Accident detection starts when you begin your ride.</Text>
            </View>
          </View>
        )}

        {/* Start button */}
        <View style={{ paddingTop: spacing.xs }}>
          <Pressable
            onPress={handleStart}
            disabled={!allOk || starting}
            style={({ pressed }) => [
              styles.startBtn,
              !allOk && styles.startBtnDisabled,
              pressed && allOk && { opacity: 0.92, transform: [{ scale: 0.98 }] },
            ]}
            accessibilityRole="button"
            accessibilityState={{ disabled: !allOk }}
            accessibilityLabel={allOk ? 'Start ride' : 'Complete checks to start'}
          >
            {starting ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <>
                {!allOk && <MaterialIcons name="lock" size={22} color={colors.onSurfaceVariant} />}
                <Text style={[styles.startText, !allOk && { color: colors.onSurfaceVariant }]}>
                  {allOk ? 'START RIDE' : 'COMPLETE CHECKS TO START'}
                </Text>
                {allOk && <MaterialIcons name="arrow-forward" size={24} color={colors.onPrimary} />}
              </>
            )}
          </Pressable>

          <View style={styles.footNote}>
            <MaterialIcons name={allOk ? 'shield' : 'info'} size={16} color={allOk ? colors.onSurfaceVariant : colors.error} />
            <Text style={[styles.footText, !allOk && !checking && { color: colors.error }]}>
              {allOk ? 'Accident detection is active during your ride.' : 'Complete all safety checks to enable ride tracking'}
            </Text>
          </View>
        </View>
      </ScrollView>

      <PairHelmetModal visible={pairOpen} onClose={() => setPairOpen(false)} onSubmit={helmet.pair} />
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(theme => StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.background },
  title: { color: theme.colors.primary, fontFamily: fonts.manropeExtra, fontSize: 30, margin: spacing.md },

  content: { paddingHorizontal: spacing.md, paddingBottom: 48, gap: spacing.lg },
  heading: { fontFamily: fonts.manropeBold, fontSize: 28, lineHeight: 36, letterSpacing: -0.5, color: theme.colors.primary },
  subtitle: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24, color: theme.colors.onSurfaceVariant },

  banner: { borderRadius: radius.xl, padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  bannerIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  bannerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bannerTitle: { fontFamily: fonts.manropeSemi, fontSize: 20, lineHeight: 28 },
  bannerSub: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },

  card: { backgroundColor: theme.colors.surfaceLowest, borderRadius: radius.xl, padding: spacing.md, gap: spacing.md, ...shadow },
  divider: { height: 1, backgroundColor: theme.colors.surfaceContainerHigh },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, gap: 8 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  rowIcon: { width: 44, height: 44, borderRadius: radius.lg, backgroundColor: theme.colors.surfaceContainer, alignItems: 'center', justifyContent: 'center' },
  rowIconError: { backgroundColor: theme.colors.errorContainer },
  rowTitle: { fontFamily: fonts.manropeSemi, fontSize: 16.5, color: theme.colors.primary },
  rowSub: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: theme.colors.onSurfaceVariant },
  okBadge: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: theme.dark ? theme.colors.successTint : 'rgba(134,249,188,0.5)', alignItems: 'center', justifyContent: 'center',
  },
  actionBtn: {
    minWidth: 92, minHeight: 34, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.lg,
    backgroundColor: theme.colors.action, alignItems: 'center', justifyContent: 'center',
  },
  actionBtnSecondary: { backgroundColor: theme.colors.surfaceContainerHigh },
  actionText: { fontFamily: fonts.manropeSemi, fontSize: 12, letterSpacing: 0.4, color: theme.colors.onPrimary },

  infoCard: {
    backgroundColor: theme.colors.surfaceLow, borderRadius: radius.xl, padding: spacing.md,
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
  },
  infoIcon: {
    width: 64, height: 64, borderRadius: radius.lg, backgroundColor: theme.colors.primaryFixed, alignItems: 'center', justifyContent: 'center',
  },
  infoLabel: { fontFamily: fonts.manropeBold, fontSize: 12, letterSpacing: 0.5, color: theme.colors.primary },
  infoText: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: theme.colors.onSurfaceVariant },

  startBtn: {
    height: 64, borderRadius: radius.xl, backgroundColor: theme.colors.actionContainer,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, ...shadow, elevation: 4,
  },
  startBtnDisabled: { backgroundColor: theme.colors.surfaceContainerHigh, elevation: 0, shadowOpacity: 0, opacity: 0.8 },
  startText: { fontFamily: fonts.manropeSemi, fontSize: 20, letterSpacing: 0.8, color: theme.colors.onPrimary },
  footNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: spacing.sm },
  footText: { fontFamily: fonts.manropeSemi, fontSize: 12, letterSpacing: 0.4, color: theme.colors.onSurfaceVariant, flexShrink: 1, textAlign: 'center' },
}));
