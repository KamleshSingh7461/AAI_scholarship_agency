import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { MembershipBody } from '@/membership/membership-body';
import { RewardsBody } from '@/membership/rewards-body';
import { BenefitCards } from '@/membership/rewards-ui';
import { Button, Loader } from '@/ui/components';
import { Text } from '@/ui/text';
import { colors, fonts, space } from '@/ui/theme';
import { haptic } from '@/ui/toast';

type Tab = 'membership' | 'rewards';

/** The Member section of the dock: membership and rewards & coupons side by side. `?tab=rewards` opens the second. */
export default function MemberTab() {
  const { status } = useAuth();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'rewards' ? 'rewards' : 'membership');
  useEffect(() => {
    if (params.tab === 'rewards' || params.tab === 'membership') setTab(params.tab);
  }, [params.tab]);

  if (status === 'loading') return <Loader label="Checking your session" />;
  if (status === 'anonymous') return <LoggedOut />;
  return (
    <View style={{ flex: 1 }}>
      <View style={st.seg} accessibilityRole="tablist">
        {(
          [
            ['membership', 'Membership'],
            ['rewards', 'Rewards & coupons'],
          ] as [Tab, string][]
        ).map(([key, label]) => {
          const on = tab === key;
          return (
            <Pressable
              key={key}
              onPress={() => {
                haptic('select');
                setTab(key);
              }}
              style={[st.segItem, on && st.segOn]}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
            >
              <Text style={[st.segText, on && st.segTextOn]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      {tab === 'membership' ? <MembershipBody /> : <RewardsBody />}
    </View>
  );
}

function LoggedOut() {
  const router = useRouter();
  return (
    <ScrollView contentContainerStyle={st.wrap}>
      <BenefitCards
        title="Member benefits"
        items={[
          { icon: 'rocket-outline', title: 'Shown first to universities', body: 'Your applications sit at the top when universities review athletes.' },
          { icon: 'school-outline', title: 'Unlimited universities', body: 'Apply to every university you like.' },
          { icon: 'sparkles-outline', title: 'ACI Coins welcome', body: 'Credited once your profile is complete.' },
          { icon: 'pricetag-outline', title: 'FGSN Learn coupon', body: 'Your own discount on FGSN Learn courses.' },
          { icon: 'school', title: 'Free masterclasses', body: 'Invite athletes who join. Plus coins, a goodie bag and the Elite badge.' },
        ]}
      />
      <Button title="Log in to become a member" icon="arrow-forward" onPress={() => router.push('/login')} />
      <Text style={st.note}>Log in with your mobile number to see the price, join and start earning coins.</Text>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 3 },
  seg: { flexDirection: 'row', marginHorizontal: space.lg, marginTop: space.md, padding: 4, borderRadius: 12, backgroundColor: colors.paper2 },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 9 },
  segOn: { backgroundColor: colors.ink },
  segText: { fontSize: 14, fontFamily: fonts.bold, color: colors.slate600 },
  segTextOn: { color: colors.gold },
  note: { fontSize: 13, color: colors.slate500, textAlign: 'center', lineHeight: 19 },
});
