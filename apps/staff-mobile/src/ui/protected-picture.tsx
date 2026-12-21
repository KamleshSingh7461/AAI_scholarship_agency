import { useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { api, type Picture } from '@/lib/api';
import { ErrorState, Loader } from './components';
import { Text } from './text';
import { colors } from './theme';

/**
 * A picture from the server, kept in memory only: no file on the phone, no share or save. The viewer's name and the time
 * lie across it, so a photo taken of the screen shows who had it open. Gone when the screen closes.
 */
export function ProtectedPicture({ path, zoom, onPages }: { path: string; zoom: number; onPages?: (n: number) => void }) {
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const [src, setSrc] = useState<{ uri: string; ratio: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [openedAt] = useState(() => new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }));

  useEffect(() => {
    let gone = false;
    setSrc(null);
    setError(null);
    api<Picture>(path, { file: true })
      .then(({ uri, pages }) =>
        Image.getSize(
          uri,
          (w, h) => {
            if (gone) return;
            setSrc({ uri, ratio: w && h ? w / h : 1 });
            onPages?.(pages);
          },
          () => !gone && setError('This picture cannot be shown.'),
        ),
      )
      .catch((e: Error) => !gone && setError(e.message));
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, attempt]);

  if (error) return <ErrorState message={error} onRetry={() => setAttempt((x) => x + 1)} />;
  if (!src) return <Loader label="Opening" />;
  const w = Math.min(width, 900) * zoom;
  const h = w / src.ratio;
  const mark = `${user?.fullName ?? 'Staff'} · ${user?.phone.slice(-4) ?? ''} · ${openedAt}`;
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
      <ScrollView horizontal contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
        <View style={{ width: w, height: h, overflow: 'hidden' }}>
          <Image source={{ uri: src.uri }} style={{ width: w, height: h }} resizeMode="contain" accessibilityLabel="Document" />
          <View style={[StyleSheet.absoluteFill, { justifyContent: 'space-around', pointerEvents: 'none' }]}>
            {Array.from({ length: Math.max(3, Math.round(h / 150)) }, (_, i) => (
              <Text key={i} style={st.mark} numberOfLines={1}>
                {mark}
              </Text>
            ))}
          </View>
        </View>
      </ScrollView>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  mark: { alignSelf: 'center', fontSize: 15, fontWeight: '700', color: colors.ink, opacity: 0.28, transform: [{ rotate: '-18deg' }], textShadowColor: '#ffffff', textShadowRadius: 3 },
});
