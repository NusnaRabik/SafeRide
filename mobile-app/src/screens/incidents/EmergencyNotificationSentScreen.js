import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, Pressable, Alert, ActivityIndicator, StyleSheet, Linking, Button } from 'react-native';
import * as Location from 'expo-location';
import { api } from '../../services/api/apiClient';
import { MaterialIcons } from '@expo/vector-icons';
import { fonts, createThemedStyles, useAppTheme } from '../../constants/theme';
import IncidentResultLayout from '../../components/incidents/IncidentResultLayout';
import useIncidentDetail from '../../hooks/useIncidentDetail';
import useReturnTarget from '../../hooks/useReturnTarget';
import { resolveIncident } from '../../services/api/incidentsApi';

import { markSeen } from '../../services/api/seenAlerts';

const useStatus = createThemedStyles(theme => ({
  SENT: { label: 'Sent', icon: 'check', bg: theme.dark ? theme.colors.successSurface : '#ecfdf5', border: theme.dark ? theme.colors.secondaryContainer : 'rgba(134,239,172,0.8)', fg: theme.dark ? theme.colors.success : '#047857' },
  QUEUED: { label: 'Queued', icon: 'schedule', bg: theme.dark ? theme.colors.surfaceLow : '#eff6ff', border: theme.dark ? theme.colors.outlineVariant : '#bfdbfe', fg: theme.dark ? theme.colors.primaryContainer : '#1d4ed8' },
  FAILED: { label: 'Not reached', icon: 'error-outline', bg: theme.colors.dangerSurface, border: theme.dark ? theme.colors.errorContainer : '#fecaca', fg: theme.dark ? theme.colors.danger : '#b91c1c' },
}));

export default function EmergencyNotificationSentScreen({ navigation, route }) {
  const theme = useAppTheme();
  const { colors } = theme;
  const STATUS = useStatus();
  const styles = useStyles();
  const { incidentId } = route?.params || {};
  const { detail, loading, error, reload } = useIncidentDetail(incidentId, { pollMs: 3000 });
  const [resolving, setResolving] = useState(false);
  const { returnLabel, returnIcon, goBack } = useReturnTarget(navigation);

  const contacts = detail?.notifiedContacts || [];
  const winner = contacts.find(c => c.acknowledgedAt);
  const status = detail?.incident?.status;
  useEffect(() => {
    if (detail?.isRider && detail.incident.trigger === 'AUTO') void markSeen('rider-' + detail.incident.id);
  }, [detail]);
  const [gpsMessage, setGpsMessage] = useState('');
  const [locating, setLocating] = useState(false);
  const requested = useRef(null);
  const missing = status === 'NOTIFIED' && detail?.isRider && detail.incident.lat == null;
  const shareFix = useCallback(async () => {
    setLocating(true);
    let timer;
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) throw new Error('Allow location access in app settings, then retry.');
      if (!(await Location.hasServicesEnabledAsync())) throw new Error('Turn on location services and retry.');
      const fix = await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('No GPS fix yet. Retry when a signal is available.')), 20000);
        }),
      ]);
      const { latitude, longitude, accuracy } = fix.coords;
      await api.patch('/incidents/' + incidentId + '/location', {
        lat: latitude, lng: longitude, accuracy: accuracy == null || accuracy < 0 ? undefined : accuracy,
      });
      setGpsMessage('Location shared.');
    } catch (e) {
      setGpsMessage(e.message || 'Could not share location.');
    } finally {
      clearTimeout(timer);
      await reload();
      setLocating(false);
    }
  }, [incidentId, reload]);

  useEffect(() => {
    if (!missing || !route.params?.requestFix || requested.current === incidentId) return;
    requested.current = incidentId;
    void shareFix();
  }, [missing, route.params?.requestFix, incidentId, shareFix]);

  // "I'm safe now": tells the contacts the emergency is over. Asks first: a mistaken tap
  // would tell people who may be on their way that nothing is wrong.
  const markSafe = () =>
    Alert.alert(
      "Tell your contacts you're safe?",
      "They will see that you marked yourself safe. Only do this if you really are.",
      [
        { text: 'Not yet', style: 'cancel' },
        {
          text: "I'm safe",
          onPress: async () => {
            setResolving(true);
            try {
              await resolveIncident(incidentId);
              await reload();
            } catch (e) {
              Alert.alert("Couldn't update", e?.message || 'Check your connection and try again.');
            } finally {
              setResolving(false);
            }
          },
        },
      ]
    );

  const loaded = !!detail;
  const nobodyReached = loaded && !contacts.some(c => c.registered);
  const anyFailed = contacts.some(c => !c.registered);
  const resolved = status === 'RESOLVED';
  const message = resolved ? 'Your contacts can see that you marked yourself safe.'
    : nobodyReached ? 'No registered emergency contacts were available. Call for help directly.'
    : winner ? (winner.name || 'A contact') + ' acknowledged your alert. The emergency is still active.'
    : 'All registered contacts were alerted together. Waiting for acknowledgement.';

  return (
    <IncidentResultLayout
      tone={resolved ? 'safe' : 'danger'}
      bannerText={resolved ? 'RESOLVED' : 'EMERGENCY ALERT'}
      eyebrow={detail?.incident.trigger === 'AUTO' ? 'Accident detected' : 'SOS'}
      title={resolved ? 'You marked yourself safe' : 'Emergency alert status'}
      description={loaded ? message : 'Checking contact status…'}
      ringIcon={resolved ? 'check' : nobodyReached ? 'phone-disabled' : 'notifications-none'}
      ringLabel={resolved ? 'RESOLVED' : !loaded ? 'CHECKING' : nobodyReached ? 'NOT REACHED' : winner ? 'ACKNOWLEDGED' : 'ACTIVE'}
      returnLabel={returnLabel}
      returnIcon={returnIcon}
      onReturn={goBack}
    >
      {!!error && <Text style={styles.note}>Connection lost. Retrying?</Text>}
      {missing && (
        <View style={styles.card}>
          <Text style={styles.cardNote}>{locating ? 'Getting your location…' : gpsMessage || 'No location attached.'}</Text>
          {!locating && <Button title="Share current location" onPress={shareFix} />}
          {!locating && !!gpsMessage && <Button title="Open settings" onPress={() => Linking.openSettings()} />}
        </View>
      )}

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>CONTACT RESPONSES</Text>
          <View style={styles.greenDot} />
        </View>

        {loading && <ActivityIndicator color={colors.primaryContainer} />}
        {!!error && !detail && <Text style={styles.cardNote}>Couldn't load the details. Check your connection.</Text>}
        {loaded && contacts.length === 0 && (
          <Text style={styles.cardNote}>You have no emergency contacts set up yet.</Text>
        )}

        {contacts.map((c, i) => {
          const s = c.acknowledgedAt ? { ...STATUS.SENT, label: 'Acknowledged' }
            : c.readAt ? { ...STATUS.QUEUED, label: 'Viewed' }
            : !c.registered ? STATUS.FAILED : { ...STATUS.QUEUED, label: resolved ? 'Not viewed' : 'Awaiting view' };
          return (
            <View key={`${c.name}-${i}`} style={styles.row}>
              <View style={styles.rowLeft}>
                <View style={styles.index}>
                  <Text style={styles.indexText}>{i + 1}</Text>
                </View>
                <Text style={styles.name} numberOfLines={1}>
                  {c.name || 'Contact'}
                </Text>
              </View>
              <View style={[styles.pill, { backgroundColor: s.bg, borderColor: s.border }]}>
                <MaterialIcons name={s.icon} size={12} color={s.fg} />
                <Text style={[styles.pillText, { color: s.fg }]}>{s.label}</Text>
              </View>
            </View>
          );
        })}

        {anyFailed && !nobodyReached && (
          <Text style={styles.cardNote}>
            Contacts marked "Not reached" don't have a SafeRide account yet. Please call them directly.
          </Text>
        )}
      </View>

      {status === 'NOTIFIED' && (
        <Pressable
          style={({ pressed }) => [styles.safeBtn, pressed && { opacity: 0.85 }]}
          onPress={markSafe}
          disabled={resolving}
          accessibilityRole="button"
          accessibilityLabel="I'm safe now"
        >
          {resolving ? (
            <ActivityIndicator color={theme.dark ? colors.success : '#047857'} />
          ) : (
            <MaterialIcons name="verified-user" size={22} color={theme.dark ? colors.success : '#047857'} />
          )}
          <Text style={styles.safeBtnText}>I’M SAFE NOW</Text>
        </Pressable>
      )}

      {status === 'RESOLVED' && (
        <View style={styles.resolved}>
          <MaterialIcons name="check-circle" size={20} color={theme.dark ? colors.success : '#047857'} />
          <Text style={styles.resolvedText}>You marked yourself safe. Your emergency contacts can see this update.</Text>
        </View>
      )}
    </IncidentResultLayout>
  );
}

