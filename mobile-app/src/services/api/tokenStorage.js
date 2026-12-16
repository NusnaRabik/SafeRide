import * as SecureStore from 'expo-secure-store';

// Keeps the login token on the phone (encrypted by the OS keychain/keystore).
// A copy is kept in memory so API calls don't hit storage every time.
// On web, SecureStore is unavailable, so the token lives in memory only.
const KEY = 'saferide_token';
let cached = null;
let loaded = false;

export async function getToken() {
  if (loaded) return cached;
  try {
    cached = await SecureStore.getItemAsync(KEY);
  } catch {
    cached = null;
  }
  loaded = true;
  return cached;
}

export async function setToken(token) {
  cached = token;
  loaded = true;
  try {
    await SecureStore.setItemAsync(KEY, token);
  } catch {
    /* memory copy is enough for this session */
  }
}

export async function clearToken() {
  cached = null;
  loaded = true;
  try {
    await SecureStore.deleteItemAsync(KEY);
  } catch {
    /* nothing to delete */
  }
}
