import { api } from './apiClient';

// The helmet linked to this account (the most recently paired one), or null.
// { id, deviceUid, name, batteryPercent, lastSeenAt, pairedAt, online }
export async function fetchHelmet() {
  const { devices } = await api.get('/devices');
  return devices[0] || null;
}

// Links a helmet to this account. pairingCode is only needed if the helmet label has one.
// Throws with a readable message: not found, already paired with someone else, wrong code...
export async function pairHelmet({ deviceUid, pairingCode }) {
  const { device } = await api.post('/devices/pair', { deviceUid, pairingCode: pairingCode || null });
  return device;
}

export async function unpairHelmet(id) {
  await api.delete(`/devices/${id}`);
}

// Can this phone reach the SafeRide server? Alerts need it, so Pre-Ride Check asks.
export async function checkServerReachable() {
  try {
    await api.get('/health', { auth: false });
    return true;
  } catch {
    return false;
  }
}
