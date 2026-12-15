import React from 'react';
import { Button, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../../constants/theme';

export default function EditProfileScreen({ navigation }) {
  return (
    <SafeAreaView style={{ flex: 1, padding: 24, gap: 16, backgroundColor: colors.background }}>
      <Text accessibilityRole="header" style={{ fontSize: 24, fontWeight: '700', color: colors.primary }}>
        Edit profile
      </Text>
      <Text>Profile editing is currently unavailable.</Text>
      <Button title="Go back" color={colors.primary} onPress={() => navigation.goBack()} />
    </SafeAreaView>
  );
}
