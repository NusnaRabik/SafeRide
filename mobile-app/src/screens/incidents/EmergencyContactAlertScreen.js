import React from 'react';
import { Alert, ScrollView, View, Text, Pressable, Linking, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { fonts, spacing, radius, shadow, createThemedStyles, useAppTheme } from '../../constants/theme';
import PulseDot from '../../components/incidents/PulseDot';
import IncidentMap from '../../components/incidents/IncidentMap';
import useIncidentDetail from '../../hooks/useIncidentDetail';
import { useIsFocused } from '@react-navigation/native';
import { markSeen, seenKey } from '../../services/api/seenAlerts';
import { api } from '../../services/api/apiClient';

const initials = (name) => (name || '?').split(' ').filter(Boolean).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

// +94771234567 -> +94 77 123 4567
const formatPhone = (p) => {
  const m = /^\+94(\d{2})(\d{3})(\d{4})$/.exec(p || '');
  return m ? `+94 ${m[1]} ${m[2]} ${m[3]}` : p || '';
};

function Row({ icon, label, value, first }) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  return (
    <View style={[styles.row, !first && styles.rowBorder]}>
      <View style={styles.rowLabel}>
        {icon && <MaterialIcons name={icon} size={18} color={colors.primary} />}
        <Text style={styles.rowLabelText}>{label}</Text>
      </View>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

// What an emergency contact sees when someone they look after has an accident.
// Opened with { incidentId } from the Accident History list (push notifications will open it too).
export default function EmergencyContactAlertScreen({ navigation, route }) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  const { incidentId } = route?.params || {};
  // refresh while open, so the contact sees it when the rider marks themselves safe
  const { detail, loading, error, reload } = useIncidentDetail(incidentId, { pollMs: 3000 });
  const [saving, setSaving] = React.useState(false);
  const acknowledge = () => Alert.alert(
    'Acknowledge this alert?',
    'The rider will see your name. Other contacts will see that someone is aware. The emergency will stay active.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Acknowledge', onPress: async () => {
        setSaving(true);
        try {
          await api.post('/incidents/' + incidentId + '/acknowledge', {});
        } catch (e) {
          Alert.alert('Acknowledgement not confirmed', e.message);
        } finally {
          await reload();
          setSaving(false);
        }
      } },
    ]
  );

  const data = incidentId && String(detail?.incident?.id) === String(incidentId) ? detail : null;
  const incident = data?.incident;
  const rider = data?.rider;
  const focused = useIsFocused();
  React.useEffect(() => {
    if (!focused || !data || data.isRider) return;
    void markSeen(seenKey(incidentId, data.notificationId));
    if (data.notificationId && !data.readAt) {
      api.patch('/notifications/' + data.notificationId + '/read', {}).catch(() => {
        // The next successful detail refresh will retry the acknowledgement.
      });
    }
  }, [focused, data, incidentId]);

  const hasLocation = incident && incident.lat != null && incident.lng != null;
  const when = incident ? new Date(incident.detectedAt) : null;
  const date = when ? when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const time = when ? when.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
  const coords = hasLocation ? `${incident.lat.toFixed(5)}, ${incident.lng.toFixed(5)}` : '';
  const fixTime = new Date(incident?.locationAt || incident?.detectedAt).getTime();
  const live = !error && incident?.status === 'NOTIFIED' && Date.now() - fixTime < 16000;
  const place = incident?.address || (hasLocation ? 'Location from the rider’s device' : 'Location not available');

  const openDirections = () =>
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${incident.lat},${incident.lng}`);
  const callRider = () => Linking.openURL(`tel:${rider.phone}`);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <Pressable style={styles.back} onPress={() => navigation?.goBack()} accessibilityLabel="Back">
        <MaterialIcons name="arrow-back" size={24} color={colors.primary} />
      </Pressable>

      {incidentId && loading && (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      )}

      {!incidentId && <Text style={styles.errorText}>No incident selected.</Text>}
      {incidentId && !loading && !data && (
        <View style={styles.center}>
          <Text style={styles.errorText}>
            {error?.status === 404 ? 'This alert is no longer available.' : "Couldn't load this alert. Check your connection."}
          </Text>
          {error?.status !== 404 && (
            <Pressable style={styles.retry} onPress={reload}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          )}
        </View>
      )}

      {data && (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {incident.status === 'RESOLVED' && (
            <View style={styles.resolved}>
              <MaterialIcons name="check-circle" size={22} color={colors.secondary} />
              <Text style={styles.resolvedText}>
                Update: {rider.name.split(' ')[0]} has marked themselves safe.
              </Text>
            </View>
          )}

          {/* Alert header */}
          {incident.status !== 'RESOLVED' && <View style={styles.hero}>
            <View style={styles.heroIconWrap}>
              <PulseDot color={colors.error} size={80} maxScale={1.4} startOpacity={0.2} solid={false} style={styles.heroPulse} />
              <View style={styles.heroIcon}>
                <MaterialIcons name="warning" size={44} color={colors.error} />
              </View>
            </View>
            <Text style={styles.heroTitle}>
              {incident.trigger === 'MANUAL_SOS' ? 'SOS ALERT' : 'MOTORCYCLE ACCIDENT ALERT'}
            </Text>
            <Text style={styles.heroSub}>
              {incident.trigger === 'MANUAL_SOS'
                ? 'Your emergency contact has sent an SOS.'
                : 'An accident has been detected involving your emergency contact.'}
            </Text>
          </View>}

          {/* Person involved */}
          <View style={styles.card}>
            <Text style={styles.cardLabel}>PERSON INVOLVED</Text>
            <View style={styles.person}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials(rider.name)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.personName} numberOfLines={1}>{rider.name}</Text>
                <View style={styles.phoneRow}>
                  <MaterialIcons name="phone" size={18} color={colors.primary} />
                  <Text style={styles.phone}>{formatPhone(rider.phone)}</Text>
                </View>
              </View>
            </View>
          </View>

          {!!error && <Text style={styles.errorText}>Connection lost. Showing the last update.</Text>}
          {incident.status === 'NOTIFIED' && !data.isRider && (
            <View style={styles.response} accessibilityLiveRegion="polite">
              <Text style={styles.responseTitle}>
                {data.acknowledgedAt
                  ? data.acknowledgedByMe ? 'You acknowledged this alert' : 'Another contact acknowledged this alert'
                  : 'Awaiting acknowledgement'}
              </Text>
              <Text style={styles.infoText}>
                {data.acknowledgedAt
                  ? new Date(data.acknowledgedAt).toLocaleTimeString() + ' · The emergency is still active.'
                  : 'Let the rider and other contacts know you are aware.'}
              </Text>
              {!data.acknowledgedAt && (
                <Pressable accessibilityRole="button" disabled={saving} onPress={acknowledge} style={styles.cta}>
                  <MaterialIcons name="check" size={20} color={colors.onPrimary} />
                  <Text style={styles.ctaText}>{saving ? 'Acknowledging…' : 'Acknowledge alert'}</Text>
                </Pressable>
              )}
            </View>
          )}

          {/* Incident details */}
          <View style={styles.card}>
            <View style={styles.cardHead}>
              <Text style={styles.cardLabelPlain}>INCIDENT DETAILS</Text>
              {hasLocation && (
                <View style={styles.chip}>
                  <Text style={styles.chipText}>LOCATION AVAILABLE</Text>
                </View>
              )}
            </View>
            <Row first label="Incident" value={incident.trigger === 'MANUAL_SOS' ? 'SOS sent by rider' : 'Possible motorcycle accident'} />
            <Row label="Date" value={date} />
            <Row icon="schedule" label="Time" value={time} />
            <Row icon="pin-drop" label="Location" value={place} />
          </View>

          {/* Info */}
          <View style={styles.info}>
            <View style={styles.infoIcon}>
              <MaterialIcons name="info-outline" size={20} color={colors.onPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.infoTitle}>Emergency notification received</Text>
              <Text style={styles.infoText}>
                You are receiving this alert because you are listed as an emergency contact for this rider.
              </Text>
            </View>
          </View>

          {hasLocation && (
            <View style={[styles.card, { padding: 0, overflow: 'hidden', gap: 0 }]}>
              <IncidentMap latitude={incident.lat} longitude={incident.lng} />
              <View style={styles.mapBar}>
                <MaterialIcons name="location-on" size={20} color={colors.primary} />
                <Text style={styles.mapText}>
                  {live ? 'Live GPS' : 'Last known GPS'} · {new Date(fixTime).toLocaleTimeString()}{'\n'}{coords}
                </Text>
              </View>
            </View>
          )}

          {/* Actions */}
          {hasLocation && (
            <>
              <Pressable
                style={({ pressed }) => [styles.cta, pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}
                onPress={openDirections}
                accessibilityRole="button"
                accessibilityLabel="Get directions to the incident"
              >
                <MaterialIcons name="near-me" size={22} color={colors.onPrimary} />
                <Text style={styles.ctaText}>Get Directions</Text>
              </Pressable>
              <Text style={styles.ctaHint}>Opens maps navigation to the incident coordinates</Text>
            </>
          )}
          <Pressable
            style={({ pressed }) => [styles.ctaSecondary, pressed && { opacity: 0.9 }]}
            onPress={callRider}
            accessibilityRole="button"
            accessibilityLabel={`Call ${rider.name}`}
          >
            <MaterialIcons name="call" size={22} color={colors.primary} />
            <Text style={styles.ctaSecondaryText}>Call {rider.name.split(' ')[0]}</Text>
          </Pressable>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(theme => StyleSheet.create({
  response: { backgroundColor: theme.colors.surfaceContainer, padding: spacing.md, gap: spacing.xs, borderRadius: 16 },
  responseTitle: { fontFamily: fonts.manropeBold, fontSize: 17, color: theme.colors.primaryContainer },
  safe: { flex: 1, backgroundColor: theme.colors.background },
  back: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', marginLeft: spacing.xs },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, gap: spacing.md },
  errorText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: theme.colors.onSurfaceVariant, textAlign: 'center' },
  retry: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.lg, backgroundColor: theme.colors.action },
  retryText: { fontFamily: fonts.manropeBold, fontSize: 14, color: theme.colors.onPrimary },
  content: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.lg },

  resolved: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs, backgroundColor: theme.dark ? theme.colors.successTint : 'rgba(134,249,188,0.35)',
    borderRadius: radius.xl, padding: spacing.md,
  },
  resolvedText: { flex: 1, fontFamily: fonts.manropeBold, fontSize: 15, color: theme.colors.secondary },

  hero: { alignItems: 'center', gap: spacing.xs },
  heroIconWrap: { width: 80, height: 80, marginBottom: 4 },
  heroPulse: { position: 'absolute' },
  heroIcon: {
    width: 80, height: 80, borderRadius: 40, backgroundColor: theme.colors.errorContainer,
    alignItems: 'center', justifyContent: 'center', ...shadow,
  },
  heroTitle: { fontFamily: fonts.manropeBold, fontSize: 24, letterSpacing: -0.4, color: theme.colors.onSurface, textAlign: 'center' },
  heroSub: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24, color: theme.colors.onSurfaceVariant, textAlign: 'center', maxWidth: 300 },

  card: { backgroundColor: theme.colors.surfaceLowest, borderRadius: radius.xl, padding: spacing.md, gap: spacing.sm, ...shadow },
  cardLabel: {
    fontFamily: fonts.manropeBold, fontSize: 12, letterSpacing: 0.8, color: theme.colors.onSurfaceVariant,
    paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: theme.colors.surfaceContainer,
  },
  cardHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: theme.colors.surfaceContainer,
  },
  cardLabelPlain: { fontFamily: fonts.manropeBold, fontSize: 12, letterSpacing: 0.8, color: theme.colors.onSurfaceVariant },
  chip: { backgroundColor: theme.colors.successTint, borderRadius: radius.lg, paddingHorizontal: 8, paddingVertical: 2 },
  chipText: { fontFamily: fonts.manropeBold, fontSize: 11, letterSpacing: 0.6, color: theme.colors.secondary },

  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: theme.colors.actionContainer,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontFamily: fonts.manropeBold, fontSize: 18, color: theme.colors.onPrimary },
  personName: { fontFamily: fonts.manropeBold, fontSize: 20, color: theme.colors.onSurface },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  phone: { fontFamily: fonts.body, fontSize: 14, color: theme.colors.onSurfaceVariant },

  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6, gap: 12 },
  rowBorder: { borderTopWidth: 1, borderTopColor: theme.colors.surfaceLow },
  rowLabel: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowLabelText: { fontFamily: fonts.body, fontSize: 14, color: theme.colors.onSurfaceVariant },
  rowValue: { fontFamily: fonts.bodyMedium, fontSize: 14, color: theme.colors.onSurface, flexShrink: 1, textAlign: 'right' },

  info: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, backgroundColor: theme.colors.surfaceContainer,
    borderRadius: radius.xl, padding: spacing.md,
  },
  infoIcon: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: theme.colors.action, alignItems: 'center', justifyContent: 'center',
  },
  infoTitle: { fontFamily: fonts.manropeBold, fontSize: 18, color: theme.colors.onSurface },
  infoText: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: theme.colors.onSurfaceVariant, marginTop: 4 },

  mapBar: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm,
    backgroundColor: theme.colors.surfaceContainer, borderTopWidth: 1, borderTopColor: theme.colors.surfaceContainerHigh,
  },
  mapText: { flex: 1, fontFamily: fonts.manropeSemi, fontSize: 12, color: theme.colors.onSurface },

  cta: {
    height: 56, borderRadius: radius.lg, backgroundColor: theme.colors.actionContainer,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, ...shadow, elevation: 4,
  },
  ctaText: { fontFamily: fonts.manropeBold, fontSize: 20, color: theme.colors.onPrimary },
  ctaHint: { fontFamily: fonts.body, fontSize: 14, color: theme.colors.onSurfaceVariant, textAlign: 'center', marginTop: -spacing.xs },
  ctaSecondary: {
    height: 52, borderRadius: radius.lg, borderWidth: 2, borderColor: theme.colors.primary,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs,
  },
  ctaSecondaryText: { fontFamily: fonts.manropeBold, fontSize: 17, color: theme.colors.primary },
}));
