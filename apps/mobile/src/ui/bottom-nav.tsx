import { Ionicons } from '@expo/vector-icons';
import { router, useSegments, type Href } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './text';
import { colors, fonts } from './theme';
import { haptic } from './toast';

type IconName = ComponentProps<typeof Ionicons>['name'];
type Tab = { key: string; href: Href; label: string; on: IconName; off: IconName };

const TABS: Tab[] = [
  { key: 'index', href: '/', label: 'Home', on: 'home', off: 'home-outline' },
  { key: 'scholarships', href: '/scholarships', label: 'Scholarships', on: 'trophy', off: 'trophy-outline' },
  { key: 'universities', href: '/universities', label: 'Universities', on: 'school', off: 'school-outline' },
  { key: 'me', href: '/me', label: 'My scholarship', on: 'person-circle', off: 'person-circle-outline' },
];

/** Screens that are a focused flow (log in, apply, sign, pay) keep the whole screen; everything else shows the bar. */
const HIDDEN = new Set(['login', 'apply', 'payment', 'agreements']);

/** Which tab a pushed screen belongs to, so the bar shows where you are. */
const OWNER: Record<string, string> = {
  programme: 'scholarships',
  university: 'universities',
  profile: 'me',
  application: 'me',
  payments: 'me',
  receipt: 'me',
  renewals: 'me',
};

/**
 * The tab bar again, under pushed screens (a scholarship, a university, the profile…), so the main sections are one tap
 * away everywhere. Inside the tabs the real tab bar is used, so this renders nothing there.
 */
export function BottomNav() {
  const segments = useSegments() as string[];
  const insets = useSafeAreaInsets();
  const first = segments[0];
  if (!first || first === '(tabs)' || HIDDEN.has(first)) return null;
  const active = OWNER[first];
  return (
    <View style={[st.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {TABS.map((t) => {
        const on = t.key === active;
        return (
          <Pressable
            key={t.key}
            style={st.item}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.label}
            onPress={() => {
              haptic('select');
              router.dismissTo(t.href);
            }}
          >
            <Ionicons name={on ? t.on : t.off} size={24} color={on ? colors.brand600 : colors.slate500} />
            <Text style={[st.label, { color: on ? colors.brand600 : colors.slate500 }]} numberOfLines={1}>
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: colors.chalk, borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 7 },
  item: { flex: 1, alignItems: 'center', gap: 3 },
  label: { fontFamily: fonts.semibold, fontSize: 11 },
});
