import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Display, Eyebrow, Text } from './text';
import { colors, space } from './theme';

/**
 * Large branded header for the Scholarships, Universities and My scholarship tabs: a mono eyebrow, a condensed
 * uppercase title with a short red rule (same voice as the Home sections), an optional one-line lead, and a help button.
 */
export function TabHeader({ eyebrow, title, lead }: { eyebrow: string; title: string; lead?: string }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <View style={[st.wrap, { paddingTop: insets.top + space.md }]}>
      <View style={st.row}>
        <View style={{ flex: 1 }}>
          <Eyebrow color={colors.brand600}>{eyebrow}</Eyebrow>
          <Display size={34} style={st.title} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
            {title}
          </Display>
        </View>
        <Pressable
          onPress={() => router.push('/contact')}
          style={({ pressed }) => [st.help, pressed && { opacity: 0.6 }]}
          accessibilityRole="button"
          accessibilityLabel="Help"
          hitSlop={8}
        >
          <Ionicons name="help-circle-outline" size={22} color={colors.ink} />
        </Pressable>
      </View>
      <View style={st.rule} />
      {lead ? <Text style={st.lead}>{lead}</Text> : null}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { backgroundColor: colors.paper, paddingHorizontal: space.lg, paddingBottom: space.md },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  title: { marginTop: 4 },
  help: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.chalk,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  rule: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.brand600, marginTop: space.sm },
  lead: { marginTop: space.sm, fontSize: 14, lineHeight: 20, color: colors.slate600 },
});
