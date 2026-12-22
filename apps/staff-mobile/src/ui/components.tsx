import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { statusLabel, statusTone, type Tone } from '@/lib/format';
import { Display, Eyebrow, Text } from './text';
import { colors, fonts, radius, shadow, space, tones } from './theme';
import { haptic } from './toast';

type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Buttons as on the portals: brand red primary (ink while pressed), ink-outlined secondary, quiet ghost.
 * 52pt tall so they are easy to hit with a thumb.
 */
export function Button({
  title,
  onPress,
  loading,
  disabled,
  variant = 'primary',
  icon,
  style,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost' | 'dark';
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}) {
  const off = disabled || loading;
  const fg = variant === 'primary' || variant === 'dark' ? colors.chalk : variant === 'ghost' ? colors.brand700 : colors.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      onPress={() => {
        if (variant === 'primary') haptic('tap');
        onPress();
      }}
      disabled={off}
      style={({ pressed }) => [s.btn, s[`btn_${variant}`], pressed && !off && s[`btnPressed_${variant}`], off && s.btnOff, style]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={s.btnInner}>
          <Text style={[s.btnText, { color: fg }]} numberOfLines={1}>
            {title}
          </Text>
          {icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
        </View>
      )}
    </Pressable>
  );
}

/** White card with an optional heading. */
export function Card({ title, children, style, right }: { title?: string; children: ReactNode; style?: StyleProp<ViewStyle>; right?: ReactNode }) {
  return (
    <View style={[s.card, style]}>
      {title ? (
        <View style={s.cardHead}>
          <Text style={s.cardTitle}>{title}</Text>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Badge({ status, label, tone }: { status?: string | null; label?: string; tone?: Tone }) {
  const t = tones[tone ?? statusTone(status)];
  return (
    <View style={[s.badge, { backgroundColor: t.bg }]}>
      <Text style={[s.badgeText, { color: t.fg }]} numberOfLines={1}>
        {label ?? statusLabel(status)}
      </Text>
    </View>
  );
}

/** Notice with a coloured rule on the left, like the portal alerts. */
export function Notice({ tone = 'amber', title, children, action }: { tone?: Tone; title: string; children?: ReactNode; action?: ReactNode }) {
  const t = tones[tone];
  return (
    <View style={[s.notice, { backgroundColor: t.bg, borderLeftColor: t.rule }]} accessibilityRole="alert">
      <Text style={s.noticeTitle}>{title}</Text>
      {children ? <Text style={s.noticeBody}>{children}</Text> : null}
      {action ? <View style={{ marginTop: space.md }}>{action}</View> : null}
    </View>
  );
}

/** With onPress the row is a button and shows a chevron. */
export function Row({ label, value, last, onPress }: { label: string; value: ReactNode; last?: boolean; onPress?: () => void }) {
  const shown = typeof value === 'string' || typeof value === 'number' ? <Text style={s.rowValue}>{value}</Text> : value;
  if (!onPress)
    return (
      <View style={[s.row, !last && s.rowRule]}>
        <Text style={s.rowLabel}>{label}</Text>
        {shown}
      </View>
    );
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.row, !last && s.rowRule, pressed && { backgroundColor: colors.slate100 }]} accessibilityRole="button">
      <Text style={s.rowLabel}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {shown}
        <Ionicons name="chevron-forward" size={18} color={colors.slate400} />
      </View>
    </Pressable>
  );
}

/** Tappable list row with a chevron. */
export function NavRow({ title, sub, icon, onPress, first }: { title: string; sub?: string; icon?: IconName; onPress: () => void; first?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.nav, !first && s.navRule, pressed && { backgroundColor: colors.slate100 }]} accessibilityRole="button" accessibilityLabel={title}>
      {icon ? <Ionicons name={icon} size={22} color={colors.ink} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={s.navTitle}>{title}</Text>
        {sub ? <Text style={s.navSub}>{sub}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.slate400} />
    </Pressable>
  );
}

