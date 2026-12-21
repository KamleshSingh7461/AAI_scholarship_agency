import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { addPhoto, mediaUrl } from '@/lib/photo';
import { Button } from './components';
import { Chips } from './chips';
import { Text } from './text';
import { colors, radius, space } from './theme';
import { useToast } from './toast';

const Label = ({ label, hint }: { label: string; hint?: string }) => (
  <View style={{ gap: 2 }}>
    <Text style={{ fontSize: 14, fontWeight: '700' }}>{label}</Text>
    {hint ? <Text style={{ fontSize: 13, color: colors.slate500, lineHeight: 18 }}>{hint}</Text> : null}
  </View>
);

/** One of a few, with a label. */
export function Choice<T extends string>({ label, ...props }: { label: string; options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Label label={label} />
      <Chips wrap {...props} />
    </View>
  );
}

/** Any number out of a long list. Shows what is ticked; the list opens on demand. */
export function MultiChoice({ label, hint, options, value, onChange }: { label: string; hint?: string; options: readonly string[]; value: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const shown = open ? [...new Set([...options, ...value])] : value;
  return (
    <View style={{ gap: space.sm }}>
      <Label label={label} hint={hint} />
      {shown.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {shown.map((o) => {
            const on = value.includes(o);
            return (
              <Pressable key={o} onPress={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])} style={[st.chip, on && st.on]} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: on ? colors.chalk : colors.ink }}>{o}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <Button title={open ? 'Done' : value.length ? 'Change' : 'Choose'} variant="secondary" onPress={() => setOpen(!open)} />
    </View>
  );
}

/** Photos for the public page, from the camera or the phone's pictures. */
export function Photos({ label, hint, value, max, onChange }: { label: string; hint?: string; value: string[]; max: number; onChange: (v: string[]) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState<'camera' | 'library' | null>(null);
  const add = async (from: 'camera' | 'library') => {
    setBusy(from);
    try {
      const url = await addPhoto(from);
      if (url) onChange(max === 1 ? [url] : [...value, url]);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };
  return (
    <View style={{ gap: space.sm }}>
      <Label label={label} hint={hint} />
      {value.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {value.map((u) => (
            <View key={u} style={{ gap: 4 }}>
              <Picture url={u} label={label} />
              <Pressable onPress={() => onChange(value.filter((x) => x !== u))} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove: ${label}`}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.brand700, textAlign: 'center', paddingVertical: 6 }}>Remove</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {max === 1 || value.length < max ? (
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button title="Take a photo" variant="secondary" style={{ flex: 1 }} loading={busy === 'camera'} disabled={!!busy} onPress={() => void add('camera')} />
          <Button title="Choose a photo" variant="secondary" style={{ flex: 1 }} loading={busy === 'library'} disabled={!!busy} onPress={() => void add('library')} />
        </View>
      ) : null}
    </View>
  );
}

export const Picture = ({ url, label }: { url: string; label: string }) => <Image source={{ uri: mediaUrl(url) }} style={st.picture} contentFit="contain" accessibilityLabel={label} />;

const st = StyleSheet.create({
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: space.md, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.chalk },
  on: { backgroundColor: colors.ink, borderColor: colors.ink },
  picture: { width: 104, height: 78, borderRadius: radius.sm, backgroundColor: colors.slate100 },
});
