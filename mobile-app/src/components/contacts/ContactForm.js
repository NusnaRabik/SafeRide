import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { fonts, spacing, radius, shadow, createThemedStyles, useAppTheme } from '../../constants/theme';
import FormInput from '../common/FormInput';
import { contactDigits, DEFAULT_PHONE_PREFIX } from '../../utils/phone';
import AppButton from '../common/AppButton';

export default function ContactForm({ form, onChange, isEditing, onCancel, onSave }) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <View style={styles.icon}>
            <MaterialIcons name="person-add" size={18} color={colors.onPrimaryFixed} />
          </View>
          <Text style={styles.title}>{isEditing ? 'Edit Emergency Contact' : 'New Emergency Contact'}</Text>
        </View>
        <TouchableOpacity style={styles.closeBtn} onPress={onCancel} accessibilityLabel="Close">
          <MaterialIcons name="close" size={20} color={colors.onSurfaceVariant} />
        </TouchableOpacity>
      </View>

      <FormInput
        label="Full Name"
        icon="badge"
        placeholder="Enter full name"
        value={form.name}
        onChangeText={(t) => onChange({ name: t })}
      />
      <FormInput
        label="Phone Number"
        icon="call"
        prefix={DEFAULT_PHONE_PREFIX.trim()}
        accessibilityLabel="Phone number, country code plus 94"
        placeholder="7X XXX XXXX"
        keyboardType="phone-pad"
        value={contactDigits(form.phone) ?? ''}
        onChangeText={(text) => {
          const digits = contactDigits(text);
          if (digits !== null) onChange({ phone: DEFAULT_PHONE_PREFIX + digits });
        }}
      />

      <View style={styles.actions}>
        <AppButton label="Cancel" variant="tonal" onPress={onCancel} style={{ flex: 1 }} />
        <AppButton label="Save Contact" icon="check" variant="primary" onPress={onSave} style={{ flex: 2 }} />
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceLowest, borderRadius: radius.xl, padding: spacing.lg,
    gap: 6, marginTop: 4, ...shadow, elevation: 4,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  icon: {
    width: 32, height: 32, borderRadius: radius.full,
    backgroundColor: colors.primaryFixed, alignItems: 'center', justifyContent: 'center',
  },
  title: { fontFamily: fonts.manropeSemi, fontSize: 18, color: colors.primary, flexShrink: 1 },
  closeBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 16 },
}));
