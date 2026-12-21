import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './text';
import { colors, radius, space } from './theme';

/** One choice out of a few, in a row that scrolls sideways; in a form they wrap, so that none is hidden. */
export function Chips<T extends string>({ options, value, onChange, wrap }: { wrap?: boolean; options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void }) {
  const chips = options.map((o) => {
    const on = o.value === value;
    return (
      <Pressable key={o.value} onPress={() => onChange(o.value)} style={[st.chip, on && st.on]} accessibilityRole="button" accessibilityState={{ selected: on }}>
        <Text style={{ fontSize: 14, fontWeight: '700', color: on ? colors.chalk : colors.ink }}>{o.label}</Text>
      </Pressable>
    );
  });
  if (wrap) return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>{chips}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space.sm }} keyboardShouldPersistTaps="handled">
      {chips}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: space.md, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.chalk },
  on: { backgroundColor: colors.ink, borderColor: colors.ink },
});
