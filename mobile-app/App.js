import React, { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { HankenGrotesk_400Regular, HankenGrotesk_500Medium } from '@expo-google-fonts/hanken-grotesk';

import RootNavigator from './src/navigation/RootNavigator';
import { restoreSession } from './src/services/api/authApi';
import { setUnauthorizedHandler } from './src/services/api/apiClient';
import useAccidentWatcher from './src/hooks/useAccidentWatcher';

// Lets code outside the screens (the login-expired handler, the accident watcher) navigate
const navigationRef = createNavigationContainerRef();

export default function App() {
  const [fontsLoaded] = useFonts({
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    HankenGrotesk_400Regular,
    HankenGrotesk_500Medium,
  });
  const [initialRoute, setInitialRoute] = useState(null);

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

  if (!fontsLoaded || !initialRoute) return null;

  return (
    <SafeAreaProvider>
      <NavigationContainer ref={navigationRef}>
        <StatusBar style="dark" />
        <RootNavigator initialRouteName={initialRoute} />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
