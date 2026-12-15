import { api } from './apiClient';

// Used for the Home greeting ("Hi, Nusna"), so only the first name is returned.
export async function fetchCurrentUser() {
  try {
    const { user } = await api.get('/auth/me');
    return { name: (user.name || '').trim().split(/\s+/)[0] || '' };
  } catch {
    // A missing greeting should never break Home. (An expired login is handled by apiClient.)
    return { name: '' };
  }
}
