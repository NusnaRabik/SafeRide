import { useCallback, useEffect, useState } from 'react';
import * as api from '../services/api/contactsApi';

export default function useContacts() {
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // silent = refresh in the background without showing the loading state
  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const data = await api.fetchContacts();
      setContacts(data);
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Call when a screen comes back into view so it sees contacts added elsewhere
  const reload = useCallback(() => load({ silent: true }), [load]);

  const addContact = async (data) => {
    const created = await api.createContact(data);
    setContacts((prev) => [...prev, created]);
  };

  const editContact = async (id, data) => {
    const updated = await api.updateContact(id, data);
    setContacts((prev) => prev.map((c) => (c.id === id ? updated : c)));
  };

  const deleteContact = async (id) => {
    await api.removeContact(id);
    setContacts((prev) => prev.filter((c) => c.id !== id));
  };

  return { contacts, loading, error, reload, addContact, editContact, deleteContact };
}
