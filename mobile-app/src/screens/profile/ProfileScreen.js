import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Button,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fonts, spacing, createThemedStyles, useAppTheme } from '../../constants/theme';
import { APP_VERSION, MENU_ITEMS } from '../../constants/profile';
import { useProfile } from '../../hooks/useProfile';
import ProfileHeaderCard from '../../components/profile/ProfileHeaderCard';
import MenuRow from '../../components/profile/MenuRow';
import { MaterialIcons } from '@expo/vector-icons';
import Toggle from '../../components/common/Toggle';
import LogoutButton from '../../components/profile/LogoutButton';
import ConfirmModal from '../../components/common/ConfirmModal';

export default function ProfileScreen({ navigation }) {
  const theme = useAppTheme();
  const styles = useStyles();
  const { user, loading, error, reload, signOut, loggingOut } = useProfile();
  const [logoutVisible, setLogoutVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await reload();
    } finally {
      setRefreshing(false);
    }
  }, [reload]);

  const handleItemPress = useCallback(
    (item) => {
      if (!item.route) return;
      navigation?.navigate(item.route);
    },
    [navigation]
  );

  const handleLogoutConfirm = useCallback(async () => {
    await signOut();
    setLogoutVisible(false);
    navigation?.reset({ index: 0, routes: [{ name: 'Welcome' }] }); // ← FIXED
  }, [signOut, navigation]);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <Text style={styles.title}>Profile</Text>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {loading && !user ? (
          <View style={styles.center}>
            <ActivityIndicator color={theme.colors.primary} />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Text style={styles.errorText}>
              {error.status === 0 ? 'Cannot reach the SafeRide server.' : 'Couldn’t load profile.'}
            </Text>
            <Button title="Retry" onPress={reload} disabled={loading} />
          </View>
        ) : (
          <>
            <ProfileHeaderCard user={user} />

            <View style={styles.menuCard}>
              {MENU_ITEMS.map((item) => (
                <MenuRow
                  key={item.key}
                  item={item}
                  onPress={() => handleItemPress(item)}
                />
              ))}
              <View style={styles.modeRow}>
                <View style={styles.modeIcon}>
                  <MaterialIcons name="dark-mode" size={24} color={theme.colors.primary} />
                </View>
                <Text style={styles.modeLabel}>Dark Mode</Text>
                <Toggle value={theme.dark} onValueChange={theme.setDarkMode} label="Dark Mode" />
              </View>
            </View>

            <View style={styles.logoutWrap}>
              <LogoutButton onPress={() => setLogoutVisible(true)} />
              <Text style={styles.version}>SafeRide • {APP_VERSION}</Text>
            </View>
          </>
        )}
      </ScrollView>

      <ConfirmModal
        visible={logoutVisible}
        icon="logout"
        title="Log Out"
        message="Are you sure you want to log out of SafeRide?"
        cancelLabel="Cancel"
        confirmLabel="Log Out"
        confirmStyle="danger"
        busy={loggingOut}
        onCancel={() => setLogoutVisible(false)}
        onConfirm={handleLogoutConfirm}
      />
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(theme => StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.surface },
  title: { color: theme.colors.primary, fontFamily: fonts.manropeExtra, fontSize: 30, margin: spacing.md },
  scrollContent: { padding: 16, gap: 16, paddingBottom: 96 },
  modeRow: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 16 },
  modeIcon: {
    width: 44, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center',
    backgroundColor: theme.colors.surfaceContainerLow,
  },
  modeLabel: { ...theme.typography.labelLg, color: theme.colors.onSurface, flex: 1 },
  menuCard: {
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: 16,
    overflow: 'hidden',
  },
  logoutWrap: { alignItems: 'center', gap: 16, marginTop: 4 },
  version: { ...theme.typography.labelSm, color: theme.colors.onSurfaceVariant, opacity: 0.6 },
  center: { padding: 40, alignItems: 'center' },
  errorText: { ...theme.typography.bodySm, color: theme.colors.error },
}));
