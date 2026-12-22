import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ADMIN_FEE } from '@/lib/company';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, fonts, space } from '@/ui/theme';
import { haptic } from '@/ui/toast';

const FEES = [100000, 200000, 300000, 500000];
const SHARES = [50, 75, 100];
const YEARS = 4;

const lakh = (n: number) => {
  const l = n / 100000;
  return `₹${l % 1 ? l.toFixed(1) : l}L`;
};

/**
 * "What could a scholarship save you?": pick your yearly college fees and a scholarship share, see the saving over a
 * 4-year degree and our admin fee on it. An example, not an offer: each university sets its own scholarship.
 */
export function SavingsCalculator({ onApply }: { onApply: () => void }) {
  const [fee, setFee] = useState(FEES[1]);
  const [share, setShare] = useState(100);
  const saved = ((fee * share) / 100) * YEARS;
  const ours = Math.round(saved * (ADMIN_FEE.percent / 100) * (1 + ADMIN_FEE.gstPercent / 100));
  return (
    <LinearGradient colors={[colors.ink, '#2a1416']} style={st.card}>
      <Eyebrow color={colors.gold}>Scholarship calculator</Eyebrow>
      <Text style={st.title}>What could a scholarship save your family?</Text>

      <Text style={st.label}>College fees a year</Text>
      <View style={st.row}>
        {FEES.map((f) => (
          <Chip key={f} on={fee === f} label={lakh(f)} onPress={() => setFee(f)} />
        ))}
      </View>
      <Text style={st.label}>Scholarship</Text>
      <View style={st.row}>
        {SHARES.map((s) => (
          <Chip key={s} on={share === s} label={`${s}%`} onPress={() => setShare(s)} />
        ))}
      </View>

      <View style={st.result}>
        <View style={{ flex: 1 }}>
          <Text style={st.resultLabel}>{`Saved over a ${YEARS}-year degree`}</Text>
          <Display size={44} color={colors.gold}>
            {`₹${(saved / 100000).toLocaleString('en-IN', { maximumFractionDigits: 1 })} lakh`}
          </Display>
        </View>
        <Ionicons name="trending-down" size={34} color={colors.accent300} />
      </View>
      <Text style={st.small}>
        {`Our admin fee on that: about ₹${ours.toLocaleString('en-IN')} (${ADMIN_FEE.percent}% + GST), paid once, only if a university approves you. Applying is free. An example: each university sets its own scholarship.`}
      </Text>

      <Pressable onPress={onApply} style={({ pressed }) => [st.cta, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        <Text style={st.ctaText}>Apply to a university, free</Text>
        <Ionicons name="arrow-forward" size={16} color={colors.ink} />
      </Pressable>
    </LinearGradient>
  );
}

function Chip({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => (haptic('select'), onPress())}
      style={[st.chip, on && st.chipOn]}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      <Text style={[st.chipText, on && { color: colors.ink }]}>{label}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  card: { borderRadius: 22, padding: space.lg, gap: space.sm },
  title: { fontSize: 21, fontFamily: fonts.extrabold, color: colors.chalk, lineHeight: 26, marginBottom: space.xs },
  label: { fontSize: 12, fontFamily: fonts.bold, color: colors.onInkMuted, marginTop: space.xs, letterSpacing: 0.4 },
  row: { flexDirection: 'row', gap: 6 },
  chip: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(243,239,230,0.25)' },
  chipOn: { backgroundColor: colors.gold, borderColor: colors.gold },
  chipText: { fontSize: 14, fontFamily: fonts.extrabold, color: colors.chalk },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: space.md,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(243,239,230,0.2)',
  },
  resultLabel: { fontSize: 12.5, fontFamily: fonts.bold, color: colors.onInkMuted },
  small: { fontSize: 12, color: colors.onInkMuted, lineHeight: 17 },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.gold,
    borderRadius: 999,
    paddingVertical: 13,
    marginTop: space.sm,
  },
  ctaText: { fontSize: 15, fontFamily: fonts.extrabold, color: colors.ink },
});
