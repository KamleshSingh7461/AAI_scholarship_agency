import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { api } from '@/lib/api';
import { useAthlete } from '@/lib/athlete-context';
import { Text } from './text';
import { colors, fonts } from './theme';

/** Signed photo links last a while on the server; reuse one per document for 10 minutes across every avatar. */
const cache = new Map<string, { url: string; at: number }>();
const TTL = 10 * 60 * 1000;

/** The signed URL of the athlete's profile photo, or null while loading / when there is none. */
export function usePhotoUrl(documentId: string | null | undefined) {
  const hit = documentId ? cache.get(documentId) : undefined;
  const [url, setUrl] = useState<string | null>(hit && Date.now() - hit.at < TTL ? hit.url : null);
  useEffect(() => {
    if (!documentId) {
      setUrl(null);
      return;
    }
    const c = cache.get(documentId);
    if (c && Date.now() - c.at < TTL) {
      setUrl(c.url);
      return;
    }
    let live = true;
    api<{ url: string }>(`/documents/${documentId}/url`, { query: { inline: '1' } })
      .then((r) => {
        cache.set(documentId, { url: r.url, at: Date.now() });
        if (live) setUrl(r.url);
      })
      .catch(() => live && setUrl(null));
    return () => {
      live = false;
    };
  }, [documentId]);
  return url;
}

/**
 * The logged-in athlete's face: their profile photo when uploaded, otherwise their initials, otherwise a person icon.
 * Used in the Home bar, the tab headers and the profile screen.
 */
export function Avatar({
  size = 40,
  ring,
  style,
  photoId,
  names,
}: {
  size?: number;
  ring?: string;
  style?: StyleProp<ViewStyle>;
  /** Override the shared profile (e.g. a screen that has just reloaded it). */
  photoId?: string | null;
  names?: (string | null)[];
}) {
  const { me } = useAthlete();
  const p = me?.profile;
  const url = usePhotoUrl(photoId !== undefined ? photoId : p?.profilePhotoDocumentId);
  const initials = (names ?? [p?.firstName ?? null, p?.lastName ?? null])
    .filter(Boolean)
    .map((n) => n!.trim()[0]?.toUpperCase())
    .join('')
    .slice(0, 2);
  const box = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={[st.box, box, ring ? { borderWidth: Math.max(2, size / 20), borderColor: ring } : null, style]}>
      {url ? (
        <Image source={url} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} accessibilityIgnoresInvertColors />
      ) : initials ? (
        <Text style={[st.initials, { fontSize: size * 0.38 }]}>{initials}</Text>
      ) : (
        <Ionicons name="person" size={size * 0.5} color={colors.chalk} />
      )}
    </View>
  );
}

const st = StyleSheet.create({
  box: { backgroundColor: colors.brand600, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  initials: { fontFamily: fonts.extrabold, color: colors.chalk },
});
