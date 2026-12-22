import { StyleSheet, View } from 'react-native';
import type { MeResponse } from '@/lib/types';
import { Text } from '@/ui/text';
import { colors, fonts, space } from '@/ui/theme';

/** Before the short form: what is left before applying. After it: how complete the profile our team checks is. */
export function ApplyProgress({ me }: { me: MeResponse }) {
  const { progress, apply, isMinor } = me.completeness;
  if (me.profile.status === 'REJECTED') return null;
  const total = isMinor ? 8 : 7;
  const percent = apply.ready ? progress.percent : Math.round(((total - apply.remaining.length) / total) * 100);
  const remaining = apply.ready ? progress.remaining : apply.remaining;
  const title = !apply.ready
    ? `${remaining.length} quick answer${remaining.length === 1 ? '' : 's'} and you can apply`
    : percent === 100
      ? 'Your profile is complete'
      : remaining.length === 0
        ? 'All filled in. Submit it for checking'
        : 'You can apply now';
  return (
    <View style={st.wrap} accessibilityRole="progressbar" accessibilityLabel={title} accessibilityValue={{ min: 0, max: 100, now: percent }}>
      <View style={st.head}>
        <Text style={st.title}>{title}</Text>
        <Text style={st.percent}>{percent}%</Text>
      </View>
      <View style={st.track}>
        <View style={[st.fill, { width: `${percent}%` }]} />
      </View>
      {remaining.length ? <Text style={st.hint}>{apply.ready ? 'Needed before a university gets your details: ' : 'Still needed: '}{remaining.map((r) => r.label).join(', ')}</Text> : null}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { alignSelf: 'stretch', backgroundColor: colors.paper, borderRadius: 12, padding: space.md },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md },
  title: { flex: 1, fontSize: 15, lineHeight: 20, fontFamily: fonts.bold, color: colors.ink },
  percent: { fontSize: 15, fontFamily: fonts.extrabold, color: colors.brand600 },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.slate100, marginTop: space.sm, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5, backgroundColor: colors.accent600 },
  hint: { fontSize: 12, lineHeight: 17, color: colors.slate600, marginTop: 6 },
});
