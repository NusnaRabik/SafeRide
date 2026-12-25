import { api } from './apiClient';
import { clearToken } from './tokenStorage';
import { unregisterPush } from './contactPush';

// The profile screens expect:
//   { id, name, email, phone: '77 123 4567', initials, verified, connected, accountType }
// The backend stores the phone as +94771234567 and may have no email, so it is translated here.

// +94771234567 -> "77 123 4567" (the form shows the +94 separately)
const formatPhone = (p) => {
  if (!p) return '';
  const m = /^\+94(\d{2})(\d{3})(\d{4})$/.exec(p);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : p;
};

const initialsOf = (name) =>
  (name || '')
    .split(' ')
    .filter(Boolean)
    .map((s) => s[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

const toApp = (u) => ({
  id: String(u.id),
  name: u.name,
  email: u.email || '',
  phone: formatPhone(u.phone),
  initials: initialsOf(u.name),
  // verified: false until email/phone verification exists. Set to true here ONLY if you
  // want the badge shown for the demo; the backend does not verify accounts yet.
  verified: u.verified,
  connected: u.connected, // true while the paired helmet has been heard from recently
  accountType: u.accountType,
});

export async function fetchProfile() {
  const { user } = await api.get('/profile');
  return toApp(user);
}

export async function updateProfile({ fullName, email, phone }) {
  const { user } = await api.put('/profile', {
    name: fullName,
    email: email && email.trim() ? email.trim() : null,
    phone: phone && phone.trim() ? phone.trim() : null,
  });
  return { ok: true, user: toApp(user) };
}

// JWTs are stateless, so signing out = forgetting the token on this phone
export async function logout() {
  await unregisterPush();
  await clearToken();
  return { ok: true };
}
