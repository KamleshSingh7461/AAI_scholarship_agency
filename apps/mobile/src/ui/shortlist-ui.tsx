import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring } from 'react-native-reanimated';
import { useAthlete } from '@/lib/athlete-context';
import { eligibilityFor } from '@/lib/eligibility';
import { date } from '@/lib/format';
import { useShortlist } from '@/lib/shortlist';
import type { CatalogProgram } from '@/lib/types';
import { Eyebrow, Text } from './text';
import { colors, radius, space } from './theme';
import { haptic, useToast } from './toast';

/** Heart that saves a scholarship to the phone; pops when tapped. */
export function HeartButton({ p, onDark, size = 22 }: { p: CatalogProgram; onDark?: boolean; size?: number }) {
  const { isSaved, toggleSaved } = useShortlist();
  const toast = useToast();
  const on = isSaved(p.id);
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable
      hitSlop={10}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={on ? `Remove ${p.name} from saved` : `Save ${p.name}`}
      onPress={async () => {
        s.value = withSequence(withSpring(1.35, { damping: 6, stiffness: 400 }), withSpring(1));
        haptic('select');
        const now = await toggleSaved(p);
        toast(now ? 'Saved. Find it under Scholarships → Saved.' : 'Removed from saved', 'info');
      }}
      style={[st.heart, onDark && st.heartDark]}
    >
      <Animated.View style={anim}>
        <Ionicons name={on ? 'heart' : 'heart-outline'} size={size} color={on ? (onDark ? colors.chalk : colors.brand600) : onDark ? colors.chalk : colors.ink} />
      </Animated.View>
    </Pressable>
  );
}

/** Small line on a card: eligible / not eligible / unknown. Hidden for logged-out visitors. */
export function EligibilityTag({ p }: { p: CatalogProgram }) {
  const { me } = useAthlete();
  if (!me) return null;
  const e = eligibilityFor(me, p);
  const tone = e.state === 'eligible' ? colors.accent700 : e.state === 'not' ? colors.slate500 : colors.amber;
  return (
    <View style={st.tag}>
      <Ionicons name={e.state === 'eligible' ? 'checkmark-circle' : e.state === 'not' ? 'close-circle-outline' : 'help-circle-outline'} size={16} color={tone} />
      <Text style={[st.tagText, { color: tone }]} numberOfLines={1}>
        {e.state === 'eligible' ? 'You’re eligible' : e.reasons[0]}
      </Text>
    </View>
  );
}

/** Full eligibility explanation on the scholarship page. */
export function EligibilityPanel({ p }: { p: CatalogProgram }) {
  const router = useRouter();
  const { me } = useAthlete();
  if (!me) return null;
  const e = eligibilityFor(me, p);
  if (e.state === 'eligible') {
    return (
      <View style={[st.panel, { backgroundColor: '#e3efdf', borderLeftColor: colors.accent600 }]}>
        <Ionicons name="checkmark-circle" size={22} color={colors.accent700} />
        <View style={{ flex: 1 }}>
          <Text style={st.panelTitle}>You’re eligible</Text>
          <Text style={st.panelText}>Your age, gender and sport match this scholarship.</Text>
        </View>
      </View>
    );
  }
  return (
    <Pressable onPress={() => router.push('/profile')} style={[st.panel, e.state === 'not' ? { backgroundColor: colors.paper2, borderLeftColor: colors.ink } : { backgroundColor: '#f8ecd4', borderLeftColor: colors.amber }]}>
      <Ionicons name={e.state === 'not' ? 'close-circle-outline' : 'help-circle-outline'} size={22} color={e.state === 'not' ? colors.slate600 : colors.amber} />
      <View style={{ flex: 1 }}>
        <Text style={st.panelTitle}>{e.state === 'not' ? 'Not a match for your profile' : 'Check your eligibility'}</Text>
        {e.reasons.map((r) => (
          <Text key={r} style={st.panelText}>
            • {r}
          </Text>
        ))}
        <Text style={[st.panelText, { fontWeight: '700', marginTop: 4 }]}>{e.state === 'not' ? 'Think this is wrong? Check your profile ›' : 'Complete your profile ›'}</Text>
      </View>
    </Pressable>
  );
}

/** "Remind me" toggle for the closing date. */
export function ReminderButton({ p }: { p: CatalogProgram }) {
  const { hasReminder, toggleReminder } = useShortlist();
  const toast = useToast();
  if (!p.applicationClosesAt || !p.isOpen) return null;
  const on = hasReminder(p.id);
  return (
    <Pressable
      onPress={async () => {
        const r = await toggleReminder(p);
        if (r === 'on') toast(`We’ll remind you 7 days and 1 day before ${date(p.applicationClosesAt)}.`);
        else if (r === 'off') toast('Reminder removed', 'info');
        else if (r === 'none') toast('The deadline is too close for a reminder. Apply now!', 'info');
        else
          Alert.alert('Notifications are off', 'Allow notifications for this app in your phone settings to get deadline reminders.', [
            { text: 'Not now', style: 'cancel' },
            { text: 'Open settings', onPress: () => void Linking.openSettings() },
          ]);
      }}
      style={({ pressed }) => [st.remind, on && st.remindOn, pressed && { opacity: 0.8 }]}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      <Ionicons name={on ? 'notifications' : 'notifications-outline'} size={18} color={on ? colors.chalk : colors.ink} />
      <View style={{ flex: 1 }}>
        <Text style={[st.remindTitle, on && { color: colors.chalk }]}>{on ? 'Reminder set' : 'Remind me before the deadline'}</Text>
        <Eyebrow color={on ? colors.onInkMuted : colors.slate500} style={{ fontSize: 9.5 }}>
          {on ? '7 days and 1 day before · tap to remove' : `Closes ${date(p.applicationClosesAt)}`}
        </Eyebrow>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  heart: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.chalk, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  heartDark: { backgroundColor: 'rgba(255,253,248,0.16)', borderColor: 'transparent' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tagText: { fontSize: 13, fontWeight: '700', flexShrink: 1 },
  panel: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start', padding: space.lg, borderRadius: radius.sm, borderLeftWidth: 4 },
  panelTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  panelText: { fontSize: 13.5, color: colors.slate700, lineHeight: 19, marginTop: 2 },
  remind: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.sm, paddingHorizontal: space.md, minHeight: 52 },
  remindOn: { backgroundColor: colors.ink },
  remindTitle: { fontSize: 14.5, fontWeight: '800', color: colors.ink },
});
