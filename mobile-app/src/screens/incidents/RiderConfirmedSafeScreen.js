import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { fonts, createThemedStyles, useAppTheme } from '../../constants/theme';
import IncidentResultLayout from '../../components/incidents/IncidentResultLayout';
import useReturnTarget from '../../hooks/useReturnTarget';

export default function RiderConfirmedSafeScreen({ navigation }) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  const { returnLabel, returnIcon, goBack } = useReturnTarget(navigation);

  return (
    <IncidentResultLayout
      tone="safe"
      bannerText="SAFETY CONFIRMED"
      eyebrow="Safety confirmed by rider"
      title="Glad you’re OK!"
      description="You've confirmed that you're safe. The pending automatic emergency alert has been cancelled."
      ringIcon="check"
      ringLabel="YOU’RE SAFE"
      returnLabel={returnLabel}
      returnIcon={returnIcon}
      onReturn={goBack}
    >
      <View style={styles.card}>
        <MaterialIcons name="info-outline" size={20} color={colors.chevron} style={{ marginTop: 2 }} />
        <Text style={styles.cardText}>
          Your ride monitoring can continue. If you need emergency assistance later, you can use the SOS button.
        </Text>
      </View>
    </IncidentResultLayout>
  );
}

const useStyles = createThemedStyles(theme => StyleSheet.create({
  card: {
    flexDirection: 'row', gap: 12, backgroundColor: theme.colors.surfaceLowest, borderRadius: 16, borderWidth: 1,
    borderColor: theme.dark ? theme.colors.border : 'rgba(226,232,240,0.8)', padding: 16,
    shadowColor: theme.colors.primaryContainer, shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  cardText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 19, color: theme.dark ? theme.colors.onSurfaceVariant : '#475569' },
}));
