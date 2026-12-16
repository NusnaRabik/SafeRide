import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, fonts, spacing, shadow } from '../../constants/theme';
import { APP_NAME } from '../../constants/app';
import AppIcon from '../auth/AppIcon';
import StatusPill from '../common/StatusPill';

function contactBadge(count, loading, error) {
  if (loading) return { label: 'Checking', tone: 'warning' };
  if (error) return { label: 'Unavailable', tone: 'neutral' };
  if (!count) return { label: 'Add Contacts', tone: 'danger' };
  return { label: count === 1 ? '1 Contact' : `${count} Contacts`, tone: 'success', pulse: true };
}

export default function HomeHeader({ contactCount, contactsLoading, contactsError, onContactsPress, onProfilePress }) {
  const badge = contactBadge(contactCount, contactsLoading, contactsError);
  return (
    <View style={styles.header}>
      <View style={styles.left}>
        <AppIcon size={32} shadowed={false} />
        <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>{APP_NAME}</Text>
      </View>

      <View style={styles.right}>
        <TouchableOpacity onPress={onContactsPress} accessibilityRole="button" accessibilityLabel={`Emergency contacts, ${badge.label}`}>
          <StatusPill {...badge} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.avatar} onPress={onProfilePress} accessibilityLabel="Profile">
          <MaterialIcons name="person" size={18} color={colors.onPrimary} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 64,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    backgroundColor: colors.background,
    ...shadow,
  },
  left: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  title: { flexShrink: 1, fontFamily: fonts.manropeSemi, fontSize: 23, letterSpacing: -0.2, lineHeight: 30, color: colors.primary },
  right: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  avatar: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
});
