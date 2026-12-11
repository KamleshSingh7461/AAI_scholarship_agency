import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/ui/components';
import { f, TextField } from '@/ui/form';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

export interface PayerName {
  firstName: string;
  lastName: string;
}

type Ask = (resolve: (n: PayerName | null) => void) => void;
let opener: Ask | null = null;

/**
 * Asks the athlete for their name before a payment (for the receipt, the GST invoice and the profile).
 * Resolves to null when they close the sheet. Needs <NamePromptHost /> (it is in the root layout).
 */
export function askForName(): Promise<PayerName | null> {
  return new Promise((resolve) => (opener ? opener(resolve) : resolve(null)));
}

export function NamePromptHost() {
  const insets = useSafeAreaInsets();
  const [pending, setPending] = useState<((n: PayerName | null) => void) | null>(null);
  const [firstName, setFirst] = useState('');
  const [lastName, setLast] = useState('');
  useEffect(() => {
    opener = (resolve) => {
      setFirst('');
      setLast('');
      setPending(() => resolve);
    };
    return () => {
      opener = null;
    };
  }, []);
  const done = (n: PayerName | null) => {
    pending?.(n);
    setPending(null);
  };
  const ok = firstName.trim().length > 0 && lastName.trim().length > 0;
  const submit = () => ok && done({ firstName: firstName.trim(), lastName: lastName.trim() });
  return (
    <Modal visible={!!pending} transparent animationType="slide" onRequestClose={() => done(null)}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={f.backdrop} onPress={() => done(null)} accessibilityLabel="Close" />
        <View style={[f.sheet, { paddingBottom: insets.bottom + space.md, gap: space.md }]}>
          <Text style={f.sheetTitle}>Your name</Text>
          <Text style={st.body}>This name goes on your receipt, your GST invoice and your profile. Write it as on your ID.</Text>
          <TextField label="First name" required value={firstName} onChangeText={setFirst} autoFocus autoComplete="name-given" textContentType="givenName" maxLength={60} returnKeyType="next" />
          <TextField label="Last name" required value={lastName} onChangeText={setLast} autoComplete="name-family" textContentType="familyName" maxLength={60} returnKeyType="done" onSubmitEditing={submit} />
          <Button title="Continue to payment" icon="card-outline" onPress={submit} disabled={!ok} />
          <Pressable onPress={() => done(null)} style={f.cancel} accessibilityRole="button">
            <Text style={f.cancelText}>Cancel</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const st = StyleSheet.create({
  body: { fontSize: 14.5, lineHeight: 21, color: colors.slate600 },
});
