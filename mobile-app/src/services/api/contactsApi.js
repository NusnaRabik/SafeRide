import { api } from './apiClient';
import { PRIORITY } from '../../constants/priorities';

// The screens and useContacts expect:  { id: '12', name, phone: '+94 77 123 4567', priority: 'Primary' | 'Secondary' }
// The backend uses numbers (id 12, priority 1 = primary, 2+ = secondary) and +94771234567.
// All translation happens here, so the screens do not change.

const formatPhone = (p) => {
  const m = /^\+94(\d{2})(\d{3})(\d{4})$/.exec(p || '');
  return m ? `+94 ${m[1]} ${m[2]} ${m[3]}` : p;
};

const toApp = (c) => ({
  id: String(c.id),
  name: c.name,
  phone: formatPhone(c.phone),
  relationship: c.relationship || undefined,
  priority: c.priority === 1 ? PRIORITY.PRIMARY : PRIORITY.SECONDARY,
  hasApp: c.hasApp, // false = this person has no SafeRide account yet and cannot receive alerts
});

// Only send what was given, so partial updates (e.g. just the priority) work
const toBody = (data) => {
  const body = {};
  if (data.name !== undefined) body.name = data.name;
  if (data.phone !== undefined) body.phone = data.phone;
  if (data.relationship !== undefined) body.relationship = data.relationship || null;
  if (data.priority !== undefined) body.priority = data.priority === PRIORITY.PRIMARY ? 1 : 2;
  return body;
};

export async function fetchContacts() {
  const { contacts } = await api.get('/contacts');
  return contacts.map(toApp);
}

export async function createContact(data) {
  const { contact } = await api.post('/contacts', toBody(data));
  return toApp(contact);
}

export async function updateContact(id, data) {
  const { contact } = await api.put(`/contacts/${id}`, toBody(data));
  return toApp(contact);
}

export async function removeContact(id) {
  await api.delete(`/contacts/${id}`);
  return true;
}
