import { api } from './apiClient';

const DEFAULTS = { emergencyAlerts: true, rideNotifications: true };

export async function fetchSettings() {
  try {
    const { settings } = await api.get('/settings');
    return settings;
  } catch {
    return { ...DEFAULTS }; // show the defaults if the server is unreachable
  }
}

// Throws on failure so useSettings can undo the switch
export async function saveSetting(key, value) {
  const { settings } = await api.put('/settings', { [key]: value });
  return settings;
}
