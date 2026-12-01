import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { Avatar } from './avatar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Display, Eyebrow, Text } from './text';
import { colors, fonts, space } from './theme';

/**
 * Large branded header for the Scholarships, Universities and My scholarship tabs: a mono eyebrow, a condensed
 * uppercase title with a short red rule (same voice as the Home sections), an optional one-line lead, and a help button.
 */
export function TabHeader({ eyebrow, title, lead, search = true, profile = true }: { eyebrow: string; title: string; lead?: string; search?: boolean; profile?: boolean }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { status } = useAuth();
  const signedIn = status === 'authenticated';
  return (
    <View style={[st.wrap, { paddingTop: insets.top + space.md }]}>
      <View style={st.row}>
        <RoundIcon name="chevron-back" label="Back to Home" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/' as Href))} />
        <View style={{ flex: 1 }}>
          <Eyebrow color={colors.brand600}>{eyebrow}</Eyebrow>
          <Text style={st.titleText} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
            {title}
          </Text>
          <View style={st.rule} />
        </View>
        <View style={st.actions}>
          {search ? <RoundIcon name="search" label="Search scholarships" onPress={() => router.push({ pathname: '/scholarships', params: { focus: '1' } })} /> : null}
          <RoundIcon name="help-circle-outline" label="Help" onPress={() => router.push('/contact')} />
          {profile ? (
            signedIn ? (
              <Pressable onPress={() => router.push('/profile' as Href)} style={({ pressed }) => pressed && { opacity: 0.7 }} accessibilityRole="button" accessibilityLabel="My profile" hitSlop={6}>
                <Avatar size={40} ring={colors.chalk} style={st.avatarShadow} />
              </Pressable>
            ) : (
              <RoundIcon name="person-outline" label="Log in" onPress={() => router.push('/login' as Href)} />
            )
          ) : null}
        </View>
      </View>
      {lead ? <Text style={st.lead}>{lead}</Text> : null}
    </View>
  );
}

/** 40pt round button used in the tab headers and as the back button on pushed screens. */
export function RoundIcon({ name, label, onPress, solid }: { name: ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; solid?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [st.help, solid && st.solid, pressed && { opacity: 0.6 }]}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
    >
      <Ionicons name={name} size={name === 'chevron-back' ? 22 : 20} color={solid ? colors.chalk : colors.ink} style={name === 'chevron-back' ? { marginLeft: -2 } : undefined} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  avatarShadow: { shadowColor: '#121110', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  actions: { flexDirection: 'row', gap: 8, marginBottom: 2 },
  solid: { backgroundColor: colors.brand600, borderColor: colors.brand600 },
  wrap: { backgroundColor: colors.paper, paddingHorizontal: space.lg, paddingBottom: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: { marginTop: 4 },
  titleText: { fontSize: 26, lineHeight: 31, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.7, marginTop: 2 },
  help: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.chalk,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    shadowColor: '#121110',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rule: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.brand600, marginTop: space.sm },
  lead: { marginTop: space.sm, fontSize: 14, lineHeight: 20, color: colors.slate600 },
});