const useStyles = createThemedStyles(theme => StyleSheet.create({
  safeBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    borderRadius: 16, borderWidth: 2, borderColor: '#10b981', backgroundColor: theme.dark ? theme.colors.successSurface : '#ecfdf5', paddingVertical: 14,
  },
  safeBtnText: { fontFamily: fonts.manropeExtra, fontSize: 14, letterSpacing: 0.8, color: theme.dark ? theme.colors.success : '#047857' },
  resolved: {
    flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, borderWidth: 1,
    borderColor: theme.dark ? theme.colors.secondaryContainer : 'rgba(134,239,172,0.8)', backgroundColor: theme.dark ? theme.colors.successSurface : '#ecfdf5', padding: 14,
  },
  resolvedText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 18, color: theme.dark ? theme.colors.success : '#047857' },
  note: { fontFamily: fonts.bodyMedium, fontSize: 11, color: theme.dark ? theme.colors.outline : '#64748b', textAlign: 'center', marginTop: -8 },
  card: {
    backgroundColor: theme.colors.surfaceLowest, borderRadius: 16, borderWidth: 1, borderColor: theme.dark ? theme.colors.border : 'rgba(226,232,240,0.8)', padding: 16, gap: 12,
    shadowColor: theme.colors.primaryContainer, shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderBottomWidth: 1, borderBottomColor: theme.colors.border, paddingBottom: 8,
  },
  cardTitle: { fontFamily: fonts.manropeExtra, fontSize: 12, letterSpacing: 0.5, color: theme.colors.primaryContainer, flexShrink: 1 },
  greenDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#10b981' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  index: { width: 24, height: 24, borderRadius: 12, backgroundColor: theme.colors.surfaceLow, alignItems: 'center', justifyContent: 'center' },
  indexText: { fontFamily: fonts.manropeBold, fontSize: 10, color: theme.colors.primaryContainer },
  name: { fontFamily: fonts.manropeBold, fontSize: 12, color: theme.dark ? theme.colors.onSurface : '#1e293b', flexShrink: 1 },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999,
    paddingHorizontal: 10, paddingVertical: 2,
  },
  pillText: { fontFamily: fonts.manropeBold, fontSize: 10 },
  cardNote: {
    fontFamily: fonts.bodyMedium, fontSize: 11, color: theme.dark ? theme.colors.outline : '#64748b', borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 8,
  },
}));
