import { useState } from 'react';
import { View } from 'react-native';
import { addLetter, type Letter, type LetterFrom } from '@/lib/letter';
import { Button } from '@/ui/components';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

const FROM: [LetterFrom, string][] = [['pdf', 'PDF'], ['camera', 'Camera'], ['library', 'Photo']];

/** An official letter, if there is one. */
export function LetterField({ about, value, onChange }: { about: Parameters<typeof addLetter>[1]; value: Letter | null; onChange: (l: Letter | null) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState<LetterFrom | null>(null);
  const add = async (from: LetterFrom) => {
    setBusy(from);
    try {
      const l = await addLetter(from, about);
      if (l) onChange(l);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };
  return (
    <View style={{ gap: space.sm }}>
      <Text style={{ fontSize: 14, fontWeight: '700' }}>Your letter (optional)</Text>
      {value ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Text style={{ flex: 1, fontSize: 14.5, color: colors.slate600 }} numberOfLines={2}>
            {value.name} is attached
          </Text>
          <Button title="Remove" variant="ghost" onPress={() => onChange(null)} />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {FROM.map(([from, label]) => (
            <Button key={from} title={label} variant="secondary" style={{ flex: 1, paddingHorizontal: space.sm }} loading={busy === from} disabled={!!busy} onPress={() => void add(from)} />
          ))}
        </View>
      )}
    </View>
  );
}
