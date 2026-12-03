import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';
import { date } from '@/lib/format';
import { useApi } from '@/lib/use-api';
import { inr, MemberBadge, num, type MembershipView } from '@/membership/promo';
import { EliteBadge, MilestoneTrack, PrizeTile, trackerModel, type RewardsMine } from '@/membership/rewards-ui';
import { Badge, Button, Card, EmptyState, ErrorState, Loader, Notice } from '@/ui/components';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, radius, shadow, space } from '@/ui/theme';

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
  REFERRAL_BOOST: 'Member referral boost',
  ADMIN_CREDIT: 'Added by our team',
  ADMIN_DEBIT: 'Removed by our team',
  EXPIRED: 'Expired',
  REDEEMED: 'Redeemed',
  REVERSAL: 'Reversed',
};

const STATUS: Record<RewardsMine['invited'][number]['status'], { label: string; tone: 'green' | 'amber' | 'gray' }> = {
  COUNTED: { label: 'Counted', tone: 'green' },
  SIGNED_UP: { label: 'Profile not complete', tone: 'amber' },
  UNDER_REVIEW: { label: 'Under review', tone: 'gray' },
};

/** Rewards & coupons: coin wallet, referral milestone tracker, coupons and prizes, invited athletes, history. */
export default function RewardsScreen() {
  const router = useRouter();
  const q = useApi<RewardsMine>('/marketing/rewards/me');
  const ms = useApi<MembershipView>('/marketing/membership');
  const [page, setPage] = useState(1);
  const hist = useApi<{ items: Entry[]; total: number; pageSize: number }>('/marketing/rewards/me/history', { page, pageSize: 20 });

  if (q.loading && !q.data) return <Loader label="Loading your rewards" />;
  const me = q.data;
  if (!me) return <ErrorState message={q.error?.message ?? 'Could not load your rewards.'} onRetry={q.reload} />;

  const p = me.programme;
  const m = ms.data;
  const coupon = m?.member ? m.current?.couponCode : null;
  const invite = `Join me on Alumni Connect India — sports scholarships for athletes. Sign up with my code ${me.code}: ${me.signupLink}`;
  const track = trackerModel(me);
  const boosts = me.boosts ?? [];
  const masterclasses = me.perks.filter((x) => x.kind === 'MASTERCLASS');
  const bag = me.perks.find((x) => x.kind === 'GOODIE_BAG');
  const nextMc = boosts.filter((b) => b.perks.includes('MASTERCLASS')).find((b) => !masterclasses.some((x) => x.milestone === b.members));
  const bagBoost = boosts.find((b) => b.perks.includes('GOODIE_BAG'));
  const eliteBoost = boosts.find((b) => b.perks.includes('ELITE_BADGE'));
  const share = (message: string) => Share.share({ message });
  const refresh = () => {
    void q.refresh();
    void hist.refresh();
    void ms.refresh();
  };

  return (
    <ScrollView contentContainerStyle={st.wrap} refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={refresh} tintColor={colors.brand600} />}>
      <Stack.Screen options={{ title: 'Rewards & coupons' }} />

      <View style={st.hero}>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <Eyebrow color={colors.onInkMuted}>Your ACI Coins</Eyebrow>
          {m?.member ? <MemberBadge /> : null}
          {me.elite ? <EliteBadge /> : null}
        </View>
        <Display size={56} color={colors.gold} style={{ marginTop: space.sm }}>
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

      {p.enabled ? (
        <View style={st.tracker}>
          <View style={st.trackHead}>
            <View style={st.coinMedal}>
              <Ionicons name="logo-bitcoin" size={24} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Display size={24}>{`Earn up to ${num(track.max)} coins`}</Display>
              <Text style={st.muted}>when {track.top} athletes you invite join and buy the membership</Text>
            </View>
          </View>
          <Button title="Refer now on WhatsApp" icon="logo-whatsapp" onPress={() => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(invite)}`)} style={{ marginTop: space.md }} />
          <View style={{ marginTop: space.xl }}>
            <MilestoneTrack stops={track.stops} signups={me.counts.completed} members={me.memberReferrals} />
          </View>
          <Text style={[st.small, { marginTop: space.md }]}>
            {me.counts.completed} joined · {me.memberReferrals} became members
            {me.next ? ` · next +${num(me.next.coins)} at ${me.next.at} athletes` : ''}
          </Text>
          <View style={st.codeRow}>
            <View style={{ flex: 1 }}>
              <Eyebrow>Your invite code</Eyebrow>
              <Text style={st.code} selectable>
                {me.code}
              </Text>
            </View>
            <Pressable onPress={() => share(invite)} style={st.shareBtn} accessibilityRole="button" accessibilityLabel="Share invite link">
              <Ionicons name="share-social-outline" size={20} color={colors.ink} />
            </Pressable>
          </View>
          <View style={st.trackFoot}>
            <Text style={st.footText}>
              An athlete counts once their profile is complete; a member once they pay for the annual membership.
              {p.parentBonusPct > 0 ? ` You also get ${p.parentBonusPct}% of what your invitees earn from their own invites.` : ''}
            </Text>
          </View>
        </View>
      ) : null}

      <Eyebrow>Your coupons & prizes</Eyebrow>
      <View style={{ gap: space.sm }}>
        {coupon ? (
          <Pressable onPress={() => share(coupon)} accessibilityRole="button" accessibilityLabel={`FGSN Learn coupon ${coupon}. Share or copy`}>
            <PrizeTile icon="pricetag" stub="gold" title="FGSN Learn discount">
              <Text style={st.codeSmall} selectable>
                {coupon}
              </Text>
              <Text style={st.small}>Member coupon · tap to share or copy</Text>
            </PrizeTile>
          </Pressable>
        ) : (
          <Pressable onPress={() => router.push('/membership')} accessibilityRole="link" accessibilityLabel="Unlock the FGSN Learn coupon with membership">
            <PrizeTile icon="pricetag" stub="gold" locked title="FGSN Learn discount">
              <Text style={st.small}>Your own FGSN Learn coupon{m && m.welcomeCoins > 0 ? ` plus ${num(m.welcomeCoins)} welcome coins` : ''}.</Text>
              <Text style={st.link}>Unlock with membership{m ? ` · ${inr(m.price.amountInr)}/yr` : ''} ›</Text>
            </PrizeTile>
          </Pressable>
        )}

        {masterclasses.map((mc) => (
          <Pressable key={mc.id} onPress={() => mc.couponCode && share(mc.couponCode)} accessibilityRole="button" accessibilityLabel={`Masterclass coupon ${mc.couponCode ?? ''}`}>
            <PrizeTile icon="school" stub="red" title={mc.status === 'DELIVERED' ? 'FGSN Masterclass · used' : 'Free FGSN Masterclass'}>
              <Text style={st.codeSmall} selectable>
                {mc.couponCode}
              </Text>
              <Text style={st.small}>Unlocked at {mc.milestone} member referrals · tap to share or copy</Text>
            </PrizeTile>
          </Pressable>
        ))}
        {nextMc ? (
          <PrizeTile icon="school" stub="red" locked title="Free FGSN Masterclass">
            <Text style={st.small}>
              When {nextMc.members} athletes you invite buy the membership ({Math.min(me.memberReferrals, nextMc.members)}/{nextMc.members}).
            </Text>
          </PrizeTile>
        ) : null}

        {bagBoost ? (
          bag ? (
            <PrizeTile icon="gift" stub="green" title={bag.status === 'DELIVERED' ? 'Goodie bag · sent' : 'Goodie bag unlocked'}>
              <Text style={st.small}>
                {bag.status === 'DELIVERED' ? `Sent${bag.deliveredAt ? ` on ${date(bag.deliveredAt)}` : ''}${bag.note ? ` · ${bag.note}` : ''}.` : 'Our team will contact you and send it to your address.'}
              </Text>
            </PrizeTile>
          ) : (
            <PrizeTile icon="gift" stub="green" locked title="Goodie bag">
              <Text style={st.small}>
                When {bagBoost.members} athletes you invite buy the membership ({Math.min(me.memberReferrals, bagBoost.members)}/{bagBoost.members}).
              </Text>
            </PrizeTile>
          )
        ) : null}

        {eliteBoost ? (
          <PrizeTile icon="shield-checkmark" stub="ink" locked={!me.elite} title="Elite athlete badge">
            <Text style={st.small}>
              {me.elite
                ? `Shown on your profile while ${eliteBoost.members}+ athletes you invited are members.`
                : `When ${eliteBoost.members} athletes you invite buy the membership (${Math.min(me.memberReferrals, eliteBoost.members)}/${eliteBoost.members}).`}
            </Text>
          </PrizeTile>
        ) : null}

        <PrizeTile icon="ticket" stub="ink" locked title="Spend your coins">
          <Text style={st.small}>Coming soon: swap ACI Coins for discounts and coupons.</Text>
        </PrizeTile>
      </View>

      <View style={st.stats}>
        <Stat label="Invited" value={num(me.counts.invited)} />
        <Stat label="Counted" value={num(me.counts.completed)} />
        <Stat label="Members" value={num(me.memberReferrals)} />
        <Stat label="Referral coins" value={num(me.earned.referrals + me.earned.bonus + (me.earned.boost ?? 0))} />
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
              {r.member ? <MemberBadge /> : null}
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
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={st.stat}>
      <Eyebrow style={{ fontSize: 10 }}>{label}</Eyebrow>
      <Text style={st.statValue}>{value}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 3 },
  hero: { backgroundColor: colors.ink, borderRadius: radius.md, padding: space.xl, ...shadow },
  heroText: { color: 'rgba(255,253,248,0.85)', fontSize: 14, lineHeight: 20, marginTop: space.sm },
  tracker: { backgroundColor: colors.chalk, borderRadius: 14, borderWidth: 2, borderColor: colors.ink, padding: space.lg, overflow: 'hidden' },
  trackHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  coinMedal: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.brand600, alignItems: 'center', justifyContent: 'center' },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.lg, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.line },
  code: { fontSize: 26, fontWeight: '900', color: colors.ink, letterSpacing: 2, marginTop: 2 },
  shareBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  trackFoot: { backgroundColor: colors.ink, marginHorizontal: -space.lg, marginBottom: -space.lg, marginTop: space.lg, padding: space.md },
  footText: { color: 'rgba(243,239,230,0.85)', fontSize: 12.5, lineHeight: 18 },
  muted: { fontSize: 13.5, color: colors.slate600, lineHeight: 19, marginTop: 2 },
  small: { fontSize: 12.5, color: colors.slate500, lineHeight: 18 },
  link: { fontSize: 13.5, fontWeight: '800', color: colors.brand700, marginTop: 2 },
  codeSmall: { fontSize: 16, fontWeight: '900', color: colors.ink, letterSpacing: 1.5 },
  strong: { fontSize: 14.5, fontWeight: '800', color: colors.ink },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  stat: { width: '48.5%', backgroundColor: colors.chalk, borderRadius: radius.lg, padding: space.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  statValue: { fontSize: 24, fontWeight: '900', color: colors.ink, marginTop: 2 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
  rule: { borderTopWidth: 1, borderTopColor: colors.line },
  amount: { fontSize: 16, fontWeight: '800' },
  pager: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.md },
  pageLink: { fontSize: 14.5, fontWeight: '800', color: colors.brand700 },
});
