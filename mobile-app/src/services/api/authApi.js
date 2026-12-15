import { api } from './apiClient';
import { getToken, setToken, clearToken } from './tokenStorage';

// Same function names and arguments the useLogin / useRegister hooks already use.

// identifier = email OR mobile number
export async function login({ identifier, password }) {
  const { token, user } = await api.post('/auth/login', { identifier, password }, { auth: false });
  await setToken(token);
  return user;
}

export async function register({ fullName, identifier, password }) {
  const { token, user } = await api.post(
    '/auth/register',
    { name: fullName, identifier, password },
    { auth: false }
  );
  await setToken(token);
  return user;
}

// Call this from profileApi.logout() so signing out forgets the token
export async function logout() {
  await clearToken();
}

// App start: is the saved login still good? true = go straight to Home.
// No connection counts as good (the rider can still use the app); an expired or deleted login does not.
export async function restoreSession() {
  const token = await getToken();
  if (!token) return false;
  try {
    await api.get('/auth/me');
    return true;
  } catch (e) {
    return e.status === 0;
  }
}
