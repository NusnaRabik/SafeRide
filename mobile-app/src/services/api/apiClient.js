import { Platform } from 'react-native';
import { getToken, clearToken } from './tokenStorage';

// Where the backend lives:
//  - Android emulator:   http://10.0.2.2:4000   (default on Android)
//  - iOS simulator/web:  http://localhost:4000  (default elsewhere)
//  - Real phone (Expo Go): set EXPO_PUBLIC_API_URL in mobile-app/.env to your PC's
//    Wi-Fi address, e.g. EXPO_PUBLIC_API_URL=http://192.168.1.10:4000  (then restart: npx expo start -c)
const DEFAULT_HOST = Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000';
export const API_URL = `${(process.env.EXPO_PUBLIC_API_URL || DEFAULT_HOST).replace(/\/+$/, '')}/api`;

const TIMEOUT_MS = 15000;

export class ApiError extends Error {
  constructor(message, status = 0, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status; // 0 = never reached the server
    this.details = details;
  }
}

// Called when the server says the saved login is no longer valid (expired, deleted account).
// App.js can register a handler that sends the user back to the Login screen.
let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn;
};

async function request(method, path, { body, auth = true } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const token = await getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (e) {
    throw new ApiError(
      e.name === 'AbortError'
        ? 'The server took too long to respond. Please try again.'
        : 'Cannot reach the server. Check your internet connection.'
    );
  } finally {
    clearTimeout(timer);
  }

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      /* non-JSON body */
    }
  }

  if (!res.ok) {
    const err = data && data.error ? data.error : {};
    const message = (err.details && err.details[0] && err.details[0].message) || err.message || `Request failed (${res.status})`;
    if (res.status === 401 && auth) {
      await clearToken();
      if (onUnauthorized) onUnauthorized();
    }
    throw new ApiError(message, res.status, err.details);
  }
  return data;
}

export const api = {
  delete: (path, opts) => request('DELETE', path, opts),
  get: (path, opts) => request('GET', path, opts),
  post: (path, body, opts) => request('POST', path, { ...opts, body: body === undefined ? {} : body }),
  put: (path, body, opts) => request('PUT', path, { ...opts, body }),
  patch: (path, body, opts) => request('PATCH', path, { ...opts, body }),
  delete: (path, opts) => request('DELETE', path, opts),
};
