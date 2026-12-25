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

// Only open Home after the server confirms the saved session.
export async function restoreSession() {
  try {
    if (!(await getToken())) return false;
    await api.get('/auth/me');
    return true;
  } catch {
    return false;
  }
}
