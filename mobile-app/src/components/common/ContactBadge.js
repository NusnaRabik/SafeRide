import React from 'react';
import { TouchableOpacity } from 'react-native';
import StatusPill from './StatusPill';

function contactBadge(count, loading, error) {
  if (loading) return { label: 'Checking', tone: 'warning' };
  if (error) return { label: 'Unavailable', tone: 'neutral' };
  if (!count) return { label: 'Add Contacts', tone: 'danger' };
  return { label: count === 1 ? '1 Contact' : `${count} Contacts`, tone: 'success', pulse: true };
}

export default function ContactBadge({ count, loading, error, onPress }) {
  const badge = contactBadge(count, loading, error);
  return (
    <TouchableOpacity onPress={onPress} accessibilityRole="button" accessibilityLabel={`Emergency contacts, ${badge.label}`}>
      <StatusPill {...badge} />
    </TouchableOpacity>
  );
}
