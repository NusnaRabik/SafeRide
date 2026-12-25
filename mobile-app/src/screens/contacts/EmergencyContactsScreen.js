import React, { useState } from 'react';
import { ScrollView, KeyboardAvoidingView, Platform, Alert, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { spacing, createThemedStyles } from '../../constants/theme';
import { DEFAULT_PHONE_PREFIX, callNumber, contactDigits } from '../../utils/phone';
import useContacts from '../../hooks/useContacts';

import ScreenHeader from '../../components/common/ScreenHeader';
import InfoBanner from '../../components/common/InfoBanner';
import InfoNote from '../../components/common/InfoNote';
import AppButton from '../../components/common/AppButton';
import ContactCard from '../../components/contacts/ContactCard';
import ContactForm from '../../components/contacts/ContactForm';

const EMPTY_FORM = { name: '', phone: DEFAULT_PHONE_PREFIX };

export default function EmergencyContactsScreen({ navigation }) {
  const styles = useStyles();
  const { contacts, addContact, editContact, deleteContact } = useContacts();
  const [menuId, setMenuId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const updateForm = (patch) => setForm((f) => ({ ...f, ...patch }));

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (c) => {
    setMenuId(null);
    setEditingId(c.id);
    setForm({ name: c.name, phone: c.phone });
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const handleSave = async () => {
    const digits = contactDigits(form.phone);
    if (!form.name.trim() || digits?.length !== 9) {
      Alert.alert('Missing details', 'Enter a name and 9 digits after +94, without the initial 0.');
      return;
    }
    const data = { name: form.name.trim(), phone: DEFAULT_PHONE_PREFIX.trim() + digits };
    try {
      if (editingId) await editContact(editingId, data);
      else await addContact(data);
      closeForm();
    } catch (error) {
      Alert.alert('Could not save contact', error.message);
    }
  };

  const handleDelete = (id) => {
    setMenuId(null);
    Alert.alert('Delete contact', 'Remove this emergency contact?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteContact(id) },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader title="Emergency Contacts" onBack={() => navigation?.goBack()} />

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={() => setMenuId(null)}
        >
          <InfoBanner
            title={`Emergency contacts · ${contacts.length}/5`}
            text="After an accident warning, you have 20 seconds to confirm you’re safe. Otherwise all registered contacts are alerted together. SOS alerts them immediately."
          />

          {contacts.map((c) => (
            <ContactCard
              key={c.id}
              contact={c}
              menuOpen={menuId === c.id}
              onToggleMenu={() => setMenuId(menuId === c.id ? null : c.id)}
              onCall={() => callNumber(c.phone)}
              onEdit={() => openEdit(c)}
              onDelete={() => handleDelete(c.id)}
            />
          ))}

          {formOpen ? (
            <ContactForm
              form={form}
              onChange={updateForm}
              isEditing={!!editingId}
              onCancel={closeForm}
              onSave={handleSave}
            />
          ) : contacts.length < 5 && (
            <AppButton label="Add Contact" icon="add" variant="hero" onPress={openAdd} style={{ marginTop: 4 }} />
          )}

          <InfoNote
            title="HOW EMERGENCY ALERTS WORK"
            text="The first contact to acknowledge lets the others know anonymously. Only you can mark yourself safe."
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: 48, gap: spacing.sm },
}));
