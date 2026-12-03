import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';
import { date } from '@/lib/format';
import { useApi } from '@/lib/use-api';
import { Badge, Button, Card, EmptyState, ErrorState, Loader, Notice } from '@/ui/components';
import { Display, Eyebrow, Text } from '@/ui/text';
import { inr, num, type MembershipView } from '@/membership/promo';
import { colors, radius, shadow, space } from '@/ui/theme';

interface Mine {
  code: string;
  signupLink: string;
  websiteLink: string;
  programme: { enabled: boolean; tiers: { at: number; coins: number }[]; afterLastTier: number; parentBonusPct: number; expiryDays: number };
  profileComplete: boolean;
  coins: number;
  nextExpiry: { at: string; coins: number } | null;
  earned: { welcome: number; referrals: number; bonus: number; other: number };
  counts: { invited: number; completed: number; pending: number };
  next: { at: number; coins: number } | null;
  invited: { name: string; joinedAt: string; profileCompletedAt: string | null; status: 'COUNTED' | 'SIGNED_UP' | 'UNDER_REVIEW' }[];
}

interface Entry {
  id: string;
  kind: string;
  amount: number;
  expiresAt: string | null;
  note: string | null;
  createdAt: string;
}

const KIND: Record<string, string> = {
  MEMBERSHIP_WELCOME: 'Membership welcome',
  REFERRAL: 'Referral reward',
  REFERRAL_BONUS: 'Referral bonus',
  ADMIN_CREDIT: 'Added by our team',
  ADMIN_DEBIT: 'Removed by our team',
  EXPIRED: 'Expired',
  REDEEMED: 'Redeemed',
  REVERSAL: 'Reversed',
};

const STATUS: Record<Mine['invited'][number]['status'], { label: string; tone: 'green' | 'amber' | 'gray' }> = {
  COUNTED: { label: 'Counted', tone: 'green' },
  SIGNED_UP: { label: 'Profile not complete', tone: 'amber' },
  UNDER_REVIEW: { label: 'Under review', tone: 'gray' },
};

