import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { INBOX } from '@/lib/chats';
import { Button } from '@/ui/components';
import { ProtectedPicture } from '@/ui/protected-picture';
import { colors, space } from '@/ui/theme';

/** A picture somebody sent on WhatsApp. It may be an ID, so it gets the same protection. */
export default function Picture() {
  const { chat, message } = useLocalSearchParams<{ chat: string; message: string }>();
  const insets = useSafeAreaInsets();
  const [zoom, setZoom] = useState(1);
  return (
    <View style={{ flex: 1, backgroundColor: colors.slate200 }}>
      <ProtectedPicture path={`${INBOX}/${chat}/media/${message}`} zoom={zoom} />
      <View style={{ padding: space.md, paddingBottom: insets.bottom + space.md, backgroundColor: colors.paper }}>
        <Button title={zoom === 1 ? 'Make it bigger' : zoom === 2 ? 'Even bigger' : 'Fit the screen'} variant="secondary" onPress={() => setZoom((z) => (z % 3) + 1)} />
      </View>
    </View>
  );
}
