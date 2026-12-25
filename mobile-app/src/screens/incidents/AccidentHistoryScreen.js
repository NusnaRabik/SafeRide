import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';

import { fonts, spacing, createThemedStyles, useAppTheme } from '../../constants/theme';
import useIncidents from '../../hooks/useIncidents';

import ScreenHeader from '../../components/common/ScreenHeader';
import EmptyState from '../../components/common/EmptyState';
import IncidentCard from '../../components/incidents/IncidentCard';

const tabs = [
  { role: 'RIDER', label: 'My Incidents' },
  { role: 'CONTACT', label: 'Received Alerts' },
];
const isActive = item => ['DETECTED', 'AWAITING_RIDER', 'NOTIFIED'].includes(item.serverStatus);

export default function AccidentHistoryScreen({ navigation, route }) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  const { incidents, loading, error, reload } = useIncidents();
  const [role, setRole] = useState('RIDER');
  const received = role === 'CONTACT';
  const items = incidents.filter(item => item.role === role);
  const active = items.filter(isActive);
  const previous = items.filter(item => !isActive(item));

  // This screen stays mounted as a tab, so refresh whenever it comes back into view
  useFocusEffect(
    useCallback(() => {
      reload();
      const timer = setInterval(reload, 5000);
      return () => clearInterval(timer);
    }, [reload])
  );

  // Tapping an item opens the screen that matches what happened
  const openIncident = (incident) => {
    if (incident.role === 'CONTACT') {
      navigation.navigate('EmergencyContactAlert', { incidentId: incident.id });
    } else if (incident.serverStatus === 'CANCELLED_SAFE') {
      navigation.navigate('RiderConfirmedSafe', { incidentId: incident.id });
    } else if (incident.serverStatus === 'AWAITING_RIDER' || incident.serverStatus === 'DETECTED') {
      navigation.navigate('AccidentWarning', { incidentId: incident.id });
    } else {
      navigation.navigate('EmergencyNotificationSent', { incidentId: incident.id });
    }
  };

  const section = (title, rows) => rows.length > 0 && (
    <View style={styles.section}>
      <Text style={styles.heading}>{title}</Text>
      {rows.map(item => (
        <IncidentCard key={item.id} incident={item} onPress={() => openIncident(item)} />
      ))}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {route.name === 'AccidentHistory' ? (
        <ScreenHeader title="Alerts" centered onBack={() => navigation.goBack()} />
      ) : (
        <Text style={styles.title}>Alerts</Text>
      )}
      <View style={styles.tabs} accessibilityRole="tablist">
        {tabs.map(tab => {
          const selected = role === tab.role;
          const count = incidents.filter(item => item.role === tab.role && isActive(item)).length;
          return (
            <Pressable
              key={tab.role}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={count ? tab.label + ', ' + count + ' active' : tab.label}
              onPress={() => setRole(tab.role)}
              style={[styles.tab, selected && styles.selected]}
            >
              <Text style={[styles.label, selected && styles.selectedLabel]}>{tab.label}</Text>
              {count > 0 && <Text style={styles.badge}>{count}</Text>}
            </Pressable>
          );
        })}
      </View>
      <ScrollView
        key={role}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={loading && incidents.length > 0} onRefresh={reload} />}
      >
        {error && (
          <Pressable accessibilityRole="button" onPress={reload} style={styles.retry}>
            <Text style={styles.error}>Couldn't refresh alerts. Tap to retry.</Text>
          </Pressable>
        )}
        {loading && !incidents.length && <ActivityIndicator style={styles.spinner} color={colors.primary} />}
        {!loading && !error && !items.length && (
          <EmptyState
            icon={received ? 'notifications-none' : 'shield'}
            title={received ? 'No received alerts' : 'No incidents yet'}
            text={received
              ? 'Alerts from riders who list you as an emergency contact will appear here.'
              : 'Your accident warnings and SOS requests will appear here.'}
          />
        )}
        {section(received ? 'Active emergencies' : 'Active incidents', active)}
        {section(received ? 'Previous alerts' : 'Previous incidents', previous)}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  title: { color: colors.primary, fontFamily: fonts.manropeExtra, fontSize: 30, margin: spacing.md },
  tabs: { flexDirection: 'row', marginHorizontal: spacing.md, borderRadius: 16, padding: 4, backgroundColor: colors.surfaceContainer },
  tab: { flex: 1, minHeight: 46, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 6 },
  selected: { backgroundColor: colors.actionContainer },
  label: { flexShrink: 1, textAlign: 'center', fontFamily: fonts.manropeBold, fontSize: 14, color: colors.primaryContainer },
  selectedLabel: { color: colors.onPrimary },
  badge: { backgroundColor: colors.alertAction, color: colors.onError, minWidth: 20, borderRadius: 10, paddingHorizontal: 5, lineHeight: 20, fontSize: 12, fontFamily: fonts.manropeBold, textAlign: 'center' },
  content: { padding: spacing.md, paddingBottom: 48, gap: spacing.lg },
  section: { gap: spacing.sm },
  heading: { fontFamily: fonts.manropeBold, fontSize: 18, color: colors.primary },
  spinner: { marginTop: 48 },
  retry: { padding: spacing.md, borderRadius: 12, backgroundColor: colors.dangerSurface },
  error: { color: colors.error, fontFamily: fonts.bodyMedium },
}));