/** ACI Coins wallet and athlete referrals: balance, own code and invite link, how coins are earned, invited athletes, history. */
export default function RewardsScreen() {
  const router = useRouter();
  const q = useApi<Mine>('/marketing/rewards/me');
  const ms = useApi<MembershipView>('/marketing/membership');
  const [page, setPage] = useState(1);
  const hist = useApi<{ items: Entry[]; total: number; pageSize: number }>('/marketing/rewards/me/history', { page, pageSize: 20 });

  if (q.loading && !q.data) return <Loader label="Loading your rewards" />;
  const me = q.data;
  if (!me) return <ErrorState message={q.error?.message ?? 'Could not load your rewards.'} onRetry={q.reload} />;

  const p = me.programme;
  const coupon = ms.data?.member ? ms.data.current?.couponCode : null;
  const last = p.tiers[p.tiers.length - 1];
  const invite = `Join me on Alumni Connect India — sports scholarships for athletes. Sign up with my code ${me.code}: ${me.signupLink}`;
  const refresh = () => {
    void q.refresh();
    void hist.refresh();
    void ms.refresh();
  };

  return (
    <ScrollView contentContainerStyle={st.wrap} refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={refresh} tintColor={colors.brand600} />}>
      <Stack.Screen options={{ title: 'Rewards & coupons' }} />

      <View style={st.hero}>
        <Eyebrow color={colors.onInkMuted}>Your ACI Coins</Eyebrow>
        <Display size={56} color={colors.accent300} style={{ marginTop: space.sm }}>
          {num(me.coins)}
        </Display>
        <Text style={st.heroText}>
          {me.nextExpiry ? `${num(me.nextExpiry.coins)} expire on ${date(me.nextExpiry.at)}. ` : ''}Coins last {p.expiryDays} days.
        </Text>
      </View>

      {!me.profileComplete ? (
        <Notice tone="amber" title="Complete your profile to receive rewards" action={<Button title="Finish your profile" variant="secondary" icon="arrow-forward" onPress={() => router.push('/profile')} />}>
          Coins are only credited once your own athlete profile is complete.
        </Notice>
      ) : null}

      <View style={{ gap: space.sm }}>
        <Eyebrow>Your coupons</Eyebrow>
        {coupon ? (
          <Pressable
            onPress={() => Share.share({ message: coupon })}
            style={({ pressed }) => [st.ticket, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
            accessibilityLabel={`FGSN Learn coupon ${coupon}. Share or copy`}
          >
            <View style={[st.notch, { left: -12 }]} />
            <View style={[st.notch, { right: -12 }]} />
            <Eyebrow color={colors.gold}>FGSN Learn · member coupon</Eyebrow>
            <Text style={st.ticketCode} selectable>
              {coupon}
            </Text>
            <Text style={st.heroText}>
              Use this code for a discount on FGSN Learn courses.{ms.data?.current?.endsAt ? ` Valid until ${date(ms.data.current.endsAt)}.` : ''} Tap to share or copy.
            </Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => router.push('/membership')} style={({ pressed }) => [st.ticket, pressed && { opacity: 0.9 }]} accessibilityRole="button" accessibilityLabel="Unlock the FGSN Learn coupon with membership">
            <View style={[st.notch, { left: -12 }]} />
            <View style={[st.notch, { right: -12 }]} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="lock-closed" size={12} color={colors.onInkMuted} />
              <Eyebrow color={colors.onInkMuted}>Locked · FGSN Learn coupon</Eyebrow>
            </View>
            <Text style={[st.ticketCode, { color: 'rgba(243,239,230,0.18)' }]}>FGSN-••••••</Text>
            <Text style={st.heroText}>
              Members get their own FGSN Learn discount coupon{ms.data && ms.data.welcomeCoins > 0 ? `, plus ${num(ms.data.welcomeCoins)} ACI Coins to start` : ''}.
            </Text>
            <View style={st.unlock}>
              <Text style={st.unlockText}>Unlock with membership{ms.data ? ` · ${inr(ms.data.price.amountInr)}/yr` : ''}</Text>
              <Ionicons name="arrow-forward" size={15} color={colors.ink} />
            </View>
          </Pressable>
        )}
        <View style={st.soon}>
          <Text style={st.strong}>Spend your coins: coming soon</Text>
          <Text style={st.small}>Soon you can swap ACI Coins for discounts and coupons. Every coin you earn now counts.</Text>
        </View>
      </View>

      {p.enabled ? (
        <Card title="Invite athletes">
          <Text style={st.muted}>They sign up with your code and complete their profile. You earn coins.</Text>
          <Eyebrow style={{ marginTop: space.lg }}>Your code</Eyebrow>
          <Text style={st.code} selectable>
            {me.code}
          </Text>
          <View style={{ gap: space.sm, marginTop: space.lg }}>
            <Button title="Share on WhatsApp" icon="logo-whatsapp" onPress={() => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(invite)}`)} />
            <Button title="Share invite link" icon="share-social-outline" variant="secondary" onPress={() => Share.share({ message: invite })} />
          </View>
        </Card>
      ) : null}

      {p.enabled ? (
        <Card title="How you earn">
          {ms.data && ms.data.welcomeCoins > 0 ? (
            <Text style={st.line}>
              <Text style={st.strong}>Become a member</Text>: {num(ms.data.welcomeCoins)} coins welcome
            </Text>
          ) : null}
          {p.tiers.map((t, i) => (
            <Text key={t.at} style={st.line}>
              <Text style={st.strong}>{t.at} athletes</Text>: {i === 0 ? '' : '+'}
              {num(t.coins)} coins
            </Text>
          ))}
          {p.afterLastTier > 0 && last ? (
            <Text style={st.line}>
              <Text style={st.strong}>Every athlete after {last.at}</Text>: +{num(p.afterLastTier)} coins
            </Text>
          ) : null}
          {p.parentBonusPct > 0 ? (
            <Text style={st.line}>
              <Text style={st.strong}>Bonus</Text>: when an athlete you invited invites others, you get {p.parentBonusPct}% of the coins they earn.
            </Text>
          ) : null}
          <Text style={st.small}>An athlete counts once they have signed up with your code and completed their profile.</Text>
        </Card>
      ) : null}

      <View style={st.stats}>
        <Stat label="Invited" value={num(me.counts.invited)} />
        <Stat label="Counted" value={num(me.counts.completed)} />
        <Stat label="Referral coins" value={num(me.earned.referrals + me.earned.bonus)} />
        <Stat label="Next reward" value={me.next ? `+${num(me.next.coins)}` : '—'} sub={me.next ? `${me.next.at - me.counts.completed} to go` : undefined} />
      </View>

      <Card title="Athletes you invited">
        {me.invited.length === 0 ? (
          <EmptyState title="Nobody yet" body="Share your link. Athletes who sign up with it appear here." />
        ) : (
          me.invited.map((r, i) => (
            <View key={i} style={[st.listRow, i > 0 && st.rule]}>
              <View style={{ flex: 1 }}>
                <Text style={st.strong}>{r.name}</Text>
                <Text style={st.small}>Joined {date(r.joinedAt)}</Text>
              </View>
              <Badge label={STATUS[r.status].label} tone={STATUS[r.status].tone} />
            </View>
          ))
        )}
      </Card>

      <Card title="Coin history">
        {!hist.data ? (
          <Text style={st.small}>Loading…</Text>
        ) : hist.data.items.length === 0 ? (
          <EmptyState title="No coins yet" body="Coins you earn and spend appear here." />
        ) : (
          <>
            {hist.data.items.map((e, i) => (
              <View key={e.id} style={[st.listRow, i > 0 && st.rule]}>
                <View style={{ flex: 1 }}>
                  <Text style={st.strong}>{KIND[e.kind] ?? e.kind}</Text>
                  <Text style={st.small}>
                    {date(e.createdAt)}
                    {e.note ? ` · ${e.note}` : ''}
                    {e.amount > 0 && e.expiresAt ? ` · expires ${date(e.expiresAt)}` : ''}
                  </Text>
                </View>
                <Text style={[st.amount, { color: e.amount > 0 ? colors.accent700 : colors.slate500 }]}>
                  {e.amount > 0 ? '+' : ''}
                  {num(e.amount)}
                </Text>
              </View>
            ))}
            {hist.data.total > hist.data.pageSize ? (
              <View style={st.pager}>
                <Pressable disabled={page === 1} onPress={() => setPage(page - 1)} hitSlop={8}>
                  <Text style={[st.pageLink, page === 1 && { opacity: 0.35 }]}>Newer</Text>
                </Pressable>
                <Pressable disabled={page * hist.data.pageSize >= hist.data.total} onPress={() => setPage(page + 1)} hitSlop={8}>
                  <Text style={[st.pageLink, page * hist.data.pageSize >= hist.data.total && { opacity: 0.35 }]}>Older</Text>
                </Pressable>
              </View>
            ) : null}
          </>
        )}
      </Card>

      <Pressable onPress={() => router.push('/membership')} style={st.memberLink} accessibilityRole="link">
        <Text style={st.pageLink}>Membership</Text>
        <Ionicons name="arrow-forward" size={16} color={colors.brand700} />
      </Pressable>
    </ScrollView>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View style={st.stat}>
      <Eyebrow style={{ fontSize: 10 }}>{label}</Eyebrow>
      <Text style={st.statValue}>{value}</Text>
      {sub ? <Text style={st.small}>{sub}</Text> : null}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 3 },
  hero: { backgroundColor: colors.ink, borderRadius: radius.md, padding: space.xl, ...shadow },
  heroText: { color: 'rgba(255,253,248,0.85)', fontSize: 14, lineHeight: 20, marginTop: space.sm },
  muted: { fontSize: 14, color: colors.slate600, lineHeight: 20 },
  small: { fontSize: 12.5, color: colors.slate500, lineHeight: 18, marginTop: 2 },
  code: { fontSize: 30, fontWeight: '900', color: colors.ink, letterSpacing: 2, marginTop: 4 },
  line: { fontSize: 14.5, color: colors.slate700, lineHeight: 22 },
  strong: { fontSize: 14.5, fontWeight: '800', color: colors.ink },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  stat: { width: '48.5%', backgroundColor: colors.chalk, borderRadius: radius.lg, padding: space.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  statValue: { fontSize: 24, fontWeight: '900', color: colors.ink, marginTop: 2 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  rule: { borderTopWidth: 1, borderTopColor: colors.line },
  amount: { fontSize: 16, fontWeight: '800' },
  pager: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.md },
  pageLink: { fontSize: 14.5, fontWeight: '800', color: colors.brand700 },
  ticket: { backgroundColor: colors.ink, borderRadius: radius.md, padding: space.xl, overflow: 'hidden', ...shadow },
  notch: { position: 'absolute', top: '50%', marginTop: -12, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.paper },
  ticketCode: { color: colors.chalk, fontSize: 28, fontWeight: '900', letterSpacing: 2, marginTop: space.sm },
  unlock: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: colors.gold, borderRadius: radius.sm, paddingHorizontal: space.md, height: 40, marginTop: space.md },
  unlockText: { color: colors.ink, fontSize: 14, fontWeight: '900' },
  soon: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(18,17,16,0.25)', borderRadius: radius.md, padding: space.lg },
  memberLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
});
