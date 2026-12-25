import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { fonts, radius, spacing, createThemedStyles, useAppTheme } from '../../constants/theme';
import { HelmetControls } from '../settings/HelmetSettingsCard';

export default function ManageHelmetModal({ helmet, onClose }) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  const { deviceUid, online, firmwareVersion, batteryPercent, pairedAt } = helmet.device;
  const details = [
    ['Device ID', deviceUid],
    ['Device status', online ? 'Online' : 'Offline'],
    ['Battery', batteryPercent == null ? 'Unknown' : `${batteryPercent}%`],
    ['Firmware', firmwareVersion || 'Unknown'],
    ['Paired on', pairedAt ? new Date(pairedAt).toLocaleDateString() : 'Unknown'],
  ];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
        <View style={styles.panel}>
          <View style={styles.header}>
            <Text style={styles.title}>Manage Helmet</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <MaterialIcons name="close" size={24} color={colors.primary} />
            </Pressable>
          </View>
          <ScrollView>
            <HelmetControls helmet={helmet} onUnpaired={onClose}>
              <View style={styles.details}>
                {details.map(([label, value]) => (
                  <View key={label} style={styles.row}>
                    <Text style={styles.label}>{label}</Text>
                    <Text selectable style={styles.value}>{value}</Text>
                  </View>
                ))}
              </View>
            </HelmetControls>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.md, backgroundColor: 'rgba(0,25,45,0.45)' },
  panel: { width: '100%', maxWidth: 440, maxHeight: '85%', padding: spacing.md, borderRadius: radius.xl, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  title: { fontFamily: fonts.manropeBold, fontSize: 20, color: colors.primary },
  details: { backgroundColor: colors.surfaceLow, borderRadius: radius.lg, padding: spacing.sm, gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  label: { fontFamily: fonts.body, fontSize: 14, color: colors.onSurfaceVariant },
  value: { flex: 1, textAlign: 'right', fontFamily: fonts.manropeSemi, fontSize: 14, color: colors.primary },
}));
