import React from 'react';
import { Image, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useProfilePhoto } from '../../hooks/useProfilePhoto';
import { MaterialIcons } from '@expo/vector-icons';
import { fonts, spacing, shadow, createThemedStyles, useAppTheme } from '../../constants/theme';
import { APP_NAME } from '../../constants/app';
import ContactBadge from '../common/ContactBadge';

export default function HomeHeader({ userId, contactCount, contactsLoading, contactsError, onContactsPress, onProfilePress }) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  const { photoUri } = useProfilePhoto(userId);
  return (
    <View style={styles.header}>
      <View style={styles.left}>
        <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>{APP_NAME}</Text>
      </View>

      <View style={styles.right}>
        <ContactBadge count={contactCount} loading={contactsLoading} error={contactsError} onPress={onContactsPress} />
        <TouchableOpacity style={styles.avatar} onPress={onProfilePress} accessibilityLabel="Profile">
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={styles.photo} resizeMode="cover" />
          ) : (
            <MaterialIcons name="person" size={18} color={colors.onPrimary} />
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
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
  title: { flexShrink: 1, fontFamily: fonts.manropeExtra, fontSize: 30, color: colors.primary },
  right: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  photo: { width: 32, height: 32, borderRadius: 16 },
  avatar: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: colors.action,
    alignItems: 'center', justifyContent: 'center',
  },
}));
