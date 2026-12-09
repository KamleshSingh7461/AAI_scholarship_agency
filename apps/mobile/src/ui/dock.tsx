import { Ionicons } from '@expo/vector-icons';
import type { Href } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Coin } from '@/membership/coin';
import { MemberBar } from '@/membership/member-bar';
import { Text } from './text';
import { colors, fonts } from './theme';
import { haptic } from './toast';

type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * The five main sections. "Member" (membership, rewards & coupons) sits in the middle as a raised ACI Coin;
 * "My scholarship" is the athlete's applications and awards; the profile lives behind the avatar.
 */
export const DOCK_ITEMS: { key: 'index' | 'scholarships' | 'member' | 'universities' | 'me'; label: string; on: IconName; off: IconName }[] = [
  { key: 'index', label: 'Home', on: 'home', off: 'home-outline' },
  { key: 'scholarships', label: 'Scholarships', on: 'trophy', off: 'trophy-outline' },
  { key: 'member', label: 'Member', on: 'star', off: 'star' },
  { key: 'universities', label: 'Universities', on: 'school', off: 'school-outline' },
  { key: 'me', label: 'My scholarship', on: 'ribbon', off: 'ribbon-outline' },
];

/** Where each dock section lives. */
export const DOCK_HREF: Record<(typeof DOCK_ITEMS)[number]['key'], Href> = {
  index: '/',
  scholarships: '/scholarships',
  member: '/member',
  universities: '/universities',
  me: '/me',
};

/**
 * Bottom dock: a raised chalk bar with rounded top corners; the active section gets a red pill behind its icon and a
 * bold red label. Used as the tab bar and, on pushed screens, as the same bar so navigation never disappears.
 */
export function Dock({ active, onPress }: { active?: string; onPress: (key: (typeof DOCK_ITEMS)[number]['key']) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View>
      <MemberBar />
      <View style={[st.bar, { paddingBottom: Math.max(insets.bottom, 10) }]} accessibilityRole="tablist">
        {DOCK_ITEMS.map((t) => (
          <DockItem
            key={t.key}
            item={t}
            on={t.key === active}
            onPress={() => {
              haptic('select');
              onPress(t.key);
            }}
          />
        ))}
      </View>
    </View>
  );
}

function DockItem({ item, on, onPress }: { item: (typeof DOCK_ITEMS)[number]; on: boolean; onPress: () => void }) {
  const pill = useAnimatedStyle(() => ({
    opacity: withSpring(on ? 1 : 0, { damping: 20, stiffness: 260 }),
    transform: [{ scaleX: withSpring(on ? 1 : 0.4, { damping: 16, stiffness: 260 }) }],
  }));
  if (item.key === 'member') {
    return (
      <Pressable onPress={onPress} style={st.item} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel="Member: membership and rewards" hitSlop={4}>
        <View style={[st.medal, on && st.medalOn]}>
          <Coin size={48} />
        </View>
        <Text style={[st.label, st.memberLabel]} numberOfLines={1}>
          {item.label}
        </Text>
      </Pressable>
    );
  }
  return (
    <Pressable onPress={onPress} style={st.item} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={item.label} hitSlop={4}>
      <View style={st.iconBox}>
        <Animated.View style={[st.pill, pill]} />
        <Ionicons name={on ? item.on : item.off} size={22} color={on ? colors.chalk : colors.slate500} />
      </View>
      <Text style={[st.label, on && st.labelOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
        {item.label}
      </Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.chalk,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 10,
    paddingHorizontal: 6,
    shadowColor: '#121110',
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
    elevation: 12,
  },
  item: { flex: 1, alignItems: 'center', gap: 4 },
  iconBox: { width: 56, height: 32, alignItems: 'center', justifyContent: 'center' },
  pill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 16, backgroundColor: colors.brand600 },
  label: { fontFamily: fonts.semibold, fontSize: 11, color: colors.slate500 },
  labelOn: { fontFamily: fonts.extrabold, color: colors.brand600 },
  medal: {
    width: 56,
    height: 56,
    marginTop: -26,
    marginBottom: -2,
    borderRadius: 28,
    backgroundColor: colors.chalk,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.chalk,
    shadowColor: '#121110',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  medalOn: { borderColor: colors.brand600 },
  memberLabel: { fontFamily: fonts.extrabold, color: colors.brand700 },
});
