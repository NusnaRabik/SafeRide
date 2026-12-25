import React from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { fonts, radius, shadow, createThemedStyles, useAppTheme } from '../../constants/theme';

export default function FormInput({ label, icon, prefix, ...inputProps }) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.wrap}>
        <MaterialIcons name={icon} size={20} color={colors.onSurfaceVariant} style={styles.icon} />
        {prefix && <Text pointerEvents="none" style={styles.prefix}>{prefix}</Text>}
        <TextInput style={[styles.input, prefix && styles.prefixed]} placeholderTextColor={colors.outline} {...inputProps} />
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  label: { fontFamily: fonts.manropeSemi, fontSize: 12, color: colors.onSurfaceVariant, marginTop: 8, marginBottom: 4 },
  wrap: { justifyContent: 'center' },
  icon: { position: 'absolute', left: 14, zIndex: 1 },
  prefix: { position: 'absolute', left: 44, zIndex: 1, fontFamily: fonts.body, fontSize: 16, color: colors.onSurface },
  prefixed: { paddingLeft: 82 },
  input: {
    height: 52,
    paddingLeft: 44,
    paddingRight: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLowest,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.onSurface,
    ...shadow,
  },
}));
