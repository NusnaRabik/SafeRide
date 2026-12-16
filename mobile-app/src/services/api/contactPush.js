import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { api } from './apiClient';
import { getToken } from './tokenStorage';

const KEY = 'saferide_push_registration';

export async function registerPush() {
  if (Platform.OS !== 'android' || Constants.executionEnvironment === 'storeClient') return;
  try {
    const session = await getToken();
    if (!session) return;
    const notifications = require('expo-notifications');
    await notifications.setNotificationChannelAsync('emergencies', {
      name: 'Emergency alerts', importance: notifications.AndroidImportance.MAX, sound: 'default',
    });
    if (!(await notifications.requestPermissionsAsync()).granted) return;
    const { data } = await notifications.getDevicePushTokenAsync();
    if (session !== await getToken()) return;
    const { token } = await api.post('/device-tokens/register', { fcmToken: data, platform: 'android' });
    await SecureStore.setItemAsync(KEY, String(token.id));
  } catch {
    console.warn('Android push unavailable. Keep SafeRide open for in-app alerts.');
  }
}

export async function unregisterPush() {
  if (Platform.OS !== 'android' || Constants.executionEnvironment === 'storeClient') return;
  try {
    const id = await SecureStore.getItemAsync(KEY);
    if (id) await api.delete('/device-tokens/' + id);
    await SecureStore.deleteItemAsync(KEY);
  } catch {
    console.warn('Could not remove the notification registration.');
  }
}
