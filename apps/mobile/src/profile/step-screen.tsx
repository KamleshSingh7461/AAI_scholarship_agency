import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Notice } from '@/ui/components';
import { colors, space } from '@/ui/theme';

/** Layout for one sign-up step: scrolling form, read-only notice when locked, error, and a sticky save button. */
export function StepScreen({
  title,
  locked,
  error,
  saving,
  onSave,
  saveLabel = 'Save',
  children,
}: {
  title: string;
  locked: boolean;
  error?: string | null;
  saving?: boolean;
  onSave?: () => void;
  saveLabel?: string;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <Stack.Screen options={{ title }} />
      <ScrollView contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled">
        {locked ? (
          <Notice tone="blue" title="Your profile has been submitted">
            It is locked while our team reviews it, so you can only view it here. Contact support if something needs to change.
          </Notice>
        ) : null}
        {children}
      </ScrollView>
      {!locked && onSave ? (
        <View style={[st.footer, { paddingBottom: insets.bottom + space.md }]}>
          {/* Above the button, so it is seen wherever the form is scrolled to. */}
          {error ? <Notice tone="red" title={error} /> : null}
          <Button title={saveLabel} onPress={onSave} loading={saving} />
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  footer: { gap: space.md, paddingHorizontal: space.lg, paddingTop: space.md, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.slate200 },
});
