import React, { useEffect, useState } from 'react';
import {
  Modal, View, Text, TextInput, Pressable, KeyboardAvoidingView, Platform, ActivityIndicator, StyleSheet,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { fonts, spacing, radius, shadow, createThemedStyles, useAppTheme } from '../../constants/theme';

// Asks for the helmet ID (and the pairing code, if the label has one).
// onSubmit({ deviceUid, pairingCode }) should return a promise that throws a readable error on failure.
export default function PairHelmetModal({ visible, onClose, onSubmit }) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  const [deviceUid, setDeviceUid] = useState('');
  const [pairingCode, setPairingCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (visible) {
      setError('');
      setBusy(false);
    }
  }, [visible]);

  const submit = async () => {
    if (busy) return;
    if (!deviceUid.trim()) {
      setError('Enter the helmet ID printed on your helmet.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSubmit({ deviceUid: deviceUid.trim(), pairingCode: pairingCode.trim() });
      setDeviceUid('');
      setPairingCode('');
      onClose();
    } catch (e) {
      setError((e && e.message) || 'Could not pair the helmet. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={styles.card}>
          <View style={styles.iconBox}>
            <MaterialIcons name="sports-motorsports" size={28} color={colors.primary} />
          </View>
          <Text style={styles.title}>Pair your helmet</Text>
          <Text style={styles.text}>Enter the helmet ID printed on your SafeRide helmet.</Text>

          <Text style={styles.label}>HELMET ID</Text>
          <TextInput
            style={styles.input}
            value={deviceUid}
            onChangeText={setDeviceUid}
            placeholder="e.g. SR-0001"
            placeholderTextColor={colors.outline}
            autoCapitalize="characters"
            autoCorrect={false}
            returnKeyType="next"
            editable={!busy}
          />

          <Text style={styles.label}>PAIRING CODE (IF ON THE LABEL)</Text>
          <TextInput
            style={styles.input}
            value={pairingCode}
            onChangeText={setPairingCode}
            placeholder="Optional"
            placeholderTextColor={colors.outline}
            autoCapitalize="characters"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={submit}
            editable={!busy}
          />

          {!!error && <Text style={styles.error}>{error}</Text>}

          <View style={styles.actions}>
            <Pressable style={[styles.btn, styles.cancel]} onPress={onClose} disabled={busy}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable style={[styles.btn, styles.primary, busy && { opacity: 0.7 }]} onPress={submit} disabled={busy}>
              {busy ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.primaryText}>Pair helmet</Text>}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ colors }) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(4,27,60,0.5)', justifyContent: 'center', padding: spacing.lg },
  card: { backgroundColor: colors.surfaceLowest, borderRadius: radius.xl, padding: spacing.lg, gap: 6, ...shadow, elevation: 8 },
  iconBox: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: colors.surfaceContainer,
    alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 4,
  },
  title: { fontFamily: fonts.manropeBold, fontSize: 20, color: colors.primary, textAlign: 'center' },
  text: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.onSurfaceVariant, textAlign: 'center', marginBottom: spacing.xs },
  label: { fontFamily: fonts.manropeBold, fontSize: 11, letterSpacing: 0.8, color: colors.onSurfaceVariant, marginTop: spacing.xs },
  input: {
    height: 48, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.outlineVariant,
    paddingHorizontal: spacing.sm, fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.onSurface,
    backgroundColor: colors.surfaceLow,
  },
  error: { fontFamily: fonts.manropeSemi, fontSize: 13, lineHeight: 18, color: colors.error, marginTop: 4 },
  actions: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.sm },
  btn: { flex: 1, height: 48, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  cancel: { backgroundColor: colors.surfaceContainerHigh },
  cancelText: { fontFamily: fonts.manropeBold, fontSize: 15, color: colors.onSurfaceVariant },
  primary: { backgroundColor: colors.action },
  primaryText: { fontFamily: fonts.manropeBold, fontSize: 15, color: colors.onPrimary },
}));
