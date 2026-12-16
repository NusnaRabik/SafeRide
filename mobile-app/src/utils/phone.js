import { Linking } from 'react-native';

export const DEFAULT_PHONE_PREFIX = '+94 ';

// Keep the country code outside the editable text. Reject an overlong paste
// rather than silently saving a different emergency contact.
export function contactDigits(value) {
  const compact = value.replace(/[\s()-]/g, '');
  const digits = compact.replace(/^(?:\+94|0094|0)/, '');
  return /^(?:[1-9]\d{0,8})?$/.test(digits) ? digits : null;
}

export const callNumber = (phone) => Linking.openURL(`tel:${phone.replace(/\s/g, '')}`);

// Very light check: enough digits after stripping spaces/symbols
export const isValidPhone = (phone) => phone.replace(/\D/g, '').length >= 9;
