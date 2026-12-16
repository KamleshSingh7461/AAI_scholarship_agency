import { StyleSheet, View } from 'react-native';
import type { MeResponse } from '@/lib/types';
import { Text } from '@/ui/text';
import { colors, fonts, space } from '@/ui/theme';

/** "Only 35% away from applying", worked out by the server (completeness.progress). */
export function ApplyProgress({ me }: { me: MeResponse }) {
  const { percent, remaining } = me.completeness.progress;
  if (me.profile.status === 'REJECTED') return null;
  const left = 100 - percent;
  const title = left === 0 ? 'You can apply for scholarships' : remaining.length === 0 ? 'All filled in. Submit to start applying' : percent === 0 ? 'A few steps and you can apply' : `You are only ${left}% away from applying`;
  return (
    <View style={st.wrap} accessibilityRole="progressbar" accessibilityLabel={title} accessibilityValue={{ min: 0, max: 100, now: percent }}>
      <View style={st.head}>
        <Text style={st.title}>{title}</Text>
        <Text style={st.percent}>{percent}%</Text>
      </View>
      <View style={st.track}>
        <View style={[st.fill, { width: `${percent}%` }]} />
      </View>
      {left > 0 && remaining.length ? <Text style={st.hint}>Still needed: {remaining.map((r) => r.label).join(', ')}</Text> : null}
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
