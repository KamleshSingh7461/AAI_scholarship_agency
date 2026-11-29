import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { statusLabel, statusTone, type Tone } from '@/lib/format';
import { colors, radius, space, tones } from './theme';

export function Button({
  title,
  onPress,
  loading,
  disabled,
  variant = 'primary',
  style,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost';
  style?: StyleProp<ViewStyle>;
}) {
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [s.btn, s[`btn_${variant}`], off && s.btnOff, pressed && !off && s.btnPressed, style]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? colors.white : colors.brand600} />
      ) : (
        <Text style={[s.btnText, s[`btnText_${variant}`]]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Card({ title, children, style }: { title?: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.card, style]}>
      {title ? <Text style={s.cardTitle}>{title}</Text> : null}
      {children}
    </View>
  );
}

export function Badge({ status, label, tone }: { status?: string | null; label?: string; tone?: Tone }) {
  const t = tones[tone ?? statusTone(status)];
  return (
    <View style={[s.badge, { backgroundColor: t.bg }]}>
      <Text style={[s.badgeText, { color: t.fg }]}>{label ?? statusLabel(status)}</Text>
    </View>
  );
}

export function Notice({ tone = 'amber', title, children, action }: { tone?: Tone; title: string; children?: ReactNode; action?: ReactNode }) {
  const t = tones[tone];
  return (
    <View style={[s.notice, { backgroundColor: t.bg }]}>
      <Text style={[s.noticeTitle, { color: t.fg }]}>{title}</Text>
      {children ? <Text style={[s.noticeBody, { color: t.fg }]}>{children}</Text> : null}
      {action ? <View style={{ marginTop: space.sm }}>{action}</View> : null}
    </View>
  );
}

export function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <View style={s.row}>
      <Text style={s.rowLabel}>{label}</Text>
      {typeof value === 'string' || typeof value === 'number' ? <Text style={s.rowValue}>{value}</Text> : value}
    </View>
  );
}

export function Loader({ label }: { label?: string }) {
  return (
    <View style={s.center}>
      <ActivityIndicator size="large" color={colors.brand600} />
      {label ? <Text style={s.muted}>{label}</Text> : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={s.center}>
      <Text style={[s.muted, { textAlign: 'center' }]}>{message}</Text>
      {onRetry ? <Button title="Try again" variant="secondary" onPress={onRetry} style={{ marginTop: space.lg, alignSelf: 'stretch' }} /> : null}
    </View>
  );
}

export const s = StyleSheet.create({
  btn: { height: 50, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.lg },
  btn_primary: { backgroundColor: colors.brand600 },
  btn_secondary: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.slate300 },
  btn_ghost: { backgroundColor: 'transparent' },
  btnOff: { opacity: 0.5 },
  btnPressed: { opacity: 0.85 },
  btnText: { fontSize: 16, fontWeight: '700' },
  btnText_primary: { color: colors.white },
  btnText_secondary: { color: colors.ink },
  btnText_ghost: { color: colors.brand700 },
  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.slate200 },
  cardTitle: { fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', color: colors.slate500, marginBottom: space.md },
  badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  notice: { borderRadius: radius.md, padding: space.lg },
  noticeTitle: { fontSize: 15, fontWeight: '700' },
  noticeBody: { fontSize: 14, marginTop: 4, lineHeight: 20 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: space.sm, gap: space.md },
  rowLabel: { color: colors.slate500, fontSize: 14, flexShrink: 1 },
  rowValue: { color: colors.ink, fontSize: 14, fontWeight: '600', textAlign: 'right', flexShrink: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.md },
  muted: { color: colors.slate500, fontSize: 14 },
});
