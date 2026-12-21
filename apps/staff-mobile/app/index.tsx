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
import { useApprovals } from '@/lib/approvals';
import type { ReviewState } from '@/lib/athletes';
import type { ChatCounts } from '@/lib/chats';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Card, NavRow, Notice } from '@/ui/components';
import { Screen } from '@/ui/screen';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

/** "My work": what waits for this person, then the parts of the app their roles give them. */
export default function Home() {
  const { user, phone, checkPhone } = useAuth();
  const insets = useSafeAreaInsets();
  const phones = useApi<StaffPhone[]>(can(user, 'staff.manage') ? '/auth/phones' : null);
  const chats = useApi<ChatCounts>(can(user, 'inbox.use') ? '/notifications/whatsapp/inbox/counts' : null);
  const checks = useApi<{ review?: Record<ReviewState, number> }>(phone?.phone.idChecks === 'APPROVED' ? '/athletes/stats' : null);
  const approvals = useApprovals();
  usePoll(chats.reload, 20_000);
  usePoll(() => Promise.all([checks.reload(), approvals.reload()]), 60_000);
  const [pulling, setPulling] = useState(false);
  const { reload } = phones;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => void reload(), []));

  const waiting = phones.data?.filter((p) => p.idChecks === 'ASKED').length ?? 0;
  const areas = areasFor(user);
  const toCheck = Object.values(checks.data?.review ?? {}).reduce((s, n) => s + n, 0);

  return (
    <Screen
      refreshing={pulling}
      onRefresh={async () => {
        setPulling(true);
        await Promise.all([checkPhone(), reload(), chats.reload(), checks.reload(), approvals.reload()]);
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
      {approvals.count ? (
        <Pressable onPress={() => router.push('/approvals')} accessibilityRole="button">
          <Notice tone="amber" title={approvals.count === 1 ? '1 thing waits for your approval' : `${approvals.count} things wait for your approval`}>
            Tap to look at it.
          </Notice>
        </Pressable>
      ) : null}
      {toCheck ? (
        <Pressable onPress={() => router.push('/checks')} accessibilityRole="button">
          <Notice tone="blue" title={toCheck === 1 ? '1 profile to check' : `${toCheck} profiles to check`}>
            Tap to open the ID checks.
          </Notice>
        </Pressable>
      ) : null}
      <IdCheckCard />
      <PushCard />

      {areas.length ? (
        <Card style={{ padding: 0 }}>
          {areas.map((a, i) => (
            <NavRow key={a.key} first={i === 0} title={a.title} sub={a.sub} icon={a.icon} onPress={() => router.push(a.path)} />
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
});
