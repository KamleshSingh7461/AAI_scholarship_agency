import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { can, rolesOf } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { IdCheckCard } from '@/auth/id-check-card';
import { PushCard } from '@/auth/push-card';
import { statusLabel } from '@/lib/format';
import { areasFor } from '@/lib/rules';
import type { StaffPhone } from '@/lib/types';
import type { ChatCounts } from '@/lib/chats';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Badge, Card, NavRow, Notice } from '@/ui/components';
import { Screen } from '@/ui/screen';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

/** "My work": what waits for this person, then the parts of the app their roles give them. */
export default function Home() {
  const { user, checkPhone } = useAuth();
  const insets = useSafeAreaInsets();
  const phones = useApi<StaffPhone[]>(can(user, 'staff.manage') ? '/auth/phones' : null);
  const chats = useApi<ChatCounts>(can(user, 'inbox.use') ? '/notifications/whatsapp/inbox/counts' : null);
  usePoll(chats.reload, 20_000);
  const [pulling, setPulling] = useState(false);
  const { reload } = phones;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => void reload(), []));

  const waiting = phones.data?.filter((p) => p.idChecks === 'ASKED').length ?? 0;
  const areas = areasFor(user);
  const ready = areas.filter((a) => a.path);
  const later = areas.filter((a) => !a.path);

  return (
    <Screen
      refreshing={pulling}
      onRefresh={async () => {
        setPulling(true);
        await Promise.all([checkPhone(), reload(), chats.reload()]);
        setPulling(false);
      }}
    >
      <View style={[st.head, { marginTop: insets.top }]}>
        <View style={{ flex: 1 }}>
          <Eyebrow>{rolesOf(user).map(statusLabel).join(' · ')}</Eyebrow>
          <Display size={36} style={{ marginTop: 4 }}>
            My work
          </Display>
        </View>
        <Pressable onPress={() => router.push('/me')} hitSlop={10} accessibilityRole="button" accessibilityLabel="My account" style={st.me}>
          <Ionicons name="person-outline" size={22} color={colors.ink} />
        </Pressable>
      </View>

      {waiting ? (
        <Pressable onPress={() => router.push('/phones')} accessibilityRole="button">
          <Notice tone="amber" title={waiting === 1 ? '1 phone waits for your approval' : `${waiting} phones wait for your approval`}>
            Tap to check who is asking.
          </Notice>
        </Pressable>
      ) : null}
      {chats.data?.unanswered ? (
        <Pressable onPress={() => router.push('/chats')} accessibilityRole="button">
          <Notice tone="red" title={chats.data.unanswered === 1 ? '1 chat waits for an answer' : `${chats.data.unanswered} chats wait for an answer`}>
            Tap to open the chats.
          </Notice>
        </Pressable>
      ) : null}
      <IdCheckCard />
      <PushCard />

      {ready.length ? (
        <Card style={{ padding: 0 }}>
          {ready.map((a, i) => (
            <NavRow key={a.key} first={i === 0} title={a.title} sub={a.sub} icon={a.icon} onPress={() => router.push(a.path!)} />
          ))}
        </Card>
      ) : null}

      {later.length ? (
        <Card title="In the web portal for now">
          {later.map((a) => (
            <View key={a.key} style={st.later}>
              <Ionicons name={a.icon} size={20} color={colors.slate500} />
              <Text style={{ flex: 1, fontSize: 15, color: colors.slate600 }}>{a.title}</Text>
              <Badge label="Coming" tone="gray" />
            </View>
          ))}
        </Card>
      ) : null}
      {!areas.length ? <Text style={{ color: colors.slate600, lineHeight: 21 }}>Your role has nothing in the app yet. Please use the web portal.</Text> : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  me: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.chalk, alignItems: 'center', justifyContent: 'center' },
  later: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 10 },
});
