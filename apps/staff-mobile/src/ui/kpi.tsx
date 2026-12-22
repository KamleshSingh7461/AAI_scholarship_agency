import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { WorkAlert } from '@/lib/kpis';
import { Text } from './text';
import { colors, fonts, radius, space, tones } from './theme';

export interface Tile {
  label: string;
  /** undefined: not loaded yet */
  value: string | number | undefined;
  sub?: string;
  /** Late: the number gets a warning sign, never colour alone */
  bad?: boolean;
  onPress?: () => void;
}

/** Figures, two in a row. */
export function Tiles({ items }: { items: Tile[] }) {
  return (
    <View style={st.tiles}>
      {items.map((t) => (
        <Pressable
          key={t.label}
          disabled={!t.onPress}
          onPress={t.onPress}
          accessible
          accessibilityRole={t.onPress ? 'button' : undefined}
          accessibilityLabel={[t.label, t.value ?? 'loading', t.sub].filter((x) => x !== undefined).join(', ')}
          style={({ pressed }) => [st.tile, pressed && { backgroundColor: colors.slate100 }]}
        >
          <Text style={st.label}>{t.label}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={st.value} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}>
              {t.value ?? '–'}
            </Text>
            {t.bad ? <Ionicons name="alert-circle" size={19} color={tones.red.rule} /> : null}
          </View>
          {t.sub ? <Text style={st.sub}>{t.sub}</Text> : null}
        </Pressable>
      ))}
    </View>
  );
}

const HEIGHT = 84;
/** One count per day. Tapping a day shows its number above the chart. */
export function DayBars({ days, unit }: { days: { day: string; count: number }[]; unit: [one: string, many: string] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const at = days.find((d) => d.day === picked) ?? days[days.length - 1];
  const top = Math.max(1, ...days.map((d) => d.count));
  const name = (day: string, o: Intl.DateTimeFormatOptions) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { ...o, timeZone: 'UTC' });
  const many = (n: number) => `${n} ${n === 1 ? unit[0] : unit[1]}`;
  if (!at) return null;
  return (
    <View style={{ gap: space.sm }}>
      <Text style={{ fontSize: 14, color: colors.slate700 }}>
        <Text style={{ fontSize: 14, fontWeight: '700', color: colors.ink }}>{many(at.count)}</Text>
        {` on ${name(at.day, { weekday: 'long', day: 'numeric', month: 'short' })}`}
      </Text>
      <View style={st.plot}>
        {days.map((d) => (
          <Pressable key={d.day} style={st.col} onPress={() => setPicked(d.day)} accessibilityRole="button" accessibilityState={{ selected: d.day === at.day }} accessibilityLabel={`${name(d.day, { weekday: 'long' })}, ${many(d.count)}`}>
            <View style={[st.bar, { height: d.count ? Math.max(4, (d.count / top) * HEIGHT) : 0, opacity: d.day === at.day ? 1 : 0.45 }]} />
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row' }}>
        {days.map((d) => (
          <Text key={d.day} style={[st.tick, d.day === at.day && { color: colors.ink, fontWeight: '700' }]} maxFontSizeMultiplier={1.2}>
            {name(d.day, { weekday: 'short' })}
          </Text>
        ))}
      </View>
    </View>
  );
}

const ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  reminders: 'alarm-outline',
  approvals: 'checkmark-done-outline',
  phones: 'phone-portrait-outline',
  checks: 'id-card-outline',
  requests: 'paper-plane-outline',
  answer: 'mail-unread-outline',
};

/** What needs somebody now, one tap away. */
export function AlertList<T extends Pick<WorkAlert, 'key' | 'tone' | 'title' | 'sub'>>({ alerts, onOpen }: { alerts: T[]; onOpen: (a: T) => void }) {
  return (
    <View>
      {alerts.map((a, i) => (
        <Pressable key={a.key} onPress={() => onOpen(a)} accessibilityRole="button" accessibilityLabel={`${a.title}. ${a.sub}`} style={({ pressed }) => [st.alert, i > 0 && st.rule, pressed && { backgroundColor: colors.slate100 }]}>
          <View style={[st.dot, { backgroundColor: tones[a.tone].bg }]}>
            <Ionicons name={ICON[a.key] ?? 'time-outline'} size={20} color={tones[a.tone].fg} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15.5, fontWeight: '700', lineHeight: 20 }}>{a.title}</Text>
            <Text style={{ fontSize: 13.5, color: colors.slate600, marginTop: 1 }}>{a.sub}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.slate400} />
        </Pressable>
      ))}
    </View>
  );
}

/** Heading above a group of cards. */
export function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.md, justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 17, fontWeight: '800' }} accessibilityRole="header">
          {title}
        </Text>
        {note ? <Text style={{ flexShrink: 1, fontSize: 13, color: colors.slate500 }}>{note}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const st = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexGrow: 1, flexBasis: '45%', minHeight: 92, backgroundColor: colors.chalk, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 3 },
  label: { fontSize: 13.5, color: colors.slate600 },
  value: { flexShrink: 1, fontFamily: fonts.extrabold, fontSize: 25, letterSpacing: -0.4 },
  sub: { fontSize: 12.5, color: colors.slate500, lineHeight: 17 },
  plot: { flexDirection: 'row', height: HEIGHT + 1, borderBottomWidth: 1, borderBottomColor: colors.slate300 },
  col: { flex: 1, height: HEIGHT, justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: 22, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: colors.data },
  tick: { flex: 1, textAlign: 'center', fontSize: 12, color: colors.slate500 },
  alert: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: 13 },
  rule: { borderTopWidth: 1, borderTopColor: colors.line },
  dot: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
