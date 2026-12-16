import { api } from './apiClient';

// Home uses the ID for the saved photo and the first name for the greeting.
export async function fetchCurrentUser() {
  try {
    const { user } = await api.get('/auth/me');
    return { id: user.id, name: (user.name || '').trim().split(/\s+/)[0] || '' };
  } catch {
    // A missing greeting should never break Home. (An expired login is handled by apiClient.)
    return { name: '' };
  }
}