/** The portals' loading indicator: a red runner going up and down a short track, with a mono label. */
export function Loader({ label = 'Loading' }: { label?: string }) {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(x, { toValue: 1, duration: 1100, easing: Easing.bezier(0.6, 0, 0.4, 1), useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(x, { toValue: 0, duration: 1100, easing: Easing.bezier(0.6, 0, 0.4, 1), useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [x]);
  return (
    <View style={s.center} accessibilityRole="progressbar" accessibilityLabel={label}>
      <View style={s.track}>
        <Animated.View style={[s.runner, { transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, 144 - 44] }) }] }]} />
      </View>
      <Eyebrow>{label.replace(/…$/, '')}</Eyebrow>
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={s.center}>
      <Ionicons name="cloud-offline-outline" size={36} color={colors.slate400} />
      <Text style={s.errorText}>{message}</Text>
      {onRetry ? <Button title="Try again" variant="secondary" onPress={onRetry} style={{ alignSelf: 'stretch' }} /> : null}
    </View>
  );
}

/** For "nothing here yet". */
export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <View style={s.empty}>
      <Display size={20}>{title}</Display>
      {body ? <Text style={s.emptyBody}>{body}</Text> : null}
      {action ? <View style={{ marginTop: space.md, alignSelf: 'stretch' }}>{action}</View> : null}
    </View>
  );
}

/** Horizontal race "splits": done segments red, the current one striped-looking (lighter red). */
export function Splits({ total, done, current }: { total: number; done: number; current?: number }) {
  return (
    <View style={s.splits} accessibilityLabel={`${done} of ${total} done`}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[s.split, i < done && { backgroundColor: colors.brand600 }, i === current && { backgroundColor: colors.brand400 }]} />
      ))}
    </View>
  );
}

export const s = StyleSheet.create({
  btn: { minHeight: 52, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.lg },
  btnInner: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  btn_primary: { backgroundColor: colors.brand600 },
  btn_dark: { backgroundColor: colors.ink },
  btn_secondary: { backgroundColor: colors.chalk, borderWidth: 1, borderColor: colors.lineStrong },
  btn_ghost: { backgroundColor: 'transparent', minHeight: 44 },
  btnPressed_primary: { backgroundColor: colors.ink },
  btnPressed_dark: { backgroundColor: colors.slate700 },
  btnPressed_secondary: { backgroundColor: colors.slate100 },
  btnPressed_ghost: { backgroundColor: colors.slate100 },
  btnOff: { opacity: 0.45 },
  btnText: { fontSize: 16, fontWeight: '700', letterSpacing: 0.1 },
  card: { backgroundColor: colors.chalk, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.line, ...shadow },
  cardHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.md,
    marginBottom: space.md,
  },
  cardTitle: { flexShrink: 1, fontSize: 16, fontWeight: '700', color: colors.ink },
  badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontFamily: fonts.semibold, fontSize: 12.5 },
  notice: { borderRadius: radius.sm, borderLeftWidth: 4, paddingVertical: space.lg, paddingHorizontal: space.lg },
  noticeTitle: { fontSize: 15, fontWeight: '800', color: colors.ink, lineHeight: 20 },
  noticeBody: { fontSize: 14, marginTop: 4, lineHeight: 20, color: colors.slate700 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, gap: space.md },
  rowRule: { borderBottomWidth: 1, borderBottomColor: colors.line },
  rowLabel: { color: colors.slate600, fontSize: 14, flexShrink: 1 },
  rowValue: { color: colors.ink, fontSize: 14, fontWeight: '700', textAlign: 'right', flexShrink: 1 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14, paddingHorizontal: space.lg, minHeight: 56 },
  navRule: { borderTopWidth: 1, borderTopColor: colors.line },
  navTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  navSub: { fontSize: 13, color: colors.slate500, marginTop: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.lg },
  track: { width: 144, height: 4, borderRadius: 2, backgroundColor: colors.slate200, overflow: 'hidden' },
  runner: { width: 44, height: 4, borderRadius: 2, backgroundColor: colors.brand600 },
  errorText: { color: colors.slate600, fontSize: 15, textAlign: 'center', lineHeight: 21 },
  empty: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.chalk, borderRadius: radius.xl, padding: space.xl, alignItems: 'flex-start', gap: space.sm },
  emptyBody: { fontSize: 14, color: colors.slate600, lineHeight: 20 },
  splits: { flexDirection: 'row', gap: 3 },
  split: { flex: 1, height: 8, backgroundColor: colors.slate200 },
});
