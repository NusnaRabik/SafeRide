import React, { useState } from 'react';
import { View, Text, Pressable, Alert, ActivityIndicator, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { fonts } from '../../constants/theme';
import IncidentResultLayout from '../../components/incidents/IncidentResultLayout';
import useIncidentDetail from '../../hooks/useIncidentDetail';
import useReturnTarget from '../../hooks/useReturnTarget';
import { resolveIncident } from '../../services/api/incidentsApi';

// Sample content for when the screen is opened without an incident (demo shortcut)
const DEMO_CONTACTS = [
  { name: 'Mom', priority: 1, status: 'SENT' },
  { name: 'Emergency Contact 2', priority: 2, status: 'SENT' },
];

// What each delivery state means for the rider. QUEUED = accepted, waiting to be delivered.
// FAILED = that person has no SafeRide account, so nothing could be sent to them.
const STATUS = {
  SENT: { label: 'Sent', icon: 'check', bg: '#ecfdf5', border: 'rgba(134,239,172,0.8)', fg: '#047857' },
  QUEUED: { label: 'Queued', icon: 'schedule', bg: '#eff6ff', border: '#bfdbfe', fg: '#1d4ed8' },
  FAILED: { label: 'Not reached', icon: 'error-outline', bg: '#fef2f2', border: '#fecaca', fg: '#b91c1c' },
};

// Wording depends on how the alert came about
function wording(incident, reason) {
  if (reason === 'RESPONSE_TIMEOUT' || reason === 'APP_TIMEOUT') {
    return {
      banner: 'POSSIBLE ACCIDENT DETECTED',
      eyebrow: 'No response detected',
      text: "You didn't respond to the accident alert. An emergency notification has been sent to your saved contacts.",
    };
  }
  if (reason === 'RIDER_REQUESTED_HELP') {
    return {
      banner: 'POSSIBLE ACCIDENT DETECTED',
      eyebrow: 'Alert sent',
      text: 'You asked for help. Your emergency contacts are being notified.',
    };
  }
  if (reason === 'MANUAL_SOS' || reason === 'HELMET_SOS' || incident?.trigger === 'MANUAL_SOS') {
    return { banner: 'SOS SENT', eyebrow: 'SOS sent', text: 'Your SOS has been sent to your emergency contacts.' };
  }
  return {
    banner: 'EMERGENCY ALERT',
    eyebrow: 'Alert sent',
    text: 'An emergency notification has been sent to your saved contacts.',
  };
}

const roleOf = (priority) => (priority === 1 ? 'Primary Contact' : 'Secondary');

export default function EmergencyNotificationSentScreen({ navigation, route }) {
  const { incidentId } = route?.params || {};
  const { detail, loading, error, reload } = useIncidentDetail(incidentId);
  const [resolving, setResolving] = useState(false);
  const { returnLabel, returnIcon, goBack } = useReturnTarget(navigation);

  const demo = !incidentId;
  const contacts = demo ? DEMO_CONTACTS : detail ? detail.notifiedContacts : [];
  const events = detail?.events || [];
  const notifyEvent = [...events].reverse().find((e) => e.type === 'CONTACTS_NOTIFIED' || e.type === 'NO_CONTACTS');
  const copy = wording(detail?.incident, notifyEvent?.meta?.reason);

  const status = detail?.incident?.status;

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

  const loaded = demo || !!detail;
  const delivered = contacts.some((c) => c.status !== 'FAILED');
  const anyFailed = contacts.some((c) => c.status === 'FAILED');
  const nobodyReached = loaded && !delivered;

  return (
    <IncidentResultLayout
      tone="danger"
      bannerText={copy.banner}
      eyebrow={nobodyReached ? 'Action needed' : copy.eyebrow}
      title={nobodyReached ? 'Contacts Could Not Be Reached' : 'Emergency Notification Sent'}
      description={
        nobodyReached
          ? 'None of your emergency contacts has a SafeRide account yet, so no alert could be delivered. Please call them, or call emergency services, if you need help.'
          : copy.text
      }
      ringIcon={nobodyReached ? 'phone-disabled' : 'notifications-none'}
      ringLabel={nobodyReached ? 'NO ONE REACHED' : 'NOTIFICATION SENT'}
      returnLabel={returnLabel}
      returnIcon={returnIcon}
      onReturn={goBack}
    >
      <Text style={styles.note}>Returning does not cancel the notifications already sent.</Text>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>EMERGENCY NOTIFICATIONS SENT TO</Text>
          <View style={styles.greenDot} />
        </View>

        {loading && <ActivityIndicator color="#123b5d" />}
        {!!error && !detail && <Text style={styles.cardNote}>Couldn't load the details. Check your connection.</Text>}
        {loaded && contacts.length === 0 && (
          <Text style={styles.cardNote}>You have no emergency contacts set up yet.</Text>
        )}

        {contacts.map((c, i) => {
          const s = STATUS[c.status] || STATUS.QUEUED;
          return (
            <View key={`${c.name}-${i}`} style={styles.row}>
              <View style={styles.rowLeft}>
                <View style={styles.index}>
                  <Text style={styles.indexText}>{i + 1}</Text>
                </View>
                <Text style={styles.name} numberOfLines={1}>
                  {c.name} <Text style={styles.role}>({roleOf(c.priority)})</Text>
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
            <ActivityIndicator color="#047857" />
          ) : (
            <MaterialIcons name="verified-user" size={22} color="#047857" />
          )}
          <Text style={styles.safeBtnText}>I’M SAFE NOW</Text>
        </Pressable>
      )}

      {status === 'RESOLVED' && (
        <View style={styles.resolved}>
          <MaterialIcons name="check-circle" size={20} color="#047857" />
          <Text style={styles.resolvedText}>You marked yourself safe. Your emergency contacts can see this update.</Text>
        </View>
      )}
    </IncidentResultLayout>
  );
}

const styles = StyleSheet.create({
  safeBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    borderRadius: 16, borderWidth: 2, borderColor: '#10b981', backgroundColor: '#ecfdf5', paddingVertical: 14,
  },
  safeBtnText: { fontFamily: fonts.manropeExtra, fontSize: 14, letterSpacing: 0.8, color: '#047857' },
  resolved: {
    flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, borderWidth: 1,
    borderColor: 'rgba(134,239,172,0.8)', backgroundColor: '#ecfdf5', padding: 14,
  },
  resolvedText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 18, color: '#047857' },
  note: { fontFamily: fonts.bodyMedium, fontSize: 11, color: '#64748b', textAlign: 'center', marginTop: -8 },
  card: {
    backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(226,232,240,0.8)', padding: 16, gap: 12,
    shadowColor: '#123b5d', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingBottom: 8,
  },
  cardTitle: { fontFamily: fonts.manropeExtra, fontSize: 12, letterSpacing: 0.5, color: '#123b5d', flexShrink: 1 },
  greenDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#10b981' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  index: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#f1f3ff', alignItems: 'center', justifyContent: 'center' },
  indexText: { fontFamily: fonts.manropeBold, fontSize: 10, color: '#123b5d' },
  name: { fontFamily: fonts.manropeBold, fontSize: 12, color: '#1e293b', flexShrink: 1 },
  role: { fontFamily: fonts.bodyMedium, fontSize: 11, color: '#64748b' },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999,
    paddingHorizontal: 10, paddingVertical: 2,
  },
  pillText: { fontFamily: fonts.manropeBold, fontSize: 10 },
  cardNote: {
    fontFamily: fonts.bodyMedium, fontSize: 11, color: '#64748b', borderTopWidth: 1, borderTopColor: '#f1f5f9', paddingTop: 8,
  },
});
