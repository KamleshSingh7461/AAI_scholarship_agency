import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DocumentPages } from '@/ui/document-pages';
import { ApiError, api } from '@/lib/api';
import { docLabel } from '@/lib/athletes';
import { Button } from '@/ui/components';
import { Chips } from '@/ui/chips';
import { Field } from '@/ui/field';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

const REASONS = ['Not readable', 'Expired', 'Name does not match', 'Wrong document', 'Page missing'];

/** One document, page by page, and the decision on exactly this file. */
export default function CheckDocument() {
  const p = useLocalSearchParams<{ id: string; row: string; file: string; type: string; status: string }>();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const decide = async (verificationStatus: 'VERIFIED' | 'REJECTED', remarks?: string) => {
    setBusy(true);
    try {
      await api(`/athletes/${p.id}/documents/${p.row}`, { method: 'PATCH', body: { verificationStatus, documentId: p.file, remarks } });
      toast(verificationStatus === 'VERIFIED' ? 'Document verified' : 'Document rejected');
      router.back();
    } catch (e) {
      toast((e as Error).message, 'error');
      // The athlete sent another file, or a colleague decided: show the profile as it is now
      if ((e as ApiError).code === 'STALE') router.back();
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.slate200 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={insets.top + 44}>
      <Stack.Screen options={{ title: docLabel(p.type) }} />
      <DocumentPages
        base={`/documents/${p.file}/pages`}
        footer={(opened) => reason === null ? (
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <Button title="Reject" variant="secondary" style={{ flex: 1 }} disabled={!opened} onPress={() => setReason('')} />
              <Button title={p.status === 'VERIFIED' ? 'Verified' : 'Verify'} style={{ flex: 1 }} loading={busy} disabled={!opened || p.status === 'VERIFIED'} onPress={() => void decide('VERIFIED')} />
            </View>
        ) : (
          <>
            <Chips value={REASONS.includes(reason) ? reason : null} onChange={setReason} options={REASONS.map((r) => ({ value: r, label: r }))} />
            <Field value={reason} onChangeText={setReason} maxLength={500} placeholder="Why? The athlete sees this." accessibilityLabel="Reason" />
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={() => setReason(null)} />
              <Button title="Reject" style={{ flex: 1 }} loading={busy} disabled={!reason.trim()} onPress={() => void decide('REJECTED', reason.trim())} />
            </View>
          </>
        )}
      />
    </KeyboardAvoidingView>
  );
}
