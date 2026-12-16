import { api } from './apiClient';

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
  hasApp: c.hasApp, // false = this person has no SafeRide account yet and cannot receive alerts
});

const toBody = (data) => {
  const body = {};
  if (data.name !== undefined) body.name = data.name;
  if (data.phone !== undefined) body.phone = data.phone;
  if (data.relationship !== undefined) body.relationship = data.relationship || null;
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
