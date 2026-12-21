import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { INBOX } from '@/lib/chats';
import { DocumentPages } from '@/ui/document-pages';
import { colors } from '@/ui/theme';

/** A stored document (`doc`), or a file somebody sent on WhatsApp (`chat` and `message`), to read only. */
export default function FileScreen() {
  const p = useLocalSearchParams<{ doc?: string; chat?: string; message?: string; title?: string }>();
  return (
    <View style={{ flex: 1, backgroundColor: colors.slate200 }}>
      <Stack.Screen options={{ title: p.title || 'Document' }} />
      <DocumentPages base={p.doc ? `/documents/${p.doc}/pages` : `${INBOX}/${p.chat}/media/${p.message}/pages`} />
    </View>
  );
}
