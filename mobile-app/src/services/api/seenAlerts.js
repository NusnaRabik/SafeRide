import * as SecureStore from 'expo-secure-store';

// Remembers which emergency-contact alerts this phone has already opened, so the same alert is
// not pushed in front of the person again every few seconds (or every time the app restarts).
const KEY = 'saferide_seen_alerts';
const KEEP = 50;
export const seenKey = (incidentId, notificationId) =>
  notificationId ? 'contact-' + notificationId + '-' + incidentId : String(incidentId);
let cache = null;

async function load() {
  if (cache) return cache;
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    cache = raw ? JSON.parse(raw) : [];
  } catch {
    cache = [];
  }
  return cache;
}

export async function hasSeen(id) {
  return (await load()).includes(String(id));
}

export async function markSeen(id) {
  const list = await load();
  if (list.includes(String(id))) return;
  cache = [...list, String(id)].slice(-KEEP);
  try {
    await SecureStore.setItemAsync(KEY, JSON.stringify(cache));
  } catch {
    /* the in-memory copy still prevents repeats this session */
  }
}
