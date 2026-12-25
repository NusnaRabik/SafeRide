import React, { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, createNavigationContainerRef, DefaultTheme, DarkTheme } from '@react-navigation/native';
import * as SecureStore from 'expo-secure-store';
import { ThemeContext, darkTheme, theme } from './src/constants/theme';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { HankenGrotesk_400Regular, HankenGrotesk_500Medium } from '@expo-google-fonts/hanken-grotesk';

import RootNavigator from './src/navigation/RootNavigator';
import { restoreSession } from './src/services/api/authApi';
import { setUnauthorizedHandler } from './src/services/api/apiClient';
import useAccidentWatcher from './src/hooks/useAccidentWatcher';

// Lets code outside the screens (the login-expired handler, the accident watcher) navigate
const navigationRef = createNavigationContainerRef();
const modeKey = 'saferide_dark_mode';
const navigationDark = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: darkTheme.colors.background,
    card: darkTheme.colors.surfaceLowest,
    text: darkTheme.colors.onSurface,
    primary: darkTheme.colors.primaryContainer,
    border: darkTheme.colors.border,
  },
};

export default function App() {
  const [fontsLoaded] = useFonts({
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    HankenGrotesk_400Regular,
    HankenGrotesk_500Medium,
  });
  const [initialRoute, setInitialRoute] = useState(null);
  const [dark, setDark] = useState(null);
  useEffect(() => {
    SecureStore.getItemAsync(modeKey).then(value => setDark(value === '1')).catch(() => setDark(false));
  }, []);
  const appearance = React.useMemo(() => ({
    ...(dark ? darkTheme : theme),
    setDarkMode(enabled) {
      setDark(enabled);
      SecureStore.setItemAsync(modeKey, enabled ? '1' : '0').catch(() => {});
    },
  }), [dark]);

  useEffect(() => {
    // If the server says the saved login is no longer valid, go back to the start
    setUnauthorizedHandler(() => {
      if (navigationRef.isReady()) navigationRef.reset({ index: 0, routes: [{ name: 'Welcome' }] });
    });

    // Already logged in from last time? Skip the Welcome/Login screens.
    let active = true;
    restoreSession().then((ok) => active && setInitialRoute(ok ? 'Main' : 'Welcome'));
    return () => {
      active = false;
    };
  }, []);

  // Opens the "Are you OK?" screen when the helmet reports an accident
  useAccidentWatcher(navigationRef);

  if (!fontsLoaded || !initialRoute || dark === null) return null;

  return (
    <SafeAreaProvider>
      <ThemeContext.Provider value={appearance}>
        <NavigationContainer ref={navigationRef} theme={dark ? navigationDark : DefaultTheme}>
          <StatusBar style={dark ? 'light' : 'dark'} />
          <RootNavigator initialRouteName={initialRoute} />
        </NavigationContainer>
      </ThemeContext.Provider>
    </SafeAreaProvider>
  );
}
