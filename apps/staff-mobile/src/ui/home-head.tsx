import { Ionicons } from '@expo/vector-icons';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/auth-context';
import { roleText } from '@/lib/app-info';
import { Wordmark } from './brand';
import { Display, Text } from './text';
import { colors, space } from './theme';

const greeting = (h: number) => (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');

/** Logo, the way to the account, the date and a greeting. `title`: a second line above the person's roles. */
export function HomeHead({ title }: { title?: string | null }) {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const now = new Date();
  return (
    <>
      {focused ? <StatusBar style="light" /> : null}
      <View style={[st.head, { paddingTop: insets.top + space.md }]}>
        <View style={[st.headInner, st.brand]}>
          <Wordmark height={34} onInk />
          <Pressable onPress={() => router.push('/me')} hitSlop={10} accessibilityRole="button" accessibilityLabel="My account" style={st.me}>
            <Ionicons name="person-outline" size={21} color={colors.onInk} />
          </Pressable>
        </View>
        <View style={st.headInner}>
          <View style={{ flex: 1 }}>
            <Text style={st.date}>{now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
            <Display size={23} color={colors.onInk} numberOfLines={1}>
              {[greeting(now.getHours()), user?.fullName?.split(' ')[0]].filter(Boolean).join(', ')}
            </Display>
            {title ? <Text style={[st.role, { color: colors.onInk }]}>{title}</Text> : null}
            <Text style={st.role}>{roleText(user).join(' · ')}</Text>
          </View>
        </View>
      </View>
    </>
  );
}

const st = StyleSheet.create({
  head: { backgroundColor: colors.ink, paddingHorizontal: space.lg, paddingBottom: space.lg },
  headInner: { flexDirection: 'row', alignItems: 'center', gap: space.md, width: '100%', maxWidth: 608, alignSelf: 'center' },
  brand: { justifyContent: 'space-between', paddingBottom: space.md, marginBottom: space.md, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.16)' },
  date: { fontSize: 13.5, color: colors.onInkMuted, marginBottom: 2 },
  role: { fontSize: 13.5, color: colors.onInkMuted, marginTop: 2 },
  me: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center' },
});
