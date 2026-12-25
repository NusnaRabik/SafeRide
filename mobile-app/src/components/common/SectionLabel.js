import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { fonts, createThemedStyles } from '../../constants/theme';

export default function SectionLabel({ children }) {
  const styles = useStyles();
  return <Text style={styles.label}>{String(children).toUpperCase()}</Text>;
}

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  label: {
    fontFamily: fonts.manropeSemi, fontSize: 12, letterSpacing: 0.5,
    color: colors.onSurfaceVariant, paddingHorizontal: 4,
  },
}));